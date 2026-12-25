// Runs the real migration and seed files in an in-memory Postgres with PostGIS.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { postgis } from '@electric-sql/pglite-postgis';

const root = new URL('../../supabase/', import.meta.url);
const sql = (p) => readFileSync(new URL(p, root), 'utf8');
const A = '00000000-0000-0000-0000-00000000000a';
const B = '00000000-0000-0000-0000-00000000000b';
let db, cab, sl, market, pork, province, region;

const q = async (text, args) => (await db.query(text, args)).rows;
const as = (role, uid = '') => db.exec(`reset role; set test.uid = '${uid}'; set role ${role}`);
const priceOf = async (town, m = null) =>
  (await q('select * from get_prices($1, $2) where commodity_id = $3', [town, m, pork]))[0];
const submit = async (price, { town = cab.code, m = market.id, lat, lng, acc = 20, at = null, id = null } = {}) =>
  (await q('select * from submit_price_report($1, $2, $3, $4, $5, $6, $7, null, $8, $9)',
    [town, pork, price, m, lat ?? market.lat, lng ?? market.lng, acc, at, id]))[0];

before(async () => {
  db = new PGlite({ extensions: { postgis } });
  // Minimal stand-in for what Supabase provides.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
  `);
  // Like a new Supabase project: no table access unless a migration grants it.
  await db.exec(sql('migrations/20261224000000_init.sql'));
  const grants = new URL('migrations/20261224000200_grants.sql', root);
  if (existsSync(grants)) await db.exec(readFileSync(grants, 'utf8'));
  await db.exec('grant usage on schema extensions to anon, authenticated, service_role');
  for (const f of ['00_commodities', '01_geography', '02_markets']) await db.exec(sql(`seed/${f}.sql`));

  [cab] = await q(`select code, province_code, region_code from towns where name = 'Cabanatuan City'`);
  [sl] = await q(`select code from towns where name = 'San Leonardo' and province_code = $1`, [cab.province_code]);
  [market] = await q(`select id::int, st_y(location::geometry) as lat, st_x(location::geometry) as lng
                        from markets where town_code = $1 order by id limit 1`, [cab.code]);
  [{ id: pork }] = await q(`select id::int from commodities where slug = 'pork-belly'`);
  province = cab.province_code;
  region = cab.region_code;
  await db.exec(`
    insert into auth.users values ('${A}'), ('${B}');
    insert into price_reports (source, commodity_id, price, observed_on, scope, area_key) values
      ('da', ${pork}, 360, ph_today() - 8, 'region', '${region}'),
      ('da', ${pork}, 380, ph_today(), 'region', '${region}');
    select refresh_daily_prices(ph_today() - 8), refresh_daily_prices(ph_today());
  `);
});

test('seed loads the whole country', async () => {
  const [n] = await q('select (select count(*) from towns)::int t, (select count(*) from markets)::int m');
  assert.ok(n.t > 1600 && n.m > 1000, JSON.stringify(n));
});

test('falls back to the regional DA price, with trend and empty items', async () => {
  const row = await priceOf(cab.code, market.id);
  assert.deepEqual([row.source, row.scope, row.trend], ['da', 'region', 'up']);
  const [empty] = await q(`select * from get_prices($1) where slug = 'red-onion'`, [cab.code]);
  assert.equal(empty.price, null);
});

test('finds the nearest market', async () => {
  const [near] = await q('select * from nearby_markets($1, $2)', [market.lat, market.lng]);
  assert.equal(Number(near.market_id), market.id);
  assert.equal(near.province_name, 'Nueva Ecija');
});

test('a report inside the geofence is verified and stays in its town', async () => {
  await as('authenticated', A);
  const res = await submit(390);
  assert.deepEqual([res.at_market, res.status], [true, 'accepted']);
  const row = await priceOf(cab.code, market.id);
  assert.deepEqual([row.source, row.is_verified, Number(row.price)], ['community', true, 390]);
  assert.equal((await priceOf(sl.code)).source, 'da');
});

test('resubmitting corrects, and resending the same report is harmless', async () => {
  const id = '11111111-1111-1111-1111-111111111111';
  await submit(400, { id });
  await submit(999, { id });
  const row = await priceOf(cab.code, market.id);
  assert.deepEqual([Number(row.price), row.report_count], [400, 1]);
});

test('a far-away report counts as unverified', async () => {
  await as('authenticated', B);
  const res = await submit(410, { lat: market.lat + 0.2 });
  assert.equal(res.at_market, false);
  assert.equal(Number((await priceOf(cab.code, market.id)).price), 405);
});

test('outliers are held', async () => {
  const res = await submit(900);
  assert.equal(res.status, 'held');
  assert.equal(Number((await priceOf(cab.code, market.id)).price), 400);
});

test('towns without a market accept unverified town reports', async () => {
  const res = await submit(385, { town: sl.code, m: null });
  assert.equal(res.at_market, false);
  const row = await priceOf(sl.code);
  assert.deepEqual([row.source, row.scope, Number(row.price)], ['community', 'town', 385]);
});

test('rejects stale, out-of-range and mismatched reports', async () => {
  await assert.rejects(submit(400, { at: new Date(Date.now() - 72 * 3600e3).toISOString() }), /too old/);
  await assert.rejects(submit(5000), /out of range/);
  await assert.rejects(submit(400, { town: sl.code }), /unknown market/);
});

test('history lists recent prices from every covering area', async () => {
  const rows = await q('select * from get_price_history($1, $2, $3)', [cab.code, pork, market.id]);
  assert.ok(rows.some((r) => r.scope === 'region') && rows.some((r) => r.scope === 'market'));
});

test('users cannot read others, promote themselves or write directly', async () => {
  await as('authenticated', B);
  assert.ok((await q('select user_id from price_reports')).every((r) => r.user_id === B));
  await assert.rejects(db.exec(`update users set role = 'moderator'`), /permission denied/);
  await assert.rejects(db.exec('select refresh_daily_prices(ph_today())'), /permission denied/);
  await assert.rejects(db.exec('select * from due_alerts()'), /permission denied/);
  await assert.rejects(db.exec(`insert into price_reports (source, commodity_id, price, observed_on, scope, area_key)
    values ('da', ${pork}, 1, ph_today(), 'region', '${region}')`), /row-level security|permission denied/);
  assert.equal((await q('select * from list_held_reports()')).length, 0);
  await as('anon');
  await assert.rejects(submit(400), /permission denied/);
  assert.equal((await q('select * from get_prices($1)', [cab.code])).length, 42);
});

test('a moderator can approve or reject held reports and ban', async () => {
  await db.exec(`reset role; update users set role = 'moderator' where id = '${A}'`);
  await as('authenticated', A);
  const [held] = await q('select * from list_held_reports()');
  await db.query('select moderate_report($1, false, true)', [held.report_id]);
  assert.equal((await q('select * from list_held_reports()')).length, 0);
  await as('authenticated', B);
  await assert.rejects(submit(400), /not allowed/);
});

test('alerts fire once past the threshold', async () => {
  await db.exec(`reset role; update users set push_token = 'ExponentPushToken[test]' where id = '${A}'`);
  await as('authenticated', A);
  // One town priced from the region (has a week of history), and one with only a brand-new
  // local price, which has nothing to compare with and must stay quiet.
  const [other] = await q('select code from towns where region_code = $1 and code not in ($2, $3) limit 1',
    [region, cab.code, sl.code]);
  await db.query('insert into price_alerts (town_code, commodity_id) values ($1, $2), ($3, $2)',
    [other.code, pork, cab.code]);
  await as('service_role');
  const due = await q('select * from due_alerts()');
  assert.equal(due.length, 1);
  await db.query('select mark_alerts_sent($1)', [[due[0].alert_id]]);
  assert.equal((await q('select * from due_alerts()')).length, 0);
});

test('deleting an account keeps its reports without the user', async () => {
  await as('authenticated', A);
  await db.exec('select delete_my_account()');
  await db.exec('reset role');
  assert.equal((await q('select * from users where id = $1', [A])).length, 0);
  assert.ok((await q('select * from price_reports where source = $1 and user_id is null', ['community'])).length > 0);
});

test('DA ingestion can be re-run and is closed to app users', async () => {
  await as('service_role');
  const rows = JSON.stringify([{ source_label: 'PORK|Belly (Liempo), Local', price: 372.67 },
    { source_label: 'PORK|Unknown cut', price: 10 }]);
  const run = async () => (await q(`select ingest_da_prices(ph_today(), 'region', '1300000000', 'x', $1) as n`, [rows]))[0].n;
  assert.equal(await run(), 1);
  assert.equal(await run(), 1);
  const [manila] = await q(`select code from towns where region_code = '1300000000' limit 1`);
  assert.equal(Number((await priceOf(manila.code)).price), 372.67);
  await as('authenticated', B);
  await assert.rejects(run(), /permission denied/);
});

test('finds the town that contains a GPS fix', async () => {
  await db.exec('reset role');
  const [row] = await q('select town_at($1, $2) as code', [market.lat, market.lng]);
  assert.equal(row.code, cab.code);
});
