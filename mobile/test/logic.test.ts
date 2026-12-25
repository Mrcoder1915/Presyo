import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAtMarket, nearest } from '../src/lib/geo.ts';
import { compareRows, median, phDate, selectPrices, type Entry } from '../src/lib/prices.ts';
import { flush } from '../src/lib/outbox.ts';
import type { Commodity, ReportInput } from '../src/lib/types.ts';

const pork: Commodity = {
  id: 1, slug: 'pork-belly', category: 'meat', name_en: 'Pork Belly', name_tl: 'Liempo',
  unit: 'kg', min_price: 150, max_price: 900, is_staple: true, sort_order: 1,
};
const entry = (scope: Entry['scope'], area: string, date: string, price: number, source: Entry['source'] = 'da'): Entry => ({
  slug: 'pork-belly', scope, area, price_date: date, price, source, report_count: 1, is_verified: true, updated_at: date,
});
const areas = [{ scope: 'town' as const, key: 'T' }, { scope: 'region' as const, key: 'R' }];

test('geofence needs both distance and GPS accuracy', () => {
  const market = { lat: 15.49, lng: 120.97 };
  assert.equal(isAtMarket({ lat: 15.4901, lng: 120.97, accuracy: 20 }, market), true);
  assert.equal(isAtMarket({ lat: 15.4901, lng: 120.97, accuracy: 500 }, market), false);
  assert.equal(isAtMarket({ lat: 15.50, lng: 120.97, accuracy: 20 }, market), false);
});

test('nearest sorts by distance', () => {
  assert.equal(nearest([{ lat: 2, lng: 0, n: 'far' }, { lat: 1, lng: 0, n: 'near' }], 0, 0)[0].item.n, 'near');
});

test('local price beats a newer regional one, with a trend against a week earlier', () => {
  const [row] = selectPrices([pork], [
    entry('region', 'R', '2026-12-24', 500),
    entry('town', 'T', '2026-12-22', 400),
    entry('town', 'T', '2026-12-14', 380),
  ], areas, '2026-12-24');
  assert.deepEqual([row.price, row.scope, row.trend, row.change_pct], [400, 'town', 'up', 5.3]);
});

test('stale and unrelated prices are ignored', () => {
  const [row] = selectPrices([pork], [entry('region', 'R', '2026-11-01', 500), entry('town', 'X', '2026-12-24', 1)],
    areas, '2026-12-24');
  assert.equal(row.price, null);
  assert.equal(row.trend, null);
});

test('compare only computes a difference for two local prices', () => {
  const [town] = selectPrices([pork], [entry('town', 'T', '2026-12-24', 400)], areas, '2026-12-24');
  const [region] = selectPrices([pork], [entry('region', 'R', '2026-12-24', 380)], areas, '2026-12-24');
  assert.equal(compareRows([town], [region])[0].difference, null);
  assert.equal(compareRows([region], [region]).length, 0);
  assert.equal(compareRows([town], [{ ...town, price: 390 }])[0].difference, -10);
});

test('median and Philippine date', () => {
  assert.equal(median([400, 410, 900]), 410);
  assert.equal(phDate(new Date('2026-12-23T17:00:00Z')), '2026-12-24');
});

test('outbox keeps reports while offline and drops ones the server refuses', async () => {
  const report = (n: number) => ({ clientId: String(n) }) as ReportInput;
  const ok = { atMarket: true, status: 'accepted' as const };
  const result = await flush([report(1), report(2), report(3), report(4)], async (r) => {
    if (r.clientId === '2') throw new Error('price out of range');
    if (r.clientId === '3') throw new TypeError('Network request failed');
    return ok;
  });
  assert.deepEqual([result.sent, result.rejected, result.remaining.map((r) => r.clientId)], [1, 1, ['3', '4']]);
});
