#!/usr/bin/env node
/**
 * Repository/data checks that do not require dependencies.
 * Run: npm run check
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(process.cwd());
const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));
  } catch (error) {
    fail(`${path}: ${error.message}`);
    return null;
  }
}

function walk(dir, results = []) {
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    if (['.git', 'node_modules', '.tmp', '.env', 'docs', 'coverage'].includes(entry.name)) continue;
    const rel = join(dir, entry.name);
    if (entry.isDirectory()) walk(rel, results);
    else results.push(rel);
  }
  return results;
}

const requiredFiles = [
  'README.md',
  'README.en.md',
  'LICENSE',
  '.gitignore',
  '.env.example',
  'package.json',
  'server.mjs',
  'openapi.yaml',
  'Dockerfile',
  'docker-compose.yml',
  '.github/workflows/ci.yml',
  'src/optimizer/index.mjs',
  'src/uploads.mjs',
  'data/prompt-library.json',
  'public/assets/product-toy.svg',
  'public/index.html',
  'public/styles.css',
  'public/app.js',
  'docs/screenshots/home.webp',
  'docs/screenshots/studio.webp',
  'docs/screenshots/edit.webp',
  'docs/screenshots/color-picker.webp',
  'docs/screenshots/social-preview.png',
  'examples/openapi-demo.mjs',
  'examples/flux-art-smoke.mjs'
];

for (const file of requiredFiles) {
  if (!existsSync(resolve(ROOT, file))) fail(`Missing required file: ${file}`);
}

const pkg = readJson('package.json');
if (pkg) {
  if (!pkg.engines?.node) fail('package.json must declare engines.node');
  if (pkg.dependencies && Object.keys(pkg.dependencies).length) {
    fail('This project must stay dependency-free; move packages to devDependencies only if truly needed.');
  }
  if (!pkg.scripts?.test) fail('package.json is missing the test script');
}

const library = readJson('data/prompt-library.json');
if (library) {
  if (!Array.isArray(library.items) || library.items.length < 40) {
    fail(`Prompt library must contain at least 40 items (found ${library.items?.length ?? 0}).`);
  }
  const categories = new Set((library.categories || []).map((item) => item.id));
  const ids = new Set();
  const requiredFields = ['id', 'category', 'titleZh', 'titleEn', 'promptZh', 'promptEn', 'negativeZh', 'negativeEn', 'tipZh', 'tipEn'];
  for (const item of library.items || []) {
    if (ids.has(item.id)) fail(`Duplicate prompt id: ${item.id}`);
    ids.add(item.id);
    for (const field of requiredFields) {
      if (typeof item[field] !== 'string' || !item[field].trim()) {
        fail(`Prompt ${item.id || '(missing id)'} has an empty/missing field: ${field}`);
      }
    }
    if (!categories.has(item.category)) fail(`Prompt ${item.id} uses unknown category ${item.category}`);
    for (const lang of ['Zh', 'En']) {
      const prompt = item[`prompt${lang}`];
      if (prompt && prompt.length < 60) warn(`Prompt ${item.id} ${lang} is unusually short (${prompt.length} chars).`);
    }
  }
  if (ids.size < 40) fail('Prompt library must have at least 40 unique IDs.');
}

const openapi = existsSync(resolve(ROOT, 'openapi.yaml'))
  ? readFileSync(resolve(ROOT, 'openapi.yaml'), 'utf8')
  : '';
if (!openapi.startsWith('openapi: 3.1.0')) fail('openapi.yaml must declare OpenAPI 3.1.0');
for (const path of ['/api/optimize', '/api/uploads', '/api/uploads/{token}', '/api/flux/generate', '/api/flux/tasks/{taskId}', '/api/assets/{token}']) {
  if (!openapi.includes(`  ${path}:`)) fail(`openapi.yaml is missing path ${path}`);
}

const envExample = existsSync(resolve(ROOT, '.env.example'))
  ? readFileSync(resolve(ROOT, '.env.example'), 'utf8')
  : '';
if (!envExample.includes('FLUX_ART_API_KEY=')) fail('.env.example must document FLUX_ART_API_KEY');
if (existsSync(resolve(ROOT, '.env'))) {
  const gitignore = readFileSync(resolve(ROOT, '.gitignore'), 'utf8');
  if (!/^\.env$/m.test(gitignore)) fail('.gitignore must ignore local .env');
}

const allowlistedDummyKeys = new Set([
  'fa_live_abcdefgh',
  'fa_live_server1234',
  'fa_live_mock_server_key',
  'fa_live_client_key_1234'
]);
const secretPattern = /fa_live_[A-Za-z0-9._-]{8,}/g;
for (const file of walk('.')) {
  if (/\.(png|jpg|jpeg|webp|gif|ico|woff2?|pdf)$/i.test(file)) continue;
  let text;
  try {
    text = readFileSync(resolve(ROOT, file), 'utf8');
  } catch {
    continue;
  }
  if (text.length > 2_000_000) continue;
  const matches = text.match(secretPattern) || [];
  for (const match of matches) {
    if (!allowlistedDummyKeys.has(match)) {
      fail(`Potential Flux Art key in ${relative(ROOT, resolve(ROOT, file))}: ${match.slice(0, 16)}…`);
    }
  }
}

if (warnings.length) {
  console.warn('\nWarnings:');
  for (const message of warnings) console.warn(`  - ${message}`);
}

if (errors.length) {
  console.error('\nChecks failed:');
  for (const message of errors) console.error(`  - ${message}`);
  process.exit(1);
}

console.log('Checks passed.');
console.log(`  Files: ${requiredFiles.length} required paths present`);
console.log(`  Prompt library: ${library?.items.length ?? 0} cards / ${library?.categories.length ?? 0} categories`);
console.log('  OpenAPI: 3.1.0 core paths present');
console.log('  Secrets: no real Flux Art keys detected');
