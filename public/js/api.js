const KEY_STORAGE = 'shangtu.fluxKey';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'request_failed', requestId = null, details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

export function getStoredKey() {
  try {
    return sessionStorage.getItem(KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function storeKey(key, remember = true) {
  try {
    if (remember && key) sessionStorage.setItem(KEY_STORAGE, key);
    else sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    // Private-mode storage can fail; the in-memory key still works.
  }
}

export function clearStoredKey() {
  try {
    sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    // Ignore.
  }
}

async function request(path, { method = 'GET', body, key, signal } = {}) {
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (key) headers['x-flux-key'] = key;

  let response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
      credentials: 'same-origin'
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiError('无法连接本地服务，请确认 npm start 仍在运行。', { code: 'network_error' });
  }

  const text = await response.text();
  let payload = {};
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError('服务返回了非 JSON 响应。', {
      status: response.status,
      code: 'invalid_response'
    });
  }

  if (!response.ok) {
    const apiError = payload?.error || {};
    throw new ApiError(apiError.message || `请求失败（HTTP ${response.status}）`, {
      status: response.status,
      code: apiError.code || `http_${response.status}`,
      requestId: apiError.requestId || payload.requestId || response.headers.get('x-request-id'),
      details: apiError.details || null
    });
  }

  return payload;
}

export const api = {
  health: () => request('/api/health'),
  config: () => request('/api/config'),
  meta: () => request('/api/meta'),
  library: () => request('/api/library'),
  optimize: (brief) => request('/api/optimize', { method: 'POST', body: brief }),
  upload: (payload) => request('/api/uploads', { method: 'POST', body: payload }),
  models: (key) => request('/api/flux/models', { key }),
  generate: (body, key) => request('/api/flux/generate', { method: 'POST', body, key }),
  task: (taskId, key, signal) =>
    request(`/api/flux/tasks/${encodeURIComponent(taskId)}`, { key, signal })
};
