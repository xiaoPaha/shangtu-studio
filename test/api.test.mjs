import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

import { createApp } from '../server.mjs';

let server;
let base;

before(async () => {
  const app = createApp({
    config: {
      fluxApiKey: '',
      allowClientKey: true,
      corsOrigins: [],
      rateLimitPerMin: 1000,
      assetSecret: 'test-asset-secret',
      publicBaseUrl: 'https://studio.example.com'
    }
  });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('health and metadata endpoints expose public configuration', async () => {
  const health = await fetch(`${base}/api/health`).then((res) => res.json());
  assert.equal(health.ok, true);
  assert.equal(health.hasServerKey, false);

  const meta = await fetch(`${base}/api/meta`).then((res) => res.json());
  assert.equal(meta.workflows.length, 5);
  assert.ok(meta.categories.length >= 10);
  assert.equal(meta.libraryCount, 40);
  assert.ok(meta.demoBriefs.length >= 3);

  const config = await fetch(`${base}/api/config`).then((res) => res.json());
  assert.equal(config.hasServerKey, false);
  assert.equal(config.allowClientKey, true);
  assert.ok(config.fluxHost.includes('flux-art'));
});

test('library endpoint returns 40 bilingual cards and supports filtering', async () => {
  const all = await fetch(`${base}/api/library`).then((res) => res.json());
  assert.equal(all.items.length, 40);
  assert.equal(all.categories.length, 8);
  const white = await fetch(`${base}/api/library?category=white`).then((res) => res.json());
  assert.equal(white.items.length, 5);
  assert.ok(white.items.every((item) => item.category === 'white'));
  const query = await fetch(`${base}/api/library?q=${encodeURIComponent('咖啡')}`).then((res) => res.json());
  assert.ok(query.items.length >= 1);
});

test('optimize endpoint returns the complete prompt package', async () => {
  const response = await fetch(`${base}/api/optimize`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      productName: '山野冷萃咖啡',
      category: 'food',
      workflow: 'detail',
      platform: 'xiaohongshu',
      sellingPoints: ['低温慢萃 12 小时', '当季单一产区'],
      copyLanguage: 'zh'
    })
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.workflow.id, 'detail');
  assert.equal(data.plans.length, 6);
  assert.ok(data.prompts.doubaoZh);
  assert.ok(data.prompts.fluxEn);
  assert.ok(data.requestId);
  assert.equal(data.meta.aspect, '3:4');
});

test('uploads an existing image and returns preview + public edit URL', async () => {
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nK0AAAAASUVORK5CYII=';
  const response = await fetch(`${base}/api/uploads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      filename: 'existing-product.png',
      mimeType: 'image/png',
      dataUrl: `data:image/png;base64,${pngBase64}`
    })
  });
  assert.equal(response.status, 201);
  const data = await response.json();
  assert.ok(data.upload.id.length >= 20);
  assert.equal(data.upload.publicReady, true);
  assert.match(data.upload.previewUrl, /^\/api\/uploads\//);
  assert.match(data.upload.publicUrl, /^https:\/\/studio\.example\.com\/api\/uploads\//);

  const preview = await fetch(`${base}${data.upload.previewUrl}`);
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('content-type'), 'image/png');
  const bytes = Buffer.from(await preview.arrayBuffer());
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('uploaded public image can be used by an edit optimization', async () => {
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nK0AAAAASUVORK5CYII=';
  const uploadResponse = await fetch(`${base}/api/uploads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      filename: 'existing.jpg',
      mimeType: 'image/png',
      dataUrl: `data:image/png;base64,${pngBase64}`
    })
  });
  const upload = (await uploadResponse.json()).upload;
  const optimizeResponse = await fetch(`${base}/api/optimize`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      productName: '已有商品',
      category: 'general',
      workflow: 'scene',
      referenceUrl: upload.publicUrl,
      editInstruction: '只把背景换成浅米色摄影棚',
      editInstructionEn: 'Replace only the background with a light beige studio',
      copyLanguage: 'zh'
    })
  });
  assert.equal(optimizeResponse.status, 200);
  const data = await optimizeResponse.json();
  assert.equal(data.edit.ready, true);
  assert.equal(data.recommended.mode, 'edit');
  assert.match(data.plans[0].promptZh, /【原图修改】/);
  assert.match(data.plans[0].promptEn, /IMAGE EDIT/);
  assert.match(data.plans[0].generation.imageUrls[0], /^https:\/\/studio\.example\.com\/api\/uploads\//);
});

test('rejects non-image upload data', async () => {
  const response = await fetch(`${base}/api/uploads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      filename: 'bad.svg',
      mimeType: 'image/svg+xml',
      dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+'
    })
  });
  assert.equal(response.status, 415);
  assert.equal((await response.json()).error.code, 'unsupported_upload_type');
});

test('invalid optimize requests return structured 400 errors', async () => {
  const response = await fetch(`${base}/api/optimize`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ category: 'beauty' })
  });
  assert.equal(response.status, 400);
  const data = await response.json();
  assert.equal(data.error.code, 'invalid_brief');
  assert.ok(data.error.message.includes('商品名称'));
});

test('Flux proxy requires a key and does not call upstream without one', async () => {
  const models = await fetch(`${base}/api/flux/models`);
  assert.equal(models.status, 401);
  const modelError = await models.json();
  assert.equal(modelError.error.code, 'missing_api_key');

  const generate = await fetch(`${base}/api/flux/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-image-2.6-flare', prompt: 'test prompt' })
  });
  assert.equal(generate.status, 401);

  const task = await fetch(`${base}/api/flux/tasks/task-123`);
  assert.equal(task.status, 401);
});

test('asset proxy rejects invalid and expired tokens', async () => {
  const response = await fetch(`${base}/api/assets/not-a-token`);
  assert.equal(response.status, 410);
  assert.equal((await response.json()).error.code, 'asset_token_expired');
});

test('static shell, README and OpenAPI are served without exposing dotfiles', async () => {
  const index = await fetch(`${base}/`);
  assert.equal(index.status, 200);
  assert.match(index.headers.get('content-type'), /text\/html/);
  assert.match(await index.text(), /商图工坊/);

  const css = await fetch(`${base}/styles.css`);
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);

  const envFile = await fetch(`${base}/.env`);
  assert.ok([403, 404].includes(envFile.status));

  const readme = await fetch(`${base}/README.md`);
  assert.equal(readme.status, 200);
  assert.match(await readme.text(), /商图工坊/);

  const spec = await fetch(`${base}/openapi.yaml`);
  assert.equal(spec.status, 200);
  assert.match(spec.headers.get('content-type'), /yaml/);
  assert.match(await spec.text(), /openapi: 3\.1\.0/);
});

test('unknown API routes and bad methods return JSON errors', async () => {
  const missing = await fetch(`${base}/api/does-not-exist`);
  assert.equal(missing.status, 404);
  assert.equal((await missing.json()).error.code, 'not_found');

  const method = await fetch(`${base}/api/optimize`);
  assert.equal(method.status, 405);
  assert.equal((await method.json()).error.code, 'method_not_allowed');
});

test('path traversal attempts are rejected', async () => {
  const response = await fetch(`${base}/%2e%2e/%2e%2e/Windows/win.ini`);
  assert.ok(response.status >= 400);
});
