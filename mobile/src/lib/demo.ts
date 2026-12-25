// Works without a server: real DA prices bundled with the app, plus reports kept on this phone.
import snapshot from '../../assets/data/da-snapshot.json';
import type { Backend } from './backend';
import { commodities, guessTown, markets, NCR, townByCode } from './data';
import { isAtMarket } from './geo';
import { addDays, median, phDate, selectPrices, type Area, type Entry } from './prices';
import { load, save } from './storage';
import type { Alert, Place, ReportInput } from './types';

type Report = { town: string; market: number | null; slug: string; price: number; date: string; at: boolean; id: string; updated: string };

const days = snapshot as Record<string, Record<string, number>>;
export const snapshotDate = Object.keys(days).sort().at(-1)!;

const daEntries: Entry[] = Object.entries(days).flatMap(([date, prices]) =>
  Object.entries(prices).map(([slug, price]) => ({
    slug, price, price_date: date, scope: 'region' as const, area: NCR, source: 'da' as const,
    report_count: 1, is_verified: true, updated_at: `${date}T00:00:00+08:00`,
  })));

function communityEntries(reports: Report[]): Entry[] {
  const groups = new Map<string, Report[]>();
  for (const r of reports) {
    const keys = [`town|${r.town}`, ...(r.market ? [`market|${r.market}`] : [])];
    for (const k of keys) {
      const key = `${k}|${r.slug}|${r.date}`;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }
  }
  return [...groups].map(([key, list]) => {
    const [scope, area, slug, date] = key.split('|');
    return {
      slug, area, scope: scope as 'town' | 'market', price_date: date, source: 'community' as const,
      price: median(list.map((r) => r.price)), report_count: list.length,
      is_verified: list.some((r) => r.at), updated_at: list.map((r) => r.updated).sort().at(-1)!,
    };
  });
}

function areasFor(place: Place): Area[] {
  const town = townByCode(place.town)!;
  return [
    ...(place.market ? [{ scope: 'market' as const, key: String(place.market) }] : []),
    { scope: 'town', key: town.code },
    ...(town.province ? [{ scope: 'province' as const, key: town.province }] : []),
    { scope: 'region', key: town.region },
  ];
}

// Once the bundled data is over a week old, show it as of its own date instead of hiding it.
const today = () => {
  const now = phDate();
  return now < snapshotDate || now > addDays(snapshotDate, 7) ? snapshotDate : now;
};

const reportsNow = () => load<Report[]>('demo-reports', []);
const allEntries = async () => [...daEntries, ...communityEntries(await reportsNow())];

export const demo: Backend = {
  demo: true,
  async getPrices(place) {
    return selectPrices(commodities, await allEntries(), areasFor(place), today());
  },
  async getHistory(place, commodityId) {
    const slug = commodities.find((c) => c.id === commodityId)!.slug;
    const areas = areasFor(place);
    return (await allEntries())
      .filter((e) => e.slug === slug && areas.some((a) => a.scope === e.scope && a.key === e.area))
      .sort((a, b) => b.price_date.localeCompare(a.price_date));
  },
  async townAt(lat, lng) {
    return guessTown(lat, lng).code;
  },
  async submit(input: ReportInput) {
    const item = commodities.find((c) => c.id === input.commodityId)!;
    if (input.price < item.min_price || input.price > item.max_price) throw new Error('price out of range');
    const market = markets.find((m) => m.id === input.market);
    const at = !!market && !!input.coords && isAtMarket(input.coords, market);
    const reports = await reportsNow();
    const date = phDate(new Date(input.observedAt));
    const others = reports.filter((r) =>
      !(r.town === input.town && r.market === input.market && r.slug === item.slug && r.date === date));
    await save('demo-reports', [...others, {
      town: input.town, market: input.market, slug: item.slug, price: input.price, date, at,
      id: input.clientId, updated: input.observedAt,
    }]);
    return { atMarket: at, status: 'accepted' };
  },
  getAlerts: () => load<Alert[]>('demo-alerts', []),
  async setAlert(alert) {
    const rest = (await load<Alert[]>('demo-alerts', []))
      .filter((a) => a.townCode !== alert.townCode || a.commodityId !== alert.commodityId);
    await save('demo-alerts', [...rest, alert]);
  },
  async removeAlert(townCode, commodityId) {
    const rest = (await load<Alert[]>('demo-alerts', []))
      .filter((a) => a.townCode !== townCode || a.commodityId !== commodityId);
    await save('demo-alerts', rest);
  },
  async saveProfile() {},
  async isModerator() { return false; },
  async heldReports() { return []; },
  async moderate() {},
  async deleteAccount() {
    await save('demo-reports', []);
    await save('demo-alerts', []);
  },
};
