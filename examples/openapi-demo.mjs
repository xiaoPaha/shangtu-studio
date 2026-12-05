#!/usr/bin/env node
/**
 * Zero-key runnable demo.
 *
 * It starts the local app on an ephemeral port (unless BASE_URL is set), then:
 *   1. reads /api/meta and /api/library
 *   2. optimizes examples/sample-brief.json
 *   3. prints the Doubao / Flux prompt summary
 *
 * Run: node examples/openapi-demo.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp } from '../server.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const brief = JSON.parse(readFileSync(resolve(HERE, 'sample-brief.json'), 'utf8'));
const externalBase = process.env.BASE_URL?.replace(/\/+$/, '') || '';

let server;
let base = externalBase;

async function jsonFetch(path, options) {
  const response = await fetch(`${base}${path}`, options);
  const text = await response.text();
  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${path} returned non-JSON (${response.status}): ${text.slice(0, 200)}`);
  }
  if (!response.ok) {
    throw new Error(`${path} failed (${response.status}): ${payload?.error?.message || text}`);
  }
  return payload;
}

async function main() {
  if (!base) {
    const app = createApp({
      config: {
        fluxApiKey: '',
        allowClientKey: false,
        rateLimitPerMin: 1000,
        host: '127.0.0.1'
      }
    });
    server = app.server;
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
    console.log(`Started local app: ${base}`);
  }

  const health = await jsonFetch('/api/health');
  console.log(`Health: ${health.ok ? 'ok' : 'failed'} · v${health.version}`);

  const meta = await jsonFetch('/api/meta');
  console.log(`Workflows: ${meta.workflows.map((item) => item.nameZh).join(' / ')}`);
  console.log(`Library: ${meta.libraryCount} bilingual prompt cards`);

  const optimize = await jsonFetch('/api/optimize', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(brief)
  });
  console.log('\nOptimization');
  console.log(`  Workflow: ${optimize.workflow.nameZh} (${optimize.workflow.id})`);
  console.log(`  Plans: ${optimize.plans.length}`);
  console.log(`  Brief score: ${optimize.score.total}/100 (${optimize.score.grade})`);
  console.log(`  Compliance: ${optimize.compliance.status}`);
  console.log(`  Doubao prompt: ${optimize.prompts.doubaoZh.length} chars`);
  console.log(`  Flux prompt: ${optimize.prompts.fluxEn.length} chars`);
  console.log(`  Copy: "${optimize.copy.headline}" / "${optimize.copy.subheadline}"`);

  const search = await jsonFetch(`/api/library?q=${encodeURIComponent('白底')}`);
  console.log(`Library search "白底": ${search.items.length} cards`);

  console.log('\nNo Flux Art key was used. To generate images, set FLUX_ART_API_KEY and use the web UI or:');
  console.log('  node examples/flux-art-smoke.mjs --generate');
  console.log('\nOpenAPI: /openapi.yaml · Web UI: /');
}

main()
  .catch((error) => {
    console.error(`Demo failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });
