#!/usr/bin/env node
/**
 * Run all audits (Lighthouse + Pa11y) against all configured sites.
 * Usage: node scripts/audit-all.mjs
 *        node scripts/audit-all.mjs --site=spray-liquid-green
 */

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const args = process.argv.slice(2);
const siteFlag = args.find(a => a.startsWith('--site='));
const site = siteFlag ? ['--site', siteFlag.slice(7)] : [];

console.log('═══ Site Audit Suite ═══\n');

console.log('Phase 1/2: Lighthouse (performance, SEO, a11y, best practices)\n');
await run('audit-lighthouse.mjs', site);
console.log('');

console.log('Phase 2/2: Pa11y (WCAG 2.1 AA accessibility)\n');
await run('audit-pa11y.mjs', site);
console.log('');

console.log('═══ All audits complete ═══');
console.log(`Reports: ${ROOT}/reports/<timestamp>/`);

function run(script, extraArgs = []) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [join(__dirname, script), ...extraArgs], { stdio: 'inherit' });
    child.on('close', (code) => code === 0 ? resolve() : reject(new Error(`${script} exited ${code}`)));
    child.on('error', reject);
  });
}
