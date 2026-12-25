import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDpi } from '../lib/parse-dpi.mjs';
import { selectDaRows, findDpiLinks } from '../lib/validate.mjs';

const commodities = JSON.parse(readFileSync(new URL('../data/commodities.json', import.meta.url), 'utf8'));
const parsed = await parseDpi(readFileSync(new URL('./fixtures/dpi-2026-12-22.pdf', import.meta.url)));
const price = (label) => parsed.rows.find((r) => `${r.section}|${r.label}` === label)?.price;

test('reads the date and region', () => {
  assert.equal(parsed.date, '2026-12-22');
  assert.equal(parsed.isNcr, true);
});

test('keeps prices beside the right items', () => {
  assert.equal(price('PORK|Belly (Liempo), Local'), 372.67);
  assert.equal(price('PORK|Belly (Liempo), Imported'), 314.39);
  assert.equal(price('BEEF|Brisket (Punta y Pecho), Local'), 452.41);
  assert.equal(price('EGG|Chicken Egg (White, Medium)'), 8.17);
  assert.equal(price('OTHER BASIC COMMODITIES|Cooking Oil (Palm)'), 102.66);
  assert.equal(price('SPICES|White Onion, Local'), null);
});

test('tells apart the same label in different sections', () => {
  assert.notEqual(price('BEEF OFFALS|Heart, Local'), price('PORK OFFALS|Heart, Local'));
});

test('every commodity maps to a row', () => {
  const rows = selectDaRows(parsed, commodities, { minMatched: 1 });
  assert.equal(rows.length, commodities.length - 1); // white onion is n/a that day
});

test('rejects a file whose layout or values look wrong', () => {
  assert.throws(() => selectDaRows({ ...parsed, rows: parsed.rows.slice(0, 40) }, commodities), /only/);
  assert.throws(() => selectDaRows({ ...parsed, isNcr: false }, commodities), /Capital/);
  const rows = parsed.rows.map((r) => (r.label === 'Tomato' ? { ...r, price: 9999 } : r));
  assert.throws(() => selectDaRows({ ...parsed, rows }, commodities), /out of range/);
});

test('finds report links and prefers revised files', () => {
  const links = findDpiLinks(`
    <a href="/a/Daily-Price-Index-December-17-2026.pdf"></a>
    <a href="/a/Revised-Daily-Price-Index-December-17-2026.pdf"></a>
    <a href="/a/December-24-2026-DPI-AFC.pdf"></a>
    <a href="/a/Daily-Cigarette-Price-Monitoring-May-19-2026.pdf"></a>`, 'https://www.da.gov.ph/price-monitoring/');
  assert.deepEqual(links.map((l) => l.date), ['2026-12-24', '2026-12-17']);
  assert.match(links[1].url, /Revised/);
});
