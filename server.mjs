import http from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

import { config, publicConfig } from './src/config.mjs';
import { FALLBACK_MODELS } from './src/model-catalog.mjs';
import { DEMO_BRIEFS } from './src/demo-briefs.mjs';
import { optimize, OptimizeError, WORKFLOW_LIST, CATEGORY_LIST, STYLE_LIST, PLATFORM_LIST, ASPECTS, TEXT_MODES, MODEL_PRESENCE, SIZES } from './src/optimizer/index.mjs';
import {
  createImageTask,
  getImageTask,
  listModels,
  normalizeGenerateBody,
  resolveFluxKey,
  FluxApiError
} from './src/flux.mjs';
import { signAssetUrl, verifyAssetToken, fetchImage } from './src/assets.mjs';
import {
  UploadStore,
  UploadError,
  decodeImageDataUrl,
  publicUploadUrl,
  resolvePublicBase
} from './src/uploads.mjs';
import {
  HttpError,
  readJsonBody,
  sendJson,
  sendText,
  sendBuffer,
  createRateLimiter,
  clientIp,
  securityHeaders,
  mimeType
} from './src/http.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = resolve(ROOT, 'public');
const LIBRARY_PATH = resolve(ROOT, 'data', 'prompt-library.json');
const OPENAPI_PATH = resolve(ROOT, 'openapi.yaml');

const LIBRARY = JSON.parse(readFileSync(LIBRARY_PATH, 'utf8'));
const OPENAPI_TEXT = (() => {
  try {
    return readFileSync(OPENAPI_PATH, 'utf8');
  } catch {
    return null;
  }
})();

function workflowMeta() {
  return WORKFLOW_LIST.map((workflow) => ({
    id: workflow.id,
    index: workflow.index,
    nameZh: workflow.nameZh,
    nameEn: workflow.nameEn,
    shortZh: workflow.shortZh,
    shortEn: workflow.shortEn,
    taglineZh: workflow.taglineZh,
    taglineEn: workflow.taglineEn,
    descZh: workflow.descZh,
    descEn: workflow.descEn,
    accent: workflow.accent,
    icon: workflow.icon,
    defaultAspect: workflow.defaultAspect,
    defaultStyle: workflow.defaultStyle,
    defaultModelPresence: workflow.defaultModelPresence,
    objectiveZh: workflow.objectiveZh,
    objectiveEn: workflow.objectiveEn,
    layoutZh: workflow.layoutZh,
    layoutEn: workflow.layoutEn
  }));
}

function buildMeta(runtime) {
  return {
    app: publicConfig(runtime),
    workflows: workflowMeta(),
    categories: CATEGORY_LIST.map((category) => ({
      id: category.id,
      nameZh: category.nameZh,
      nameEn: category.nameEn,
      examplesZh: category.examplesZh,
      examplesEn: category.examplesEn,
      complianceZh: category.complianceZh
    })),
    styles: STYLE_LIST.map((style) => ({
      id: style.id,
      nameZh: style.nameZh,
      nameEn: style.nameEn,
      descZh: style.descZh,
      descEn: style.descEn
    })),
    platforms: PLATFORM_LIST.map((platform) => ({
      id: platform.id,
      nameZh: platform.nameZh,
      nameEn: platform.nameEn,
      aspect: platform.aspect,
      detailAspect: platform.detailAspect,
      noteZh: platform.noteZh,
      noteEn: platform.noteEn
    })),
    aspects: ASPECTS,
    textModes: TEXT_MODES,
    modelPresence: MODEL_PRESENCE,
    sizes: SIZES,
    fallbackModels: FALLBACK_MODELS,
    demoBriefs: DEMO_BRIEFS,
    libraryCategories: LIBRARY.categories,
    libraryCount: LIBRARY.items.length,
    limits: {
      maxSellingPoints: 5,
      maxReferenceImages: 14,
      maxPromptChars: 8000,
      maxBodyBytes: runtime.maxBodyBytes
    }
  };
}

