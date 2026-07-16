#!/usr/bin/env node
/**
 * Run Lighthouse against a single URL and save the report.
 * Usage: node scripts/audit-lighthouse.mjs <url> [<url>...]
 *        node scripts/audit-lighthouse.mjs --site=spray-liquid-green --page=/
 */

import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { writeFile, mkdir, access } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const args = process.argv.slice(2);
const flags = parseFlags(args);
const urls = flags.urls || [];

// Defaults: read sites.json
let sites = [];
try {
  const sitesData = JSON.parse(await readFile(join(ROOT, 'sites.json'), 'utf-8'));
  sites = sitesData.sites || [];
} catch (e) {
  console.error('Could not load sites.json:', e.message);
  process.exit(1);
}

// Build the list of URLs to audit
const auditTargets = buildAuditTargets(urls, flags, sites);

if (auditTargets.length === 0) {
  console.error('No URLs to audit. Pass URLs as args, or use --site=ID --page=PATH, or list sites in sites.json');
  process.exit(1);
}

console.log(`Auditing ${auditTargets.length} URL(s) with Lighthouse...\n`);

const chrome = await launch({
  chromePath: process.env.CHROME_PATH || undefined,
  chromeFlags: [
    '--headless=new',
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-gpu',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-default-apps',
    '--disable-sync',
    '--metrics-recording-only',
    '--no-first-run',
    '--mute-audio',
  ],
});
const options = {
  logLevel: 'error',
  output: ['html', 'json'],
  onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
  port: chrome.port,
};

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportDir = join(ROOT, 'reports', timestamp);
await mkdir(reportDir, { recursive: true });

const summary = [];

for (const target of auditTargets) {
  const start = Date.now();
  try {
    const result = await lighthouse(target.url, options);
    const { lhr } = result;

    const scores = {
      performance: Math.round((lhr.categories.performance?.score || 0) * 100),
      accessibility: Math.round((lhr.categories.accessibility?.score || 0) * 100),
      bestPractices: Math.round((lhr.categories['best-practices']?.score || 0) * 100),
      seo: Math.round((lhr.categories.seo?.score || 0) * 100),
    };

    const safeName = target.label.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
    await writeFile(join(reportDir, `${safeName}.html`), result.report[0]);
    await writeFile(join(reportDir, `${safeName}.json`), result.report[1]);

    const duration = ((Date.now() - start) / 1000).toFixed(1);
    summary.push({ target, scores, duration });
    printRow(target, scores, duration);
  } catch (e) {
    console.error(`  ✗ ${target.url} — ${e.message}`);
    summary.push({ target, error: e.message });
  }
}

await writeFile(join(reportDir, 'summary.json'), JSON.stringify(summary, null, 2));

// Create/overwrite a "latest" symlink
try {
  await access(join(ROOT, 'reports/latest'));
} catch {
  await mkdir(join(ROOT, 'reports/latest'), { recursive: true });
}
// (proper symlink would need additional platform handling)

await chrome.kill();

console.log(`\n✓ Done. Reports saved to: reports/${timestamp}/`);
console.log(`  Open the HTML report: open reports/${timestamp}/*.html`);

// Exit with error code if any score is below 70 (configurable)
const minScore = parseInt(process.env.MIN_SCORE || '70', 10);
const failed = summary.filter(s => s.scores && Object.values(s.scores).some(v => v < minScore));
if (failed.length > 0) {
  console.log(`\n⚠ ${failed.length} URL(s) have scores below ${minScore}`);
  // Don't exit non-zero — let humans decide
}

function parseFlags(args) {
  const flags = { urls: [] };
  for (const arg of args) {
    if (arg.startsWith('--site=')) flags.site = arg.slice(7);
    else if (arg.startsWith('--page=')) flags.page = arg.slice(7);
    else if (arg.startsWith('--urls=')) flags.urls = arg.slice(7).split(',');
    else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node scripts/audit-lighthouse.mjs [<url>...] [--site=ID] [--page=PATH] [--urls=url1,url2]');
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
      console.error(`Site not found: ${flags.site}. Available: ${sites.map(s => s.id).join(', ')}`);
      process.exit(1);
    }
    const pages = flags.page ? [flags.page] : site.pages || ['/'];
    return pages.map(p => ({
      url: site.url.replace(/\/$/, '') + p,
      label: `${site.id}-${p === '/' ? 'home' : p.replace(/[^a-z0-9]/gi, '-')}`,
    }));
  }
  // Default: audit all homepages
  return sites.map(s => ({ url: s.url, label: s.id }));
}

function printRow(target, scores, duration) {
  const pct = (n) => `${n}`.padStart(3);
  const cell = (n) => {
    if (n >= 90) return `\x1b[32m${pct(n)}\x1b[0m`;
    if (n >= 50) return `\x1b[33m${pct(n)}\x1b[0m`;
    return `\x1b[31m${pct(n)}\x1b[0m`;
  };
  console.log(
    `  ${target.url.padEnd(60)}  ` +
    `perf ${cell(scores.performance)}  ` +
    `a11y ${cell(scores.accessibility)}  ` +
    `bp ${cell(scores.bestPractices)}  ` +
    `seo ${cell(scores.seo)}  ` +
    `${duration}s`
  );
}
