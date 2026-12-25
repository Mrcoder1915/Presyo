// Bundles real recent DA prices into the app, so demo mode shows no made-up numbers.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseDpi } from './lib/parse-dpi.mjs';
import { selectDaRows, findDpiLinks } from './lib/validate.mjs';

const PAGE = 'https://www.da.gov.ph/price-monitoring/';
const headers = { 'User-Agent': 'generic-price-reader' };
const commodities = JSON.parse(readFileSync(new URL('./data/commodities.json', import.meta.url), 'utf8'));
const slugOf = new Map(commodities.flatMap((c) => c.aliases.map((a) => [a, c.slug])));

const links = findDpiLinks(await (await fetch(PAGE, { headers })).text(), PAGE).slice(0, 14);
const days = {};
for (const { url } of links.reverse()) {
  const parsed = await parseDpi(await (await fetch(url, { headers })).arrayBuffer());
  days[parsed.date] = Object.fromEntries(selectDaRows(parsed, commodities).map((r) => [slugOf.get(r.source_label), r.price]));
}
writeFileSync(new URL('../mobile/assets/data/da-snapshot.json', import.meta.url), JSON.stringify(days));
console.log(Object.keys(days));
