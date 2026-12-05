import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeTask,
  normalizeModels,
  normalizeGenerateBody,
  resolveFluxKey,
  FluxApiError
} from '../src/flux.mjs';
import { signAssetUrl, verifyAssetToken } from '../src/assets.mjs';

test('normalizeTask reads images from common output shapes', () => {
  const shapes = [
    {
      data: {
        id: 'task-1',
        status: 'succeeded',
        output: { images: [{ url: 'https://cdn.example.com/a.png' }] }
      }
    },
    {
      data: {
        id: 'task-2',
        status: 'succeeded',
        output: { image_urls: ['https://cdn.example.com/b.png'] }
      }
    },
    {
      data: {
        id: 'task-3',
        status: 'succeeded',
        output: ['https://cdn.example.com/c.png']
      }
    },
    {
      data: {
        id: 'task-4',
        status: 'succeeded',
        images: [{ url: 'https://cdn.example.com/d.png' }]
      }
    }
  ];
  for (const [index, payload] of shapes.entries()) {
    const task = normalizeTask(payload);
    assert.equal(task.status, 'succeeded');
    assert.equal(task.images.length, 1);
    assert.match(task.images[0], new RegExp(`${String.fromCharCode(97 + index)}\\.png$`));
  }
});

test('normalizeTask never mistakes input image_urls for output', () => {
  const task = normalizeTask({
    data: {
      id: 'task-edit',
      status: 'processing',
      image_urls: ['https://cdn.example.com/input.png']
    }
  });
  assert.deepEqual(task.images, []);
});

test('normalizeTask exposes failed task errors', () => {
  const task = normalizeTask({
    data: {
      id: 'task-fail',
      status: 'failed',
      error: { code: 'generation_failed', message: '内容审核未通过', request_id: 'req_1' }
    }
  });
  assert.equal(task.status, 'failed');
  assert.equal(task.error.code, 'generation_failed');
  assert.equal(task.error.message, '内容审核未通过');
  assert.equal(task.error.requestId, 'req_1');
});

test('normalizeModels filters video models and keeps capabilities', () => {
  const models = normalizeModels({
    data: [
      {
        id: 'gpt-image-2.6-flare',
        name: 'GPT Image 2.6 Flare',
        type: 'image',
        aspect_ratios: ['1:1', '3:4'],
        sizes: ['1K', '2K']
      },
      {
        id: 'vendor-video-1',
        name: 'Video Model',
        type: 'video'
      }
    ]
  });
  assert.equal(models.length, 1);
  assert.equal(models[0].id, 'gpt-image-2.6-flare');
  assert.deepEqual(models[0].aspectRatios, ['1:1', '3:4']);
  assert.deepEqual(models[0].sizes, ['1K', '2K']);
});

test('normalizeModels supports nested image model arrays', () => {
  const models = normalizeModels({
    data: {
      image_models: [
        { id: 'doubao-seedream-5-0-pro-260628', name: 'Seedream 5.0 Pro', type: 'image' }
      ],
      video_models: [{ id: 'video-x', type: 'video' }]
    }
  });
  assert.equal(models.length, 1);
  assert.equal(models[0].id, 'doubao-seedream-5-0-pro-260628');
});

test('normalizeGenerateBody validates and constructs the Flux request', () => {
  const normalized = normalizeGenerateBody({
    model: 'gpt-image-2.6-flare',
    prompt: 'A premium serum on a white background',
    mode: 'generate',
    aspectRatio: '3:4',
    size: '2K'
  });
  assert.equal(normalized.body.count, 1);
  assert.equal(normalized.body.mode, 'generate');
  assert.equal(normalized.body.aspect_ratio, '3:4');
  assert.equal(normalized.body.size, '2K');
  assert.ok(normalized.idempotencyKey.length >= 8);
  assert.ok(/^[A-Za-z0-9._:-]+$/.test(normalized.idempotencyKey));
});

test('normalizeGenerateBody requires reference images in edit mode', () => {
  assert.throws(
    () => normalizeGenerateBody({ model: 'gpt-image-2', prompt: 'Edit this', mode: 'edit' }),
    (error) => error instanceof FluxApiError && error.code === 'missing_image_urls'
  );
  const normalized = normalizeGenerateBody({
    model: 'gpt-image-2',
    prompt: 'Only replace the background',
    mode: 'edit',
    imageUrls: ['https://cdn.example.com/input.png']
  });
  assert.deepEqual(normalized.body.image_urls, ['https://cdn.example.com/input.png']);
});

test('normalizeGenerateBody rejects invalid inputs', () => {
  assert.throws(() => normalizeGenerateBody({ prompt: 'x' }), FluxApiError);
  assert.throws(() => normalizeGenerateBody({ model: 'm', prompt: 'x' }), FluxApiError);
  assert.throws(
    () => normalizeGenerateBody({ model: 'm', prompt: 'valid prompt', aspectRatio: 'wide' }),
    FluxApiError
  );
  assert.throws(
    () => normalizeGenerateBody({ model: 'm', prompt: 'valid prompt', size: 'huge' }),
    FluxApiError
  );
});

test('resolveFluxKey prefers client key and enforces allowClientKey', () => {
  const runtime = { allowClientKey: true, fluxApiKey: '' };
  const request = { headers: { 'x-flux-key': 'fa_live_abcdefgh' } };
  assert.equal(resolveFluxKey(request, runtime).source, 'client');
  assert.throws(
    () => resolveFluxKey(request, { ...runtime, allowClientKey: false }),
    (error) => error.code === 'client_key_disabled'
  );
  assert.throws(
    () => resolveFluxKey({ headers: {} }, runtime),
    (error) => error.code === 'missing_api_key'
  );
  assert.equal(
    resolveFluxKey({ headers: {} }, { ...runtime, fluxApiKey: 'fa_live_server1234' }).source,
    'server'
  );
});

test('asset tokens are signed, HTTPS-only and expire', () => {
  const secret = 'test-secret';
  const token = signAssetUrl('https://cdn.example.com/image.png', secret, 3600).split('/').pop();
  const verified = verifyAssetToken(token, secret);
  assert.equal(verified.href, 'https://cdn.example.com/image.png');
  assert.equal(verifyAssetToken(token, 'wrong-secret'), null);
  const expired = signAssetUrl('https://cdn.example.com/image.png', secret, -1).split('/').pop();
  assert.equal(verifyAssetToken(expired, secret), null);
  const insecure = signAssetUrl('http://cdn.example.com/image.png', secret, 3600).split('/').pop();
  assert.equal(verifyAssetToken(insecure, secret), null);
});
