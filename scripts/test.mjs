#!/usr/bin/env node
/**
 * In-process test runner.
 *
 * `node --test` spawns one child per file; that is great in CI, but some
 * restricted Windows/sandbox environments block the child stdio pipes. This
 * runner imports every test file in one process, so `npm test` works in both
 * environments without dependencies.
 */
import { readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const testDir = resolve(process.cwd(), 'test');
const files = readdirSync(testDir)
  .filter((name) => name.endsWith('.test.mjs'))
  .sort();

if (!files.length) {
  console.error('No test files found in test/.');
  process.exit(1);
}

for (const file of files) {
  await import(pathToFileURL(resolve(testDir, file)).href);
}
