import {canBuy} from './search.ts';
import type {Texts} from './text.ts';
import type {Lang, Listing, Product, Version} from './types.ts';

export const pageOf = (l: Listing, lang: Lang) => `/${lang}/${l.type === 'service' ? 'services' : 'furniture'}/${l.id}`;
export const sizeOf = (v: Version) => `${v.w} × ${v.d} × ${v.h} cm`;
/** The cheapest version that is not sold out, or the cheapest of all when everything is. */
export function cheapest(l: Product) {
  const left = l.versions.filter(v => canBuy(l.kind, v)), list = left.length ? left : l.versions;
  const version = list.reduce((a, b) => b.price < a.price ? b : a);
  return {version, index: l.versions.indexOf(version), from: list.some(v => v.price > version.price)};
}
/** The price, or the lowest one when the versions differ. */
export function priceOf(l: Listing, {t, money}: Texts) {
  if (l.type === 'service') return money(l.price);
  const {version, from} = cheapest(l), price = money(version.price);
  return from ? t('card.price.from', {price}) : price;
}
/** For the middle of a sentence. */
export const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
