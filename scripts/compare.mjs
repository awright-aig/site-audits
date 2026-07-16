#!/usr/bin/env node
/**
 * Compare the latest audit report to the previous one and print a diff.
 * Usage: node scripts/compare.mjs [<latest-dir>] [<previous-dir>]
 */

import { readdir, readFile, stat } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const REPORTS = join(ROOT, 'reports');

async function getReportDirs() {
  const entries = await readdir(REPORTS, { withFileTypes: true });
  const dirs = [];
  for (const e of entries) {
    if (e.isDirectory() && e.name !== 'latest') {
      const s = await stat(join(REPORTS, e.name));
      dirs.push({ name: e.name, mtime: s.mtime });
    }
  }
  dirs.sort((a, b) => b.mtime - a.mtime);
  return dirs;
}

async function loadSummary(dir) {
  try {
    return JSON.parse(await readFile(join(REPORTS, dir, 'summary.json'), 'utf-8'));
  } catch {
    return null;
  }
}

const reports = await getReportDirs();
if (reports.length < 2) {
  console.log('Need at least 2 report runs to compare. Found:', reports.length);
  process.exit(0);
}

const [latest, previous] = reports;
const latestData = await loadSummary(latest.name);
const previousData = await loadSummary(previous.name);

if (!latestData || !previousData) {
  console.log('Could not load summaries for both reports.');
  process.exit(1);
}

console.log(`Comparing ${previous.name} → ${latest.name}\n`);

const changes = [];
for (const a of latestData) {
  const b = previousData.find(x => x.target.url === a.target.url);
  if (!b || !a.scores || !b.scores) continue;

  for (const key of ['performance', 'accessibility', 'bestPractices', 'seo']) {
    const delta = a.scores[key] - b.scores[key];
    if (Math.abs(delta) >= 1) {
      changes.push({
        url: a.target.url,
        category: key,
        from: b.scores[key],
        to: a.scores[key],
        delta,
      });
    }
  }
}

if (changes.length === 0) {
  console.log('No score changes (within ±1 point).');
  process.exit(0);
}

// Sort by magnitude of change (biggest regressions first)
changes.sort((a, b) => a.delta - b.delta);

for (const c of changes) {
  const arrow = c.delta > 0 ? '↑' : '↓';
  const color = c.delta > 0 ? '\x1b[32m' : '\x1b[31m';
  const label = c.delta > 0 ? 'improved' : 'regressed';
  console.log(
    `  ${color}${arrow} ${c.delta > 0 ? '+' : ''}${c.delta}\x1b[0m  ` +
    `${c.category.padEnd(15)} ` +
    `${c.from} → ${c.to}  ` +
    `${c.url}`
  );
}

const regressions = changes.filter(c => c.delta < 0);
if (regressions.length > 0) {
  console.log(`\n⚠ ${regressions.length} regression(s) — investigate before next deploy`);
  process.exit(2);
}
