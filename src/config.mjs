import { existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { resolvePublicBase } from './uploads.mjs';

function loadDotEnv(file = '.env') {
  const path = resolve(process.cwd(), file);
  if (!existsSync(path)) return;
  const text = readFileSync(path, 'utf8');
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv();

// 版本号只认 package.json，避免发版时忘记同步（/api/health 会直接暴露这个值）
function readPackageVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    return typeof pkg.version === 'string' && pkg.version ? pkg.version : '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function bool(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function baseUrl(value) {
  const fallback = 'https://open-api.flux-art.net';
  if (!value) return fallback;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return fallback;
    return `${url.origin}${url.pathname.replace(/\/openapi\/v1\/?$/, '').replace(/\/+$/, '')}`;
  } catch {
    return fallback;
  }
}

const port = positiveInt(process.env.PORT, 8787);
const host = process.env.HOST || '127.0.0.1';
const appName = process.env.APP_NAME || '商图工坊';
const appOrigin = process.env.APP_ORIGIN || `http://${host}:${port}`;
const publicBaseUrl = resolvePublicBase({
  publicBaseUrl: process.env.PUBLIC_BASE_URL || '',
  appOrigin
});

export const config = Object.freeze({
  appName,
  appOrigin,
  version: readPackageVersion(),
  port,
  host,
  fluxApiKey: (process.env.FLUX_ART_API_KEY || '').trim(),
  fluxBaseUrl: baseUrl(process.env.FLUX_ART_BASE_URL),
  defaultModel: (process.env.DEFAULT_FLUX_MODEL || 'gpt-image-2.6-flare').trim(),
  allowClientKey: bool(process.env.ALLOW_CLIENT_KEY, true),
  corsOrigins: (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
  rateLimitPerMin: positiveInt(process.env.RATE_LIMIT_PER_MIN, 120),
  assetSecret: process.env.ASSET_TOKEN_SECRET || randomBytes(32).toString('hex'),
  assetTtlSeconds: positiveInt(process.env.ASSET_TTL_SECONDS, 6 * 60 * 60),
  maxBodyBytes: positiveInt(process.env.MAX_BODY_BYTES, 2 * 1024 * 1024),
  maxImageBytes: positiveInt(process.env.MAX_IMAGE_BYTES, 20 * 1024 * 1024),
  fluxTimeoutMs: positiveInt(process.env.FLUX_TIMEOUT_MS, 30_000),
  publicBaseUrl,
  uploadTtlSeconds: positiveInt(process.env.UPLOAD_TTL_SECONDS, 60 * 60),
  maxUploadBytes: positiveInt(process.env.MAX_UPLOAD_BYTES, 10 * 1024 * 1024),
  uploadMaxTotalBytes: positiveInt(process.env.UPLOAD_MAX_TOTAL_BYTES, 64 * 1024 * 1024),
  uploadMaxItems: positiveInt(process.env.UPLOAD_MAX_ITEMS, 20)
});

export function publicConfig(runtime = config) {
  return {
    appName: runtime.appName,
    version: runtime.version,
    hasServerKey: Boolean(runtime.fluxApiKey),
    allowClientKey: runtime.allowClientKey,
    defaultModel: runtime.defaultModel,
    fluxHost: new URL(runtime.fluxBaseUrl).host,
    officialSite: 'https://flux-art.cn',
    apiDocs: 'https://flux-art.net/zh/openapi/reference',
    rateLimitPerMin: runtime.rateLimitPerMin,
    uploadPublicReady: Boolean(runtime.publicBaseUrl),
    uploadPublicHost: runtime.publicBaseUrl ? new URL(runtime.publicBaseUrl).host : '',
    uploadTtlSeconds: runtime.uploadTtlSeconds,
    maxUploadBytes: runtime.maxUploadBytes
  };
}
