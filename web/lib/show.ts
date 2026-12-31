import type {Texts} from './text.ts';
import type {Lang, Listing, Version} from './types.ts';

export const pageOf = (l: Listing, lang: Lang) => `/${lang}/${l.type === 'service' ? 'services' : 'furniture'}/${l.id}`;
export const sizeOf = (v: Version) => `${v.w} × ${v.d} × ${v.h} cm`;
/** The price, or the lowest one when the versions differ. */
export function priceOf(l: Listing, {t, money}: Texts) {
  if (l.type === 'service') return money(l.price);
  const all = l.versions.map(v => v.price), low = Math.min(...all);
  return all.some(p => p > low) ? t('card.price.from', {price: money(low)}) : money(low);
}
/** For the middle of a sentence. */
export const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
