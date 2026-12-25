// Parser for DA's "Daily Price Index" PDF. Rows are matched by position on the page:
// plain text extraction puts prices beside the wrong commodities.
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const NAME_MAX_X = 260; // commodity column
const PRICE_MIN_X = 440; // price column
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september',
  'october', 'november', 'december'];

export function parseDate(text) {
  const m = text.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s*(\d{4})/i);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
  return `${m[3]}-${String(month).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

/** items: [{x, y, text}] for one page, returned in reading order. price is null for
 *  "n/a" and undefined for lines that have none (headings). */
export function rowsFromItems(items) {
  const lines = new Map();
  for (const i of items.filter((i) => i.x < NAME_MAX_X).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const y = Math.round(i.y);
    lines.set(y, `${lines.get(y) ?? ''}${lines.has(y) ? ' ' : ''}${i.text.trim()}`);
  }

  // Join names that wrap onto a second line ("…Tuwalya," / "Local").
  const labels = [];
  for (const [y, text] of [...lines].sort((a, b) => b[0] - a[0])) {
    const prev = labels.at(-1);
    if (prev && /[,/]$/.test(prev.label) && prev.bottom - y <= 14) {
      prev.label += ` ${text}`;
      prev.bottom = y;
    } else labels.push({ label: text, top: y, bottom: y });
  }

  const prices = items
    .filter((i) => i.x >= PRICE_MIN_X && /^(n\/a|[\d,]+\.\d{2})$/i.test(i.text.trim()))
    .map((i) => ({ y: i.y, value: /n\/a/i.test(i.text) ? null : Number(i.text.replace(/,/g, '')) }));

  const pairs = [];
  prices.forEach((p, pi) => labels.forEach((l, li) => {
    const gap = Math.abs(p.y - ((l.top + l.bottom) / 2 + 4));
    if (gap <= 10) pairs.push({ gap, pi, li });
  }));
  pairs.sort((a, b) => a.gap - b.gap);

  const usedPrice = new Set();
  const byLabel = new Map();
  for (const { pi, li } of pairs) {
    if (usedPrice.has(pi) || byLabel.has(li)) continue;
    usedPrice.add(pi);
    byLabel.set(li, prices[pi].value);
  }
  return labels.map((l, li) => ({ label: l.label, price: byLabel.get(li) }));
}

export async function parseDpi(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const rows = [];
  let header = '';
  let section = ''; // headings carry over page breaks
  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent();
    const cells = items.filter((i) => i.str.trim())
      .map((i) => ({ x: i.transform[4], y: i.transform[5], text: i.str }));
    if (p === 1) header = cells.map((c) => c.text).join(' ');
    for (const row of rowsFromItems(cells)) {
      if (row.price !== undefined) rows.push({ section, ...row });
      else if (/^[A-Z][A-Z &,/()-]+$/.test(row.label) && !row.label.startsWith('COMMODITY')) section = row.label;
    }
  }
  return {
    date: parseDate(header),
    isNcr: /National Capital Region/i.test(header),
    pages: doc.numPages,
    rows,
  };
}
