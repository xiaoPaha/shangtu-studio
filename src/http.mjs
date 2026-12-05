import { gzipSync } from 'node:zlib';

export class HttpError extends Error {
  constructor(message, { statusCode = 500, code = 'internal_error', details = null } = {}) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.yaml': 'application/yaml; charset=utf-8',
  '.yml': 'application/yaml; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2'
};

export function mimeType(pathname) {
  const dot = pathname.lastIndexOf('.');
  return dot >= 0 ? MIME[pathname.slice(dot).toLowerCase()] || 'application/octet-stream' : 'application/octet-stream';
}

export function securityHeaders(csp = true) {
  const headers = {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    'cross-origin-opener-policy': 'same-origin'
  };
  if (csp) {
    headers['content-security-policy'] =
      "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
  }
  return headers;
}

export async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new HttpError('请求体过大。', { statusCode: 413, code: 'payload_too_large' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      const text = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(JSON.parse(text));
      } catch {
        reject(new HttpError('请求体必须是合法 JSON。', { statusCode: 400, code: 'invalid_json' }));
      }
    });
    req.on('error', reject);
  });
}

export function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
    ...securityHeaders(false),
    ...extraHeaders
  });
  res.end(body);
}

export function sendText(res, statusCode, text, contentType = 'text/plain; charset=utf-8', extraHeaders = {}) {
  const body = Buffer.from(text);
  res.writeHead(statusCode, {
    'content-type': contentType,
    'content-length': body.length,
    'cache-control': 'no-store',
    ...securityHeaders(false),
    ...extraHeaders
  });
  res.end(body);
}

export function sendBuffer(req, res, buffer, contentType, { cacheControl = 'private, max-age=3600' } = {}) {
  const headers = {
    'content-type': contentType,
    'content-length': buffer.length,
    'cache-control': cacheControl,
    ...securityHeaders(false)
  };
  if (buffer.length > 1024 && /\bgzip\b/i.test(req.headers['accept-encoding'] || '') && /^text\/|application\/(json|yaml|javascript)/.test(contentType)) {
    const zipped = gzipSync(buffer);
    headers['content-encoding'] = 'gzip';
    headers['content-length'] = zipped.length;
    headers.vary = 'accept-encoding';
    res.writeHead(200, headers);
    res.end(zipped);
    return;
  }
  res.writeHead(200, headers);
  res.end(buffer);
}

export function createRateLimiter({ limit = 120, windowMs = 60_000 } = {}) {
  const buckets = new Map();
  let lastSweep = Date.now();

  return function check(key) {
    const now = Date.now();
    if (now - lastSweep > windowMs * 5) {
      for (const [bucketKey, bucket] of buckets) {
        if (now - bucket.startedAt > windowMs * 2) buckets.delete(bucketKey);
      }
      lastSweep = now;
    }
    let bucket = buckets.get(key);
    if (!bucket || now - bucket.startedAt >= windowMs) {
      bucket = { startedAt: now, count: 0 };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    const remaining = Math.max(0, limit - bucket.count);
    return {
      allowed: bucket.count <= limit,
      remaining,
      resetAt: bucket.startedAt + windowMs,
      limit
    };
  };
}

export function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
  });
}
