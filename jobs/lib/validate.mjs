/** Turns parsed DA rows into the rows to store. Throws if the file looks wrong. */
export function selectDaRows(parsed, commodities, { minMatched = 0.7 } = {}) {
  if (!parsed.date) throw new Error('no report date found');
  if (!parsed.isNcr) throw new Error('not a National Capital Region report');
  const prices = new Map(parsed.rows.map((r) => [`${r.section}|${r.label}`, r.price]));
  const out = [];
  let found = 0;
  let expected = 0;
  for (const c of commodities) {
    for (const source_label of c.aliases) {
      expected++;
      if (prices.has(source_label)) found++;
      const price = prices.get(source_label);
      if (price === null || price === undefined) continue; // "n/a"
      if (price < c.min_price || price > c.max_price) throw new Error(`${source_label}: ${price} is out of range`);
      out.push({ source_label, price });
    }
  }
  // A changed layout shows up as missing labels, so reject the whole file.
  if (found < expected * minMatched) throw new Error(`only ${found} of ${expected} items found`);
  return out;
}

/** Daily Price Index PDF links on DA's page, newest first. */
export function findDpiLinks(html, base) {
  const links = new Map();
  for (const [, href] of html.matchAll(/href="([^"]+\.pdf)"/gi)) {
    const file = href.split('/').at(-1);
    if (!/Daily-Price-Index|DPI-AFC/i.test(file)) continue;
    const m = file.match(/(January|February|March|April|May|June|July|August|September|October|November|December)-(\d{1,2})-(\d{4})/i);
    if (!m) continue;
    const date = new Date(`${m[1]} ${m[2]}, ${m[3]} UTC`).toISOString().slice(0, 10);
    // A "Revised" file replaces the original for the same day.
    if (!links.has(date) || /revised/i.test(file)) links.set(date, new URL(href, base).href);
  }
  return [...links].sort((a, b) => b[0].localeCompare(a[0])).map(([date, url]) => ({ date, url }));
}