function withProxies(task, runtime) {
  return {
    ...task,
    images: (task.images || []).map((url) => ({
      url,
      proxyUrl: signAssetUrl(url, runtime.assetSecret, runtime.assetTtlSeconds)
    }))
  };
}

function errorPayload(error, requestId) {
  if (error instanceof FluxApiError) {
    return {
      statusCode: Math.min(599, Math.max(400, error.httpStatus || 502)),
      body: {
        error: {
          code: error.code,
          message: error.message,
          requestId: error.requestId || requestId,
          details: error.details || null
        }
      }
    };
  }
  if (error instanceof OptimizeError) {
    return {
      statusCode: 400,
      body: {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          requestId
        }
      }
    };
  }
  if (error instanceof UploadError) {
    return {
      statusCode: error.statusCode,
      body: {
        error: {
          code: error.code,
          message: error.message,
          details: null,
          requestId
        }
      }
    };
  }
  if (error instanceof HttpError) {
    return {
      statusCode: error.statusCode,
      body: {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          requestId
        }
      }
    };
  }
  return {
    statusCode: 500,
    body: {
      error: {
        code: 'internal_error',
        message: '服务器处理请求时出错。',
        requestId
      }
    }
  };
}

function serializeUpload(record, runtime) {
  const previewUrl = `/api/uploads/${record.token}`;
  const publicUrl = publicUploadUrl(runtime.publicBaseUrl, record.token);
  return {
    id: record.token,
    filename: record.filename,
    mimeType: record.mimeType,
    bytes: record.bytes ?? (record.buffer ? record.buffer.length : null),
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    previewUrl,
    publicUrl,
    publicReady: Boolean(publicUrl)
  };
}

