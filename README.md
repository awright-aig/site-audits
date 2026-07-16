# Site Audits

Automated audits for AIG-managed web properties. Runs **Lighthouse** (performance, SEO, a11y, best practices) and **Pa11y** (WCAG 2.1 AA) on every page of every site we manage.

## What this does

- 📊 **Lighthouse audit** — Google's industry-standard tool, 4 categories
- ♿ **Pa11y audit** — deep accessibility check (axe + htmlcs engines)
- 📈 **Trend comparison** — flags score regressions week-over-week
- 🤖 **Weekly automation** — runs every Monday at 9am UTC via GitHub Actions
- 🚨 **Auto-issue on regression** — opens a GitHub issue if any score drops by ≥1 point

## Quick start

### Run audits locally

```bash
# 1. Install dependencies
npm install

# 2. Audit every page of every site in sites.json
npm run audit

# 3. Audit just one site
node scripts/audit-all.mjs --site=spray-liquid-green

# 4. Audit just one URL
node scripts/audit-lighthouse.mjs https://sprayliquidgreen.com/about.html

# 5. Compare this run to the previous one
npm run audit:compare
```

### Output

```
Auditing 8 URL(s) with Lighthouse...

  https://sprayliquidgreen.com/                         perf  88  a11y  92  bp  100  seo 100  3.2s
  https://sprayliquidgreen.com/about.html               perf  85  a11y  95  bp  100  seo 100  2.8s
  https://sprayliquidgreen.com/products.html            perf  87  a11y  94  bp  100  seo 100  2.9s
  https://sprayliquidgreen.com/industries.html          perf  86  a11y  93  bp  100  seo 100  3.1s
  https://sprayliquidgreen.com/why-spray-liquid-green.html  perf 84  a11y 91  bp 100  seo 100  3.0s
  https://sprayliquidgreen.com/franchising.html         perf  87  a11y  93  bp  100  seo 100  2.7s
  https://sprayliquidgreen.com/testimonials.html         perf  85  a11y  90  bp  100  seo 100  3.2s
  https://sprayliquidgreen.com/contact.html             perf  89  a11y  95  bp  100  seo 100  2.6s

✓ Done. Reports saved to: reports/2026-07-16T19-55-00-000Z/
```

Reports are saved as:
- `reports/<timestamp>/<site>-<page>.html` — visual Lighthouse report
- `reports/<timestamp>/<site>-<page>.json` — raw data
- `reports/<timestamp>/pa11y/<site>-<page>.json` — Pa11y findings
- `reports/<timestamp>/summary.json` — machine-readable summary

Open the HTML report in your browser for the full Lighthouse breakdown.

## Adding a new site to monitor

Edit `sites.json` and add an entry:

```json
{
  "id": "my-new-site",
  "name": "My New Site",
  "url": "https://mynewsite.com",
  "type": "marketing",
  "priority": "medium",
  "pages": ["/", "/about", "/contact"],
  "notes": "Short description of the site"
}
```

Next `npm run audit` will pick it up automatically.

## Automated weekly runs

The GitHub Actions workflow at `.github/workflows/weekly-audit.yml`:

- Runs every Monday at 9am UTC
- Audits every site in `sites.json`
- Compares to the previous run
- Opens a GitHub Issue if any score drops
- Uploads full reports as artifacts (90-day retention)

To trigger manually: **Actions tab → Weekly Site Audit → Run workflow**

## Score interpretation

| Score | Meaning |
|---|---|
| 90-100 | 🟢 Good — passing Google Core Web Vitals, top a11y |
| 50-89 | 🟡 Needs improvement — fix before next deploy |
| 0-49 | 🔴 Poor — major issues, will hurt SEO/conversions |

We aim for **90+ on all categories** for marketing sites.

## Exit codes (for CI)

The `audit-lighthouse.mjs` script exits with:
- `0` — all good
- `1` — fatal error
- `2` — `compare.mjs` detected a regression (only in CI mode)

## Requirements

- Node.js 18+
- Chrome / Chromium (for Lighthouse and Pa11y)
- `npm install` pulls ~200MB of dependencies

## Useful commands

```bash
# Run only Lighthouse
npm run audit:lighthouse

# Run only Pa11y
npm run audit:pa11y

# Run on one specific site
node scripts/audit-all.mjs --site=spray-liquid-green

# Run on one URL
node scripts/audit-lighthouse.mjs https://sprayliquidgreen.com/

# View latest report
open reports/latest/index.html    # macOS
xdg-open reports/latest/index.html  # Linux
```

---

Maintained by AIG · 2026
