// Bundled reference data: available offline from the first launch.
import geo from '../../assets/data/geo.json';
import items from '../../assets/data/commodities.json';
import { haversineM, nearest } from './geo';
import type { Commodity, Market, Place, Town } from './types';

export const NCR = '1300000000';
export const commodities = items as Commodity[];
export const regions = geo.regions as Record<string, string>;
export const provinces = geo.provinces as Record<string, string>;
export const towns: Town[] = (geo.towns as [string, string, string, string | null, number, number][])
  .map(([code, name, region, province, lat, lng]) => ({ code, name, region, province, lat, lng }));
export const markets: Market[] = (geo.markets as [number, string, string, number, number][])
  .map(([id, town, name, lat, lng]) => ({ id, town, name, lat, lng }));
export const attribution = geo.attribution;

const byCode = new Map(towns.map((t) => [t.code, t]));
export const townByCode = (code: string) => byCode.get(code);
export const marketsIn = (town: string) => markets.filter((m) => m.town === town);
export const areaName = (town: Town) => (town.province ? provinces[town.province] : regions[town.region]) ?? '';

/** The market to show first in a town: the one closest to its centre. */
export function defaultPlace(town: Town, from?: { lat: number; lng: number }): Place {
  const origin = from ?? town;
  const found = nearest(marketsIn(town.code), origin.lat, origin.lng)[0];
  return { town: town.code, market: found?.item.id ?? null };
}

/** Offline guess: a market within 3 km decides the town, otherwise the closest town centre. */
export function guessTown(lat: number, lng: number): Town {
  const market = nearest(markets, lat, lng)[0];
  if (market && market.distance <= 3000) return byCode.get(market.item.town)!;
  return nearest(towns, lat, lng)[0].item;
}

export function nearbyTowns(code: string, count = 6): { town: Town; km: number }[] {
  const here = byCode.get(code);
  if (!here) return [];
  return towns
    .filter((t) => t.code !== code)
    .map((town) => ({ town, km: haversineM(here.lat, here.lng, town.lat, town.lng) / 1000 }))
    .sort((a, b) => a.km - b.km)
    .slice(0, count);
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function searchTowns(query: string, limit = 50): Town[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const wanted = words.join(' ');
  // Matches on the town's own name come before matches that only come from its province.
  const rank = (t: Town) => {
    const name = fold(t.name);
    if (name === wanted) return 0;
    if (name.startsWith(wanted)) return 1;
    return words.every((w) => name.includes(w)) ? 2 : 3;
  };
  return towns
    .filter((t) => {
      const text = fold(`${t.name} ${areaName(t)}`);
      return words.every((w) => text.includes(w));
    })
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, limit);
}
