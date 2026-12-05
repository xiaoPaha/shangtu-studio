import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';

import { createApp } from '../server.mjs';

const REAL_FETCH = globalThis.fetch;
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nK0AAAAASUVORK5CYII=',
  'base64'
);

let server;
let base;
let upstreamCalls = [];

before(async () => {
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.startsWith('http://127.0.0.1')) return REAL_FETCH(url, options);

    upstreamCalls.push({ url: target, options });
    if (target.endsWith('/openapi/v1/models')) {
      return new Response(
        JSON.stringify({
          data: [
            { id: 'gpt-image-2.6-flare', name: 'GPT Image 2.6 Flare', type: 'image' },
            { id: 'video-only', name: 'Video', type: 'video' }
          ]
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (target.endsWith('/openapi/v1/images/generations')) {
      return new Response(
        JSON.stringify({ data: { id: 'task-from-mock', status: 'queued' } }),
        { status: 201, headers: { 'content-type': 'application/json' } }
      );
    }
    if (target.endsWith('/openapi/v1/tasks/task-from-mock')) {
      return new Response(
        JSON.stringify({
          data: {
            id: 'task-from-mock',
            status: 'succeeded',
            output: { images: [{ url: 'https://cdn.example.com/mock-image.png' }] },
            usage: { points_charged: 40 }
          }
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (target === 'https://cdn.example.com/mock-image.png') {
      return new Response(PNG, {
        status: 200,
        headers: { 'content-type': 'image/png', 'content-length': String(PNG.length) }
      });
    }
    return new Response(JSON.stringify({ error: { message: 'not found' } }), {
      status: 404,
      headers: { 'content-type': 'application/json' }
    });
  };

  const app = createApp({
    config: {
      fluxApiKey: 'fa_live_mock_server_key',
      fluxBaseUrl: 'https://open-api.flux-art.net',
      allowClientKey: false,
      rateLimitPerMin: 1000,
      assetSecret: 'integration-test-secret',
      publicBaseUrl: 'https://studio.example.com'
    }
  });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  globalThis.fetch = REAL_FETCH;
  if (server) await new Promise((resolve) => server.close(resolve));
});

test('full proxy flow: models → create → poll → signed image', async () => {
  const modelsResponse = await REAL_FETCH(`${base}/api/flux/models`);
  assert.equal(modelsResponse.status, 200);
  const models = await modelsResponse.json();
  assert.equal(models.models.length, 1);
  assert.equal(models.models[0].id, 'gpt-image-2.6-flare');
  assert.equal(models.keySource, 'server');

  const createResponse = await REAL_FETCH(`${base}/api/flux/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-image-2.6-flare',
      mode: 'generate',
      prompt: 'A premium serum on a deep green set, soft key light, 85mm.',
      aspectRatio: '1:1',
      size: '2K'
    })
  });
  assert.equal(createResponse.status, 202);
  const created = await createResponse.json();
  assert.equal(created.task.id, 'task-from-mock');
  assert.equal(created.task.status, 'queued');
  assert.equal(created.keySource, 'server');
  assert.ok(created.task.doesNotExist === undefined);
  assert.ok(!JSON.stringify(created).includes('fa_live_mock_server_key'));

  const generationCall = upstreamCalls.find((call) => call.url.endsWith('/images/generations'));
  assert.ok(generationCall);
  assert.equal(generationCall.options.headers.authorization, 'Bearer fa_live_mock_server_key');
  assert.ok(generationCall.options.headers['idempotency-key']);
  const body = JSON.parse(generationCall.options.body);
  assert.equal(body.count, 1);
  assert.equal(body.aspect_ratio, '1:1');
  assert.equal(body.size, '2K');
  assert.equal(body.mode, 'generate');

  const taskResponse = await REAL_FETCH(`${base}/api/flux/tasks/task-from-mock`);
  assert.equal(taskResponse.status, 200);
  const taskData = await taskResponse.json();
  assert.equal(taskData.task.status, 'succeeded');
  assert.equal(taskData.task.images.length, 1);
  assert.match(taskData.task.images[0].url, /mock-image\.png$/);
  assert.match(taskData.task.images[0].proxyUrl, /^\/api\/assets\//);
  assert.equal(taskData.task.usage.points_charged, 40);

  const imageResponse = await REAL_FETCH(`${base}${taskData.task.images[0].proxyUrl}`);
  assert.equal(imageResponse.status, 200);
  assert.equal(imageResponse.headers.get('content-type'), 'image/png');
  const bytes = Buffer.from(await imageResponse.arrayBuffer());
  assert.equal(bytes.length, PNG.length);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('uploaded public image becomes image_urls for an edit task', async () => {
  const pngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nK0AAAAASUVORK5CYII=';
  const uploadResponse = await REAL_FETCH(`${base}/api/uploads`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      filename: 'existing.png',
      mimeType: 'image/png',
      dataUrl: `data:image/png;base64,${pngBase64}`
    })
  });
  assert.equal(uploadResponse.status, 201);
  const upload = (await uploadResponse.json()).upload;
  assert.equal(upload.publicReady, true);

  const generateResponse = await REAL_FETCH(`${base}/api/flux/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-image-2.6-flare',
      mode: 'edit',
      prompt: 'Keep the product and change only the background to a beige studio.',
      imageUrls: [upload.publicUrl],
      aspectRatio: '1:1'
    })
  });
  assert.equal(generateResponse.status, 202);
  const generationCall = upstreamCalls
    .filter((call) => call.url.endsWith('/images/generations'))
    .at(-1);
  assert.ok(generationCall);
  const body = JSON.parse(generationCall.options.body);
  assert.equal(body.mode, 'edit');
  assert.deepEqual(body.image_urls, [upload.publicUrl]);
  assert.match(body.image_urls[0], /^https:\/\/studio\.example\.com\/api\/uploads\//);
});

test('client key is rejected when ALLOW_CLIENT_KEY is false', async () => {
  const response = await REAL_FETCH(`${base}/api/flux/models`, {
    headers: { 'x-flux-key': 'fa_live_client_key_1234' }
  });
  assert.equal(response.status, 401);
  const data = await response.json();
  assert.equal(data.error.code, 'client_key_disabled');
});
