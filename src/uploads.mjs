import { randomBytes } from 'node:crypto';

export class UploadError extends Error {
  constructor(message, { statusCode = 400, code = 'upload_error' } = {}) {
    super(message);
    this.name = 'UploadError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const TYPES = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

export function detectImageType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return TYPES.jpeg;
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return TYPES.png;
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return TYPES.webp;
  }
  return null;
}

/**
 * Decode the browser's data URL safely. Only JPEG/PNG/WebP are accepted:
 * no SVG (script surface), no GIF (not needed for product references).
 */
export function decodeImageDataUrl(dataUrl, maxBytes = 10 * 1024 * 1024) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new UploadError('请上传 base64 图片数据。', { code: 'invalid_upload_data' });
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new UploadError('仅支持 JPEG / PNG / WebP 图片。', {
      statusCode: 415,
      code: 'unsupported_upload_type'
    });
  }
  const declared = match[1].toLowerCase();
  const base64 = match[2].replace(/\s+/g, '');
  const estimatedBytes = Math.ceil((base64.length * 3) / 4);
  if (estimatedBytes > maxBytes + 4) {
    throw new UploadError(`图片不能超过 ${Math.round(maxBytes / 1024 / 1024)}MB。`, {
      statusCode: 413,
      code: 'upload_too_large'
    });
  }

  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch {
    throw new UploadError('图片 base64 数据无法解码。', { code: 'invalid_upload_data' });
  }
  if (buffer.length > maxBytes) {
    throw new UploadError(`图片不能超过 ${Math.round(maxBytes / 1024 / 1024)}MB。`, {
      statusCode: 413,
      code: 'upload_too_large'
    });
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    throw new UploadError('图片内容不是有效的 JPEG / PNG / WebP。', {
      statusCode: 415,
      code: 'invalid_image_content'
    });
  }
  if (detected !== declared) {
    throw new UploadError('图片声明类型与实际内容不一致。', {
      statusCode: 415,
      code: 'image_type_mismatch'
    });
  }

  return { buffer, mimeType: detected };
}

export class UploadStore {
  constructor({ ttlSeconds = 3600, maxBytes = 10 * 1024 * 1024, maxTotalBytes = 64 * 1024 * 1024, maxItems = 20 } = {}) {
    this.ttlSeconds = ttlSeconds;
    this.maxBytes = maxBytes;
    this.maxTotalBytes = maxTotalBytes;
    this.maxItems = maxItems;
    this.items = new Map();
    this.totalBytes = 0;
  }

  cleanup(now = Date.now()) {
    for (const [token, item] of this.items) {
      if (item.expiresAt <= now) {
        this.items.delete(token);
        this.totalBytes -= item.buffer.length;
      }
    }
  }

  evictUntilWithinLimits() {
    while (
      this.items.size > this.maxItems ||
      this.totalBytes > this.maxTotalBytes
    ) {
      const oldestToken = this.items.keys().next().value;
      if (!oldestToken) break;
      const item = this.items.get(oldestToken);
      this.items.delete(oldestToken);
      this.totalBytes -= item.buffer.length;
    }
  }

  add({ buffer, mimeType, filename = 'upload' }) {
    this.cleanup();
    if (!Buffer.isBuffer(buffer) || !buffer.length) {
      throw new UploadError('图片内容为空。', { code: 'empty_upload' });
    }
    if (buffer.length > this.maxBytes) {
      throw new UploadError(`图片不能超过 ${Math.round(this.maxBytes / 1024 / 1024)}MB。`, {
        statusCode: 413,
        code: 'upload_too_large'
      });
    }
    const detected = detectImageType(buffer);
    if (!detected || detected !== mimeType) {
      throw new UploadError('图片类型不受支持。', {
        statusCode: 415,
        code: 'unsupported_upload_type'
      });
    }

    const token = randomBytes(24).toString('base64url');
    const now = Date.now();
    const record = {
      token,
      buffer,
      mimeType,
      filename: String(filename || 'upload').replace(/[^\w.\-()\u4e00-\u9fff ]+/g, '_').slice(0, 120),
      createdAt: now,
      expiresAt: now + this.ttlSeconds * 1000
    };
    this.items.set(token, record);
    this.totalBytes += buffer.length;
    this.evictUntilWithinLimits();
    return { ...record, buffer: undefined, bytes: buffer.length };
  }

  get(token) {
    this.cleanup();
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{20,}$/.test(token)) return null;
    const item = this.items.get(token);
    if (!item) return null;
    if (item.expiresAt <= Date.now()) {
      this.items.delete(token);
      this.totalBytes -= item.buffer.length;
      return null;
    }
    return item;
  }

  delete(token) {
    const item = this.items.get(token);
    if (!item) return false;
    this.items.delete(token);
    this.totalBytes -= item.buffer.length;
    return true;
  }
}

export function normalizePublicBase(value) {
  if (!value) return '';
  try {
    const url = new URL(String(value));
    if (url.protocol !== 'https:') return '';
    return url.origin;
  } catch {
    return '';
  }
}

export function resolvePublicBase({ publicBaseUrl = '', appOrigin = '' } = {}) {
  const explicit = normalizePublicBase(publicBaseUrl);
  if (explicit) return explicit;
  try {
    const origin = new URL(appOrigin);
    if (origin.protocol !== 'https:') return '';
    const host = origin.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1') return '';
    return origin.origin;
  } catch {
    return '';
  }
}

export function publicUploadUrl(publicBaseUrl, token) {
  if (!publicBaseUrl) return null;
  return `${publicBaseUrl}/api/uploads/${token}`;
}