async function routeApi(req, res, url, runtime, rateLimiter, uploadStore, requestId) {
  const pathname = url.pathname;
  const method = req.method;

  if (pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      app: runtime.appName,
      version: runtime.version,
      uptimeSeconds: Math.round(process.uptime()),
      hasServerKey: Boolean(runtime.fluxApiKey),
      time: new Date().toISOString()
    });
    return;
  }

  const rate = rateLimiter(clientIp(req));
  res.setHeader('x-ratelimit-limit', String(rate.limit));
  res.setHeader('x-ratelimit-remaining', String(rate.remaining));
  res.setHeader('x-ratelimit-reset', String(Math.ceil(rate.resetAt / 1000)));
  if (!rate.allowed) {
    res.setHeader('retry-after', '30');
    throw new HttpError('请求过于频繁，请稍后再试。', {
      statusCode: 429,
      code: 'rate_limited'
    });
  }

  if (pathname === '/api/config') {
    sendJson(res, 200, publicConfig(runtime));
    return;
  }

  if (pathname === '/api/meta') {
    sendJson(res, 200, buildMeta(runtime));
    return;
  }

  if (pathname === '/api/library') {
    const category = url.searchParams.get('category');
    const query = (url.searchParams.get('q') || '').trim().toLowerCase();
    let items = LIBRARY.items;
    if (category && category !== 'all') items = items.filter((item) => item.category === category);
    if (query) {
      items = items.filter((item) =>
        [item.titleZh, item.titleEn, item.promptZh, item.promptEn, ...(item.tags || [])]
          .join(' ')
          .toLowerCase()
          .includes(query)
      );
    }
    sendJson(res, 200, {
      categories: LIBRARY.categories,
      items,
      total: LIBRARY.items.length,
      filtered: items.length
    });
    return;
  }

  if (pathname === '/api/uploads') {
    if (method !== 'POST') throw new HttpError('请使用 POST。', { statusCode: 405, code: 'method_not_allowed' });
    const bodyLimit = Math.ceil(runtime.maxUploadBytes * 1.45) + 512 * 1024;
    const body = await readJsonBody(req, bodyLimit);
    const decoded = decodeImageDataUrl(body.dataUrl, runtime.maxUploadBytes);
    const record = uploadStore.add({
      buffer: decoded.buffer,
      mimeType: decoded.mimeType,
      filename: body.filename
    });
    sendJson(res, 201, {
      upload: serializeUpload(record, runtime),
      requestId
    });
    return;
  }

  const uploadMatch = pathname.match(/^\/api\/uploads\/([^/]+)$/);
  if (uploadMatch) {
    if (method !== 'GET' && method !== 'HEAD') {
      throw new HttpError('请使用 GET。', { statusCode: 405, code: 'method_not_allowed' });
    }
    let token;
    try {
      token = decodeURIComponent(uploadMatch[1]);
    } catch {
      throw new HttpError('上传图片 ID 格式不正确。', { statusCode: 400, code: 'invalid_upload_id' });
    }
    const item = uploadStore.get(token);
    if (!item) {
      throw new HttpError('上传图片不存在或已过期。', { statusCode: 404, code: 'upload_not_found' });
    }
    const safeName = item.filename
      .replace(/["\\\r\n]/g, '_')
      .replace(/[^\x20-\x7E]/g, '_')
      .slice(0, 100) || 'upload';
    const headers = {
      'content-type': item.mimeType,
      'content-length': item.buffer.length,
      'cache-control': 'public, max-age=3600',
      'content-disposition': `inline; filename="${safeName}"`,
      ...securityHeaders(false)
    };
    res.writeHead(200, headers);
    res.end(method === 'HEAD' ? undefined : item.buffer);
    return;
  }

  if (pathname === '/api/optimize') {
    if (method !== 'POST') throw new HttpError('请使用 POST。', { statusCode: 405, code: 'method_not_allowed' });
    const body = await readJsonBody(req, runtime.maxBodyBytes);
    const result = optimize(body);
    sendJson(res, 200, { ...result, requestId });
    return;
  }

  if (pathname === '/api/flux/models') {
    if (method !== 'GET') throw new HttpError('请使用 GET。', { statusCode: 405, code: 'method_not_allowed' });
    const { key, source } = resolveFluxKey(req, runtime);
    const models = await listModels(runtime, key);
    sendJson(res, 200, {
      models: models.length ? models : FALLBACK_MODELS,
      count: models.length,
      live: models.length > 0,
      keySource: source,
      requestId
    });
    return;
  }

  if (pathname === '/api/flux/generate') {
    if (method !== 'POST') throw new HttpError('请使用 POST。', { statusCode: 405, code: 'method_not_allowed' });
    const { key, source } = resolveFluxKey(req, runtime);
    const body = await readJsonBody(req, runtime.maxBodyBytes);
    const normalized = normalizeGenerateBody(body);
    const task = await createImageTask(runtime, key, normalized);
    sendJson(res, 202, {
      task: withProxies(task, runtime),
      keySource: source,
      requestId
    });
    return;
  }

  const taskMatch = pathname.match(/^\/api\/flux\/tasks\/([^/]+)$/);
  if (taskMatch) {
    if (method !== 'GET') throw new HttpError('请使用 GET。', { statusCode: 405, code: 'method_not_allowed' });
    const { key } = resolveFluxKey(req, runtime);
    let taskId;
    try {
      taskId = decodeURIComponent(taskMatch[1]);
    } catch {
      throw new HttpError('任务 ID 格式不正确。', { statusCode: 400, code: 'invalid_task_id' });
    }
    const task = await getImageTask(runtime, key, taskId);
    sendJson(res, 200, { task: withProxies(task, runtime), requestId });
    return;
  }

  const assetMatch = pathname.match(/^\/api\/assets\/([^/]+)$/);
  if (assetMatch) {
    if (method !== 'GET' && method !== 'HEAD') {
      throw new HttpError('请使用 GET。', { statusCode: 405, code: 'method_not_allowed' });
    }
    let token;
    try {
      token = decodeURIComponent(assetMatch[1]);
    } catch {
      throw new HttpError('图片令牌格式不正确。', { statusCode: 400, code: 'invalid_asset_token' });
    }
    const imageUrl = verifyAssetToken(token, runtime.assetSecret);
    if (!imageUrl) {
      throw new HttpError('图片链接已过期或无效，请重新查询任务。', {
        statusCode: 410,
        code: 'asset_token_expired'
      });
    }
    const image = await fetchImage(imageUrl, {
      maxBytes: runtime.maxImageBytes,
      timeoutMs: runtime.fluxTimeoutMs
    });
    if (method === 'HEAD') {
      res.writeHead(200, {
        'content-type': image.contentType,
        'content-length': image.buffer.length,
        'cache-control': 'private, max-age=3600',
        ...securityHeaders(false)
      });
      res.end();
      return;
    }
    res.writeHead(200, {
      'content-type': image.contentType,
      'content-length': image.buffer.length,
      'cache-control': 'private, max-age=3600',
      ...securityHeaders(false)
    });
    res.end(image.buffer);
    return;
  }

  if (pathname === '/api' || pathname === '/api/') {
    sendJson(res, 200, {
      name: '商图工坊 API',
      version: runtime.version,
      openapi: '/openapi.yaml',
      endpoints: [
        'GET /api/health',
        'GET /api/config',
        'GET /api/meta',
        'GET /api/library',
        'POST /api/uploads',
        'GET /api/uploads/:token',
        'POST /api/optimize',
        'GET /api/flux/models',
        'POST /api/flux/generate',
        'GET /api/flux/tasks/:id',
        'GET /api/assets/:token'
      ]
    });
    return;
  }

  throw new HttpError('接口不存在。', { statusCode: 404, code: 'not_found' });
}

async function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    throw new HttpError('静态资源只支持 GET/HEAD。', { statusCode: 405, code: 'method_not_allowed' });
  }

  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    throw new HttpError('路径格式不正确。', { statusCode: 400, code: 'invalid_path' });
  }
  if (pathname.includes('\0')) {
    throw new HttpError('路径格式不正确。', { statusCode: 400, code: 'invalid_path' });
  }

  if (pathname === '/openapi.yaml' || pathname === '/openapi.yml') {
    if (!OPENAPI_TEXT) throw new HttpError('OpenAPI 文档尚未生成。', { statusCode: 404, code: 'not_found' });
    sendText(res, 200, OPENAPI_TEXT, 'application/yaml; charset=utf-8', {
      'content-disposition': 'inline; filename="openapi.yaml"'
    });
    return;
  }

  if (pathname === '/README.md' || pathname === '/README.en.md' || pathname.startsWith('/docs/')) {
    const repositoryRelative = pathname.replace(/^\/+/, '');
    const filePath = resolve(ROOT, repositoryRelative);
    if (!filePath.startsWith(`${ROOT}${sep}`)) {
      throw new HttpError('路径越界。', { statusCode: 400, code: 'invalid_path' });
    }
    let info;
    try {
      info = await stat(filePath);
    } catch {
      throw new HttpError('文档不存在。', { statusCode: 404, code: 'not_found' });
    }
    if (!info.isFile()) throw new HttpError('文档不存在。', { statusCode: 404, code: 'not_found' });
    const buffer = await readFile(filePath);
    sendBuffer(req, res, buffer, mimeType(filePath), {
      cacheControl: /\.md$/.test(filePath) ? 'no-cache' : 'public, max-age=3600'
    });
    return;
  }

  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let filePath = resolve(PUBLIC_DIR, relative);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(`${PUBLIC_DIR}${sep}`)) {
    throw new HttpError('路径越界。', { statusCode: 400, code: 'invalid_path' });
  }

  let info;
  try {
    info = await stat(filePath);
  } catch {
    throw new HttpError('页面不存在。', { statusCode: 404, code: 'not_found' });
  }

  if (info.isDirectory()) {
    filePath = resolve(filePath, 'index.html');
    try {
      info = await stat(filePath);
    } catch {
      throw new HttpError('页面不存在。', { statusCode: 404, code: 'not_found' });
    }
  }
  if (!info.isFile()) throw new HttpError('页面不存在。', { statusCode: 404, code: 'not_found' });

  const buffer = await readFile(filePath);
  const contentType = mimeType(filePath);
  const isAppShell = contentType.startsWith('text/html') || /javascript|text\/css/.test(contentType);
  const cacheControl = isAppShell ? 'no-cache' : 'public, max-age=3600';
  sendBuffer(req, res, buffer, contentType, { cacheControl });
}

