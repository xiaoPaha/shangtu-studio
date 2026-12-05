import { createHmac, timingSafeEqual } from 'node:crypto';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif'
]);

function base64url(value) {
  return Buffer.from(value, 'utf8').toString('base64url');
}

function signature(payload, secret) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

/**
 * Sign an output image URL so the browser can fetch it through this server.
 * Only URLs that came back from a Flux task are ever signed.
 */
export function signAssetUrl(url, secret, ttlSeconds = 6 * 60 * 60) {
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = base64url(JSON.stringify({ url, exp: expiresAt }));
  return `/api/assets/${body}.${signature(body, secret)}`;
}

export function verifyAssetToken(token, secret) {
  if (typeof token !== 'string') return null;
  const separator = token.lastIndexOf('.');
  if (separator < 10) return null;
  const body = token.slice(0, separator);
  const provided = token.slice(separator + 1);
  const expected = signature(body, secret);
  const providedBuffer = Buffer.from(provided);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length) return null;
  if (!timingSafeEqual(providedBuffer, expectedBuffer)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!payload || typeof payload.url !== 'string') return null;
  if (!Number.isFinite(payload.exp) || payload.exp < Math.floor(Date.now() / 1000)) return null;

  try {
    const url = new URL(payload.url);
    if (url.protocol !== 'https:') return null;
    if (url.port && url.port !== '443') return null;
    const hostname = url.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.local') ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
      hostname.startsWith('[')
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function isPrivateIpv4(hostname) {
  const parts = hostname.split('.').map((part) => Number(part));
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false;
  }
  const [a, b] = parts;
  return (
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function isFetchableImageUrl(url, maxBytes = 20 * 1024 * 1024) {
  if (!url || !['http:', 'https:'].includes(url.protocol)) return false;
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  const hostname = url.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    isPrivateIpv4(hostname) ||
    hostname.startsWith('[')
  ) {
    return false;
  }
  return maxBytes > 0;
}

export async function fetchImage(url, { maxBytes = 20 * 1024 * 1024, timeoutMs = 30_000 } = {}) {
  if (!isFetchableImageUrl(url, maxBytes)) {
    throw Object.assign(new Error('Unsupported image URL.'), { statusCode: 400, code: 'invalid_image_url' });
  }

  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif',
      'user-agent': 'Shangtu-Studio/1.0 (+image-proxy)'
    }
  });

  if (!response.ok) {
    throw Object.assign(new Error(`Image origin responded ${response.status}.`), {
      statusCode: 502,
      code: 'image_fetch_failed'
    });
  }

  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
    throw Object.assign(new Error('Image origin returned an unsupported content type.'), {
      statusCode: 502,
      code: 'unsupported_image_type'
    });
  }

  const declared = Number(response.headers.get('content-length') || 0);
  if (declared && declared > maxBytes) {
    throw Object.assign(new Error('Image is too large.'), { statusCode: 413, code: 'image_too_large' });
  }

  if (!response.body) {
    throw Object.assign(new Error('Image origin returned an empty body.'), {
      statusCode: 502,
      code: 'empty_image'
    });
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw Object.assign(new Error('Image is too large.'), { statusCode: 413, code: 'image_too_large' });
    }
    chunks.push(Buffer.from(value));
  }

  return {
    buffer: Buffer.concat(chunks, total),
    contentType,
    contentLength: total
  };
}
