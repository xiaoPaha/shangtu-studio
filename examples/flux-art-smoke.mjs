#!/usr/bin/env node
/**
 * Direct Flux Art OpenAPI smoke test (does not go through the local app).
 *
 *   node examples/flux-art-smoke.mjs
 *     → validates the key and lists image models; no credits spent.
 *
 *   node examples/flux-art-smoke.mjs --generate
 *     → creates ONE image task and polls for the result. This spends credits.
 *
 * Required: FLUX_ART_API_KEY=fa_live_...
 * Optional: FLUX_ART_BASE_URL=https://open-api.flux-art.net
 */
import { randomUUID } from 'node:crypto';

const key = (process.env.FLUX_ART_API_KEY || '').trim();
const base = (process.env.FLUX_ART_BASE_URL || 'https://open-api.flux-art.net').replace(/\/+$/, '');
const shouldGenerate = process.argv.includes('--generate');
const customPromptIndex = process.argv.indexOf('--prompt');
const prompt =
  customPromptIndex >= 0 && process.argv[customPromptIndex + 1]
    ? process.argv[customPromptIndex + 1]
    : 'A premium skincare serum bottle on a deep green geometric set, soft studio key light, clean copy space on the left, 85mm, commercial product photography.';

if (!/^fa_[A-Za-z0-9._-]{8,200}$/.test(key)) {
  console.error('Set FLUX_ART_API_KEY to a real fa_live_… key first.');
  console.error('Get one at https://flux-art.net/zh/openapi/api-key (paid plan required).');
  process.exit(1);
}

const headers = {
  authorization: `Bearer ${key}`,
  accept: 'application/json'
};

async function readJson(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Non-JSON response (${response.status}): ${text.slice(0, 240)}`);
  }
}

async function listModels() {
  const response = await fetch(`${base}/openapi/v1/models`, { headers });
  const payload = await readJson(response);
  if (!response.ok) {
    throw new Error(`GET /models ${response.status}: ${payload?.error?.message || JSON.stringify(payload)}`);
  }
  const raw =
    (Array.isArray(payload?.data) && payload.data) ||
    payload?.data?.models ||
    payload?.models ||
    [];
  const models = raw.filter((item) => item && typeof item === 'object' && item.id);
  const images = models.filter((item) => !/video/i.test(String(item.type || item.modality || '')));
  console.log(`Connected. ${models.length} models, ${images.length || models.length} image candidates.`);
  for (const model of (images.length ? images : models).slice(0, 12)) {
    console.log(`  - ${model.id}${model.name ? ` · ${model.name}` : ''}`);
  }
  return images[0]?.id || 'gpt-image-2.6-flare';
}

async function createTask(model) {
  const idempotencyKey = `smoke-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`;
  const response = await fetch(`${base}/openapi/v1/images/generations`, {
    method: 'POST',
    headers: {
      ...headers,
      'content-type': 'application/json',
      'Idempotency-Key': idempotencyKey
    },
    body: JSON.stringify({
      model,
      mode: 'generate',
      prompt,
      count: 1,
      aspect_ratio: '1:1',
      size: '1K'
    })
  });
  const payload = await readJson(response);
  if (!response.ok) {
    throw new Error(`POST /images/generations ${response.status}: ${payload?.error?.message || JSON.stringify(payload)}`);
  }
  const task = payload?.data || payload;
  console.log(`Task created: ${task.id} (status: ${task.status || 'queued'}, idempotency: ${idempotencyKey})`);
  return task.id;
}

async function pollTask(taskId) {
  for (let attempt = 1; attempt <= 40; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, attempt <= 3 ? 2500 : 5000));
    const response = await fetch(`${base}/openapi/v1/tasks/${encodeURIComponent(taskId)}`, { headers });
    const payload = await readJson(response);
    if (!response.ok) {
      throw new Error(`GET /tasks ${response.status}: ${payload?.error?.message || JSON.stringify(payload)}`);
    }
    const task = payload?.data || payload;
    console.log(`  ${attempt}. ${task.status || 'unknown'}`);
    if (task.status === 'succeeded') {
      console.log('\nResult:');
      console.log(JSON.stringify(task.output || task, null, 2));
      return;
    }
    if (task.status === 'failed' || task.status === 'canceled') {
      throw new Error(`Task ${task.status}: ${task.error?.message || 'no error message'}`);
    }
  }
  throw new Error('Polling timed out after about 3 minutes.');
}

async function main() {
  console.log(`Flux Art: ${base}`);
  const model = await listModels();
  if (!shouldGenerate) {
    console.log('\nDry run complete. Add --generate to create one image task (spends credits).');
    return;
  }
  console.log(`\nCreating one task with model "${model}"…`);
  const taskId = await createTask(model);
  await pollTask(taskId);
}

main().catch((error) => {
  console.error(`Smoke test failed: ${error.message}`);
  process.exitCode = 1;
});
