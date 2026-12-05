import { randomBytes } from 'node:crypto';

export class FluxApiError extends Error {
  constructor(message, { httpStatus = 502, code = 'flux_error', requestId = null, details = null } = {}) {
    super(message);
    this.name = 'FluxApiError';
    this.httpStatus = httpStatus;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

export function clientKeyFromRequest(req, runtime) {
  const raw = req.headers['x-flux-key'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === 'string' ? value.trim() : '';
}

export function resolveFluxKey(req, runtime) {
  const clientKey = clientKeyFromRequest(req, runtime);
  if (clientKey) {
    if (!runtime.allowClientKey) {
      throw new FluxApiError('浏览器临时密钥已被服务端禁用，请改用服务端 FLUX_ART_API_KEY。', {
        httpStatus: 401,
        code: 'client_key_disabled'
      });
    }
    if (!/^fa_[A-Za-z0-9._-]{8,200}$/.test(clientKey)) {
      throw new FluxApiError('Flux Art API Key 格式不正确，应以 fa_ 开头。', {
        httpStatus: 401,
        code: 'invalid_api_key'
      });
    }
    return { key: clientKey, source: 'client' };
  }

  if (runtime.fluxApiKey) {
    if (!/^fa_[A-Za-z0-9._-]{8,200}$/.test(runtime.fluxApiKey)) {
      throw new FluxApiError('服务端 FLUX_ART_API_KEY 格式不正确，应以 fa_ 开头。', {
        httpStatus: 500,
        code: 'server_key_invalid'
      });
    }
    return { key: runtime.fluxApiKey, source: 'server' };
  }

  throw new FluxApiError('还没有配置 Flux Art API Key。', {
    httpStatus: 401,
    code: 'missing_api_key',
    details: {
      hintZh: '可在右上角「连接设置」填入临时 Key，或在服务端 .env 设置 FLUX_ART_API_KEY。',
      console: 'https://flux-art.net/zh/openapi/api-key'
    }
  });
}

function parseErrorPayload(payload, response) {
  const error = payload?.error && typeof payload.error === 'object' ? payload.error : {};
  const message =
    (typeof error.message === 'string' && error.message) ||
    (typeof payload?.message === 'string' && payload.message) ||
    (typeof error === 'string' && error) ||
    `Flux Art 返回了 HTTP ${response.status}`;
  const code = (typeof error.code === 'string' && error.code) || `http_${response.status}`;
  const requestId =
    error.request_id || payload?.request_id || response.headers.get('x-request-id') || null;
  return {
    message,
    code,
    requestId,
    details: error.details || payload?.details || null
  };
}

async function readResponseBody(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 500) };
  }
}

/**
 * Low-level Flux Art request with a single retry for network/5xx failures.
 * The caller passes the same idempotency key so retries cannot double-charge.
 */
export async function fluxRequest(runtime, key, path, { method = 'GET', body, idempotencyKey } = {}) {
  const endpoint = `${runtime.fluxBaseUrl}/openapi/v1${path}`;
  const headers = {
    authorization: `Bearer ${key}`,
    accept: 'application/json',
    'user-agent': 'Shangtu-Studio/1.0'
  };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (idempotencyKey) headers['idempotency-key'] = idempotencyKey;

  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(endpoint, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(runtime.fluxTimeoutMs),
        redirect: 'error'
      });
      const payload = await readResponseBody(response);

      if (!response.ok) {
        const parsed = parseErrorPayload(payload, response);
        const error = new FluxApiError(parsed.message, {
          httpStatus: response.status,
          code: parsed.code,
          requestId: parsed.requestId,
          details: parsed.details
        });
        if (response.status >= 500 && attempt === 0) {
          lastError = error;
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        throw error;
      }

      return { payload, response };
    } catch (error) {
      if (error instanceof FluxApiError) {
        if (error.httpStatus >= 500 && attempt === 0) {
          lastError = error;
          await new Promise((resolve) => setTimeout(resolve, 500));
          continue;
        }
        throw error;
      }
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      if (attempt === 0) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 500));
        continue;
      }
      throw new FluxApiError(
        isTimeout ? 'Flux Art 请求超时，请稍后重试。' : '无法连接 Flux Art，请检查网络或稍后重试。',
        { httpStatus: 502, code: isTimeout ? 'flux_timeout' : 'flux_network_error' }
      );
    }
  }
  throw lastError || new FluxApiError('Flux Art 请求失败。');
}

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value === undefined || value === null || value === '') return [];
  return [value];
}

