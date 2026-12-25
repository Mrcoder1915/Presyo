import { regions, townByCode } from './data';
import { scopeNames } from './i18n';
import type { Lang, Scope } from './types';

export const peso = (n: number) => `₱${Number(n).toLocaleString('en-PH', { maximumFractionDigits: 2 })}`;
export const itemName = (c: { name_en: string; name_tl: string }, lang: Lang) => (lang === 'tl' ? c.name_tl : c.name_en);
export const altName = (c: { name_en: string; name_tl: string }, lang: Lang) => (lang === 'tl' ? c.name_en : c.name_tl);
export const unitName = (unit: string) => ({ piece: 'pc', liter: 'L' })[unit] ?? unit;

export const shortDate = (date: string, lang: Lang) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString(lang === 'tl' ? 'fil-PH' : 'en-PH',
    { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** A wider average is always named, so it is never mistaken for a local price. */
export function scopeLabel(scope: Scope, townCode: string, lang: Lang): string {
  if (scope !== 'region') return scopeNames[lang][scope];
  const region = regions[townByCode(townCode)?.region ?? ''] ?? '';
  const name = region === 'NCR' ? 'Metro Manila' : region;
  return `${name} ${scopeNames[lang].region}`;
}
