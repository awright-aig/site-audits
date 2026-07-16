#!/usr/bin/env node
/**
 * Run Pa11y (accessibility) audit against URLs.
 * Usage: node scripts/audit-pa11y.mjs <url> [<url>...]
 *        node scripts/audit-pa11y.mjs --site=spray-liquid-green
 */

import pa11y from 'pa11y';
import { writeFile, mkdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const args = process.argv.slice(2);
const flags = parseFlags(args);
let urls = flags.urls || [];

let sites = [];
try {
  sites = JSON.parse(await readFile(join(ROOT, 'sites.json'), 'utf-8')).sites || [];
} catch (e) {
  console.error('Could not load sites.json:', e.message);
  process.exit(1);
}

const auditTargets = buildAuditTargets(urls, flags, sites);
if (auditTargets.length === 0) {
  console.error('No URLs to audit.');
  process.exit(1);
}

console.log(`Auditing ${auditTargets.length} URL(s) with Pa11y (WCAG 2.1 AA)...\n`);

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportDir = join(ROOT, 'reports', timestamp, 'pa11y');
await mkdir(reportDir, { recursive: true });

const summary = [];

for (const target of auditTargets) {
  const start = Date.now();
  try {
    const results = await pa11y(target.url, {
      standard: 'WCAG2AA',
      runners: ['axe', 'htmlcs'],
      chromeLaunchConfig: {
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
        ],
      },
      timeout: 60000,
    });

    const issues = results.issues || [];
    const errors = issues.filter(i => i.type === 'error');
    const warnings = issues.filter(i => i.type === 'warning');
    const notices = issues.filter(i => i.type === 'notice');

    const safeName = target.label.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    await writeFile(
      join(reportDir, `${safeName}.json`),
      JSON.stringify(results, null, 2)
    );

    const duration = ((Date.now() - start) / 1000).toFixed(1);
    summary.push({ target, errors: errors.length, warnings: warnings.length, notices: notices.length, duration });
    printRow(target, errors.length, warnings.length, notices.length, duration);

    // Print top issues for quick review
    if (errors.length > 0) {
      console.log(`     Top issues:`);
      const topErrors = errors.slice(0, 3);
      for (const e of topErrors) {
        console.log(`       - [${e.code}] ${e.message.substring(0, 80)}${e.message.length > 80 ? '...' : ''}`);
        if (e.selector) console.log(`         → ${e.selector.substring(0, 100)}`);
      }
    }
  } catch (e) {
    console.error(`  ✗ ${target.url} — ${e.message}`);
    summary.push({ target, error: e.message });
  }
}

await writeFile(join(reportDir, 'summary.json'), JSON.stringify(summary, null, 2));
console.log(`\n✓ Done. Pa11y reports saved to: reports/${timestamp}/pa11y/`);

function parseFlags(args) {
  const flags = { urls: [] };
  for (const arg of args) {
    if (arg.startsWith('--site=')) flags.site = arg.slice(7);
    else if (arg.startsWith('--page=')) flags.page = arg.slice(7);
    else if (arg.startsWith('--urls=')) flags.urls = arg.slice(7).split(',');
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/audit-pa11y.mjs [<url>...] [--site=ID] [--page=PATH]');
      process.exit(0);
    } else if (!arg.startsWith('--')) {
      flags.urls.push(arg);
    }
  }
  return flags;
}

function buildAuditTargets(urls, flags, sites) {
  if (urls.length > 0) {
    return urls.map((u, i) => ({ url: u, label: `cli-${i}` }));
  }
  if (flags.site) {
    const site = sites.find(s => s.id === flags.site);
    if (!site) {
      console.error(`Site not found: ${flags.site}`);
      process.exit(1);
    }
    const pages = flags.page ? [flags.page] : site.pages || ['/'];
    return pages.map(p => ({
      url: site.url.replace(/\/$/, '') + p,
      label: `${site.id}-${p === '/' ? 'home' : p.replace(/[^a-z0-9]/gi, '-')}`,
    }));
  }
  return sites.map(s => ({ url: s.url, label: s.id }));
}

function printRow(target, errors, warnings, notices, duration) {
  const color = (n, warn = '\x1b[33m', err = '\x1b[31m', ok = '\x1b[32m') => {
    if (n === 0) return ok + '0' + '\x1b[0m';
    if (n < 5) return warn + n + '\x1b[0m';
    return err + n + '\x1b[0m';
  };
  console.log(
    `  ${target.url.padEnd(60)}  ` +
    `errors ${color(errors)}  ` +
    `warn ${color(warnings, '\x1b[33m')}  ` +
    `notice ${color(notices, '\x1b[36m')}  ` +
    `${duration}s`
  );
}
