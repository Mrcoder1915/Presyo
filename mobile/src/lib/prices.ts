// Demo-mode version of the database's price selection, plus screen helpers.
import type { Commodity, HistoryRow, PriceRow, Scope } from './types';

export type Entry = HistoryRow & { slug: string; area: string; updated_at: string };
export type Area = { scope: Scope; key: string };

const DAY = 86400000;
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** Calendar date in the Philippines (UTC+8, no daylight saving). */
export const phDate = (when: Date = new Date()) => new Date(when.getTime() + 8 * 3600000).toISOString().slice(0, 10);
export const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round((s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2) * 100) / 100;
};

const sourceRank = (e: Entry) => (e.source === 'community' && e.is_verified ? 1 : e.source === 'da' ? 2 : 3);

export function trendOf(price: number, previous: number) {
  const trend = price > previous * 1.02 ? 'up' : price < previous * 0.98 ? 'down' : 'stable';
  return { trend, change_pct: Math.round(((price - previous) / previous) * 1000) / 10 } as const;
}

/** areas must be ordered from most local to widest. */
export function selectPrices(commodities: Commodity[], entries: Entry[], areas: Area[], today: string): PriceRow[] {
  const rank = (e: Entry) => areas.findIndex((a) => a.scope === e.scope && a.key === e.area);
  const covered = entries.filter((e) => rank(e) >= 0);
  return commodities.map((c) => {
    const mine = covered.filter((e) => e.slug === c.slug);
    const best = mine
      .filter((e) => e.price_date >= addDays(today, -14) && e.price_date <= today)
      .sort((a, b) => rank(a) - rank(b) || b.price_date.localeCompare(a.price_date) || sourceRank(a) - sourceRank(b))[0];
    const previous = best && mine
      .filter((e) => e.scope === best.scope && e.area === best.area && e.source === best.source
        && e.price_date >= addDays(best.price_date, -14) && e.price_date <= addDays(best.price_date, -7))
      .sort((a, b) => b.price_date.localeCompare(a.price_date))[0];
    return {
      commodity_id: c.id, slug: c.slug, category: c.category, name_en: c.name_en, name_tl: c.name_tl, unit: c.unit,
      price: best?.price ?? null, source: best?.source ?? null, scope: best?.scope ?? null,
      is_verified: best?.is_verified ?? null, report_count: best?.report_count ?? null,
      price_date: best?.price_date ?? null, updated_at: best?.updated_at ?? null,
      ...(best && previous ? trendOf(best.price, previous.price) : { trend: null, change_pct: null }),
    };
  });
}

export const isLocal = (row: PriceRow) => row.price !== null && (row.scope === 'market' || row.scope === 'town');

/** Only compares prices that are really from each town; two regional averages say nothing. */
export function compareRows(mine: PriceRow[], theirs: PriceRow[]) {
  const other = new Map(theirs.map((r) => [r.commodity_id, r]));
  return mine.flatMap((a) => {
    const b = other.get(a.commodity_id);
    if (!b || (!isLocal(a) && !isLocal(b))) return [];
    const difference = isLocal(a) && isLocal(b) ? Math.round((b.price! - a.price!) * 100) / 100 : null;
    return [{ mine: a, theirs: b, difference }];
  });
}