export function createApp(options = {}) {
  const runtime = { ...config, ...(options.config || {}) };
  runtime.publicBaseUrl =
    resolvePublicBase({
      publicBaseUrl: runtime.publicBaseUrl,
      appOrigin: runtime.appOrigin
    }) || '';
  const rateLimiter = createRateLimiter({ limit: runtime.rateLimitPerMin });
  const uploadStore = new UploadStore({
    ttlSeconds: runtime.uploadTtlSeconds,
    maxBytes: runtime.maxUploadBytes,
    maxTotalBytes: runtime.uploadMaxTotalBytes,
    maxItems: runtime.uploadMaxItems
  });
  const server = http.createServer(async (req, res) => {
    const requestId = randomUUID();
    const started = performance.now();
    res.setHeader('x-request-id', requestId);
    for (const [key, value] of Object.entries(securityHeaders(true))) res.setHeader(key, value);
    res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type,x-flux-key');
    res.setHeader('access-control-expose-headers', 'x-request-id,x-ratelimit-remaining');

    const origin = req.headers.origin;
    if (origin && runtime.corsOrigins.some((allowed) => allowed === '*' || allowed === origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    res.on('finish', () => {
      const elapsed = Math.round(performance.now() - started);
      const logPath = url.pathname.startsWith('/api/assets/')
        ? '/api/assets/[signed]'
        : url.pathname.startsWith('/api/uploads/')
          ? '/api/uploads/[token]'
          : url.pathname;
      console.log(`${req.method} ${logPath} ${res.statusCode} ${elapsed}ms ${requestId.slice(0, 8)}`);
    });

    try {
      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          'access-control-max-age': '600',
          ...securityHeaders(false)
        });
        res.end();
        return;
      }

      if (url.pathname.startsWith('/api/')) {
        await routeApi(req, res, url, runtime, rateLimiter, uploadStore, requestId);
        return;
      }

      await serveStatic(req, res, url);
    } catch (error) {
      const { statusCode, body } = errorPayload(error, requestId);
      if (statusCode >= 500) {
        console.error(`[${requestId}] ${error?.name || 'Error'}: ${error?.message || error}`);
      }
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (url.pathname.startsWith('/api/')) {
        sendJson(res, statusCode, body);
      } else {
        const title = statusCode === 404 ? '404 · 页面不存在' : '请求失败';
        sendText(
          res,
          statusCode,
          `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>${title}</title><style>body{font-family:system-ui;background:#f5f1e8;color:#171511;padding:8vw}nav{font-size:14px}a{color:#0e5b4f}</style><nav><a href="/">商图工坊</a></nav><h1>${title}</h1><p>${body.error.message}</p><p style="color:#777">request id: ${requestId}</p></html>`,
          'text/html; charset=utf-8'
        );
      }
    }
  });

  server.on('clientError', (error, socket) => {
    if (!socket.writable) return;
    socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  });

  return { server, runtime };
}

const isDirect =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isDirect) {
  const { server, runtime } = createApp();
  server.listen(runtime.port, runtime.host, () => {
    const displayHost = runtime.host === '0.0.0.0' ? '127.0.0.1' : runtime.host;
    console.log(`\n  ${runtime.appName} · ${runtime.version}`);
    console.log(`  ${runtime.appOrigin}`);
    console.log(`  http://${displayHost}:${runtime.port}`);
    console.log(`  Flux Art key: ${runtime.fluxApiKey ? 'configured (server)' : 'not configured (browser key or .env)'}`);
    console.log(`  Default model: ${runtime.defaultModel}\n`);
  });

  const shutdown = (signal) => {
    console.log(`\n${signal} received, closing…`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}