function findArray(node, keys, depth = 0) {
  if (!node || depth > 4) return null;
  if (Array.isArray(node)) return node;
  if (typeof node !== 'object') return null;
  for (const key of keys) {
    const value = node[key];
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') {
      const nested = findArray(value, keys, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

function findModelArray(node, depth = 0) {
  if (!node || depth > 5) return null;
  if (Array.isArray(node)) {
    const hasModels = node.some(
      (item) => item && typeof item === 'object' && (item.id || item.model || item.model_id || item.key)
    );
    return hasModels ? node : null;
  }
  if (typeof node !== 'object') return null;
  for (const value of Object.values(node)) {
    const found = findModelArray(value, depth + 1);
    if (found) return found;
  }
  return null;
}

function normalizeRatioList(value) {
  return asArray(value)
    .flatMap((item) => {
      if (typeof item === 'string') return item.split(',');
      if (item && typeof item === 'object') {
        return item.value || item.ratio || item.aspect_ratio || '';
      }
      return '';
    })
    .map((item) => String(item).trim())
    .filter((item) => /^\d{1,2}:\d{1,2}$/.test(item));
}

function normalizeSizeList(value) {
  return asArray(value)
    .flatMap((item) => {
      if (typeof item === 'string') return item.split(',');
      if (item && typeof item === 'object') return item.value || item.size || item.resolution || '';
      return '';
    })
    .map((item) => String(item).trim())
    .filter(Boolean);
}

export function normalizeModels(payload) {
  let raw =
    findArray(payload, ['models', 'data', 'result', 'items']) ||
    findModelArray(payload) ||
    [];
  if (!raw.length && payload?.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
    const mapped = Object.entries(payload.data)
      .filter(([, value]) => value && typeof value === 'object')
      .map(([id, value]) => ({ id, ...value }));
    if (mapped.length) raw = mapped;
  }

  const normalized = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = item.id || item.model || item.model_id || item.key;
    if (!id || typeof id !== 'string') continue;
    const rawType = String(item.type || item.modality || item.category || item.kind || '').toLowerCase();
    const type = rawType.includes('video')
      ? 'video'
      : rawType.includes('image')
        ? 'image'
        : 'unknown';
    const label =
      item.name || item.display_name || item.label || item.title || item.displayName || id;
    const aspectRatios = normalizeRatioList(
      item.aspect_ratios || item.supported_aspect_ratios || item.aspectRatio || item.ratios
    );
    const sizes = normalizeSizeList(
      item.sizes || item.supported_sizes || item.resolutions || item.size || item.resolution
    );
    normalized.push({
      id,
      label: String(label),
      type,
      aspectRatios: aspectRatios.length ? [...new Set(aspectRatios)] : [],
      sizes: sizes.length ? [...new Set(sizes)] : [],
      supportsEdit: /edit|reference|i2i/i.test(
        JSON.stringify(item.modes || item.supported_modes || item.capabilities || '')
      ),
      description: item.description || item.note || ''
    });
  }

  const images = normalized.filter((item) => item.type === 'image');
  const result = images.length ? images : normalized.filter((item) => item.type !== 'video');
  return result.sort((a, b) => a.label.localeCompare(b.label, 'en'));
}

export async function listModels(runtime, key) {
  const { payload } = await fluxRequest(runtime, key, '/models');
  return normalizeModels(payload);
}

export function makeIdempotencyKey(prefix = 'shangtu') {
  const safe = String(prefix).replace(/[^A-Za-z0-9._:-]/g, '').slice(0, 24) || 'shangtu';
  return `${safe}-${Date.now().toString(36)}-${randomBytes(8).toString('hex')}`;
}

function collectImageUrls(node, depth = 0, parentKey = '', skipInputs = false) {
  if (!node || depth > 7) return [];
  if (typeof node === 'string') {
    if (/^https:\/\//i.test(node) && !/\.(mp4|webm|mov|m3u8)(\?|$)/i.test(node)) {
      return [node];
    }
    return [];
  }
  if (Array.isArray(node)) {
    return node.flatMap((item) => collectImageUrls(item, depth + 1, parentKey, skipInputs));
  }
  if (typeof node !== 'object') return [];

  const urls = [];
  for (const [key, value] of Object.entries(node)) {
    if (/video|audio/i.test(key)) continue;
    if (skipInputs && /input|source|reference|mask|image_urls/i.test(key)) continue;
    if (typeof value === 'string' && /^https:\/\//i.test(value)) {
      if (/(url|image|output|download|src|uri)$/i.test(key) || /^output$/i.test(parentKey)) {
        urls.push(value);
      }
      continue;
    }
    if (value && typeof value === 'object') {
      urls.push(...collectImageUrls(value, depth + 1, key, skipInputs));
    }
  }
  return urls;
}

function firstDefined(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== '');
}

export function normalizeTask(payload) {
  const root = payload && typeof payload === 'object' ? payload : {};
  const data =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? root.data
      : root.task && typeof root.task === 'object'
        ? root.task
        : root;

  const id = firstDefined(data.id, data.task_id, data.taskId, root.id);
  const status = String(firstDefined(data.status, data.state, root.status, 'unknown')).toLowerCase();
  const output = firstDefined(data.output, data.result, data.outputs, data.images, root.output);
  let urls = collectImageUrls(output);
  if (!urls.length) {
    urls = collectImageUrls(data, 0, 'data', true);
  }
  urls = [...new Set(urls)];

  const errorNode =
    (data.error && typeof data.error === 'object' && data.error) ||
    (root.error && typeof root.error === 'object' && root.error) ||
    (typeof data.error === 'string' ? { message: data.error } : null);

  return {
    id: id ? String(id) : null,
    status,
    images: urls,
    error: errorNode
      ? {
          code: errorNode.code || 'generation_failed',
          message: errorNode.message || '生成失败，请查看 Flux Art 任务详情。',
          requestId: errorNode.request_id || errorNode.requestId || null
        }
      : null,
    usage: data.usage || root.usage || null,
    progress: firstDefined(data.progress, data.percent, null),
    createdAt: firstDefined(data.created_at, data.createdAt, null),
    updatedAt: firstDefined(data.updated_at, data.updatedAt, null),
    location: data.location || null
  };
}

export async function createImageTask(runtime, key, input) {
  const { payload, response } = await fluxRequest(runtime, key, '/images/generations', {
    method: 'POST',
    body: input.body,
    idempotencyKey: input.idempotencyKey
  });
  const task = normalizeTask(payload);
  if (!task.id) {
    throw new FluxApiError('Flux Art 创建任务成功，但响应里没有 task id。', {
      httpStatus: 502,
      code: 'missing_task_id',
      requestId: response.headers.get('x-request-id')
    });
  }
  return {
    ...task,
    httpStatus: response.status,
    location: response.headers.get('location') || task.location,
    idempotentReplay: response.headers.get('idempotent-replayed') === 'true'
  };
}

export async function getImageTask(runtime, key, taskId) {
  if (!/^[A-Za-z0-9._:-]{1,200}$/.test(taskId)) {
    throw new FluxApiError('任务 ID 格式不正确。', { httpStatus: 400, code: 'invalid_task_id' });
  }
  const { payload } = await fluxRequest(runtime, key, `/tasks/${encodeURIComponent(taskId)}`);
  return normalizeTask(payload);
}

export function normalizeGenerateBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new FluxApiError('请求体必须是 JSON 对象。', { httpStatus: 400, code: 'invalid_request' });
  }

  const model = typeof body.model === 'string' ? body.model.trim() : '';
  if (!model || !/^[A-Za-z0-9._:-]{2,100}$/.test(model)) {
    throw new FluxApiError('model 参数缺失或格式不正确。', {
      httpStatus: 400,
      code: 'invalid_model'
    });
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (prompt.length < 3) {
    throw new FluxApiError('prompt 至少需要 3 个非空白字符。', {
      httpStatus: 400,
      code: 'invalid_prompt'
    });
  }
  if (prompt.length > 8000) {
    throw new FluxApiError('prompt 不能超过 8000 个字符。', {
      httpStatus: 400,
      code: 'prompt_too_long'
    });
  }

  const mode = body.mode === 'edit' ? 'edit' : 'generate';
  const imageUrls = asArray(body.imageUrls || body.image_urls)
    .map((item) => String(item).trim())
    .filter(Boolean);
  if (mode === 'edit' && !imageUrls.length) {
    throw new FluxApiError('edit 模式需要至少一张公网 HTTPS 参考图。', {
      httpStatus: 400,
      code: 'missing_image_urls'
    });
  }
  if (imageUrls.length > 14) {
    throw new FluxApiError('参考图最多 14 张。', { httpStatus: 400, code: 'too_many_images' });
  }
  for (const url of imageUrls) {
    if (!/^https:\/\//i.test(url) || url.length > 2000) {
      throw new FluxApiError('参考图必须是公网 HTTPS 地址。', {
        httpStatus: 400,
        code: 'invalid_media_url'
      });
    }
  }

  const aspectRatio = typeof body.aspectRatio === 'string' ? body.aspectRatio.trim() : '';
  const size = typeof body.size === 'string' ? body.size.trim() : '';
  if (aspectRatio && !/^\d{1,2}:\d{1,2}$/.test(aspectRatio)) {
    throw new FluxApiError('aspectRatio 格式不正确，例如 1:1、3:4。', {
      httpStatus: 400,
      code: 'invalid_aspect_ratio'
    });
  }
  if (size && !/^(\d{3,4}x\d{3,4}|1K|2K|4K|auto)$/i.test(size)) {
    throw new FluxApiError('size 参数不正确，可使用 1K、2K、4K 或宽x高。', {
      httpStatus: 400,
      code: 'invalid_size'
    });
  }

  const idempotencyKey =
    typeof body.idempotencyKey === 'string' && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim()
      : makeIdempotencyKey();
  if (!/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)) {
    throw new FluxApiError('Idempotency-Key 需为 8–128 位字母、数字、点、下划线、冒号或连字符。', {
      httpStatus: 400,
      code: 'invalid_idempotency_key'
    });
  }

  const payload = {
    model,
    mode,
    prompt,
    count: 1
  };
  if (aspectRatio) payload.aspect_ratio = aspectRatio;
  if (size) payload.size = size;
  if (mode === 'edit') payload.image_urls = imageUrls;

  return {
    body: payload,
    idempotencyKey,
    mode,
    imageUrls
  };
}
