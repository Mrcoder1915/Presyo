// Imports DA's Metro Manila Daily Price Index.
//   node ingest-da.mjs              import the last few days
//   node ingest-da.mjs --days 30    backfill
//   node ingest-da.mjs --dry-run    parse and print, write nothing
import { readFileSync } from 'node:fs';
import { parseDpi } from './lib/parse-dpi.mjs';
import { selectDaRows, findDpiLinks } from './lib/validate.mjs';
import { serviceClient, check } from './lib/supabase.mjs';

const PAGE = 'https://www.da.gov.ph/price-monitoring/';
const NCR = '1300000000';
const headers = { 'User-Agent': 'generic-price-reader' };
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const days = args.includes('--days') ? Number(args[args.indexOf('--days') + 1]) : 5;
if (!Number.isInteger(days) || days < 1) throw new Error('--days needs a positive whole number');

const commodities = JSON.parse(readFileSync(new URL('./data/commodities.json', import.meta.url), 'utf8'));
const db = dryRun ? null : serviceClient();

async function get(url) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

const links = findDpiLinks(await (await get(PAGE)).text(), PAGE).slice(0, days);
if (!links.length) throw new Error('No Daily Price Index links found. Has the DA page changed?');

let failed = 0;
for (const { url } of links.reverse()) {
  try {
    if (!url.startsWith('https://www.da.gov.ph/') && !url.startsWith('https://da.gov.ph/')) throw new Error('unexpected host');
    const parsed = await parseDpi(await (await get(url)).arrayBuffer());
    const rows = selectDaRows(parsed, commodities);
    if (dryRun) console.log(parsed.date, `${rows.length} prices`, url);
    else {
      const n = check(await db.rpc('ingest_da_prices',
        { p_date: parsed.date, p_scope: 'region', p_area: NCR, p_url: url, p_rows: rows }));
      console.log(parsed.date, `stored ${n}`);
    }
  } catch (e) {
    failed++;
    console.error(`FAILED ${url}: ${e.message}`);
  }
}
// A non-zero exit makes the scheduled run send a failure email. Earlier data stays in place.
if (failed) process.exitCode = 1;
