import {texts} from './text.ts';
import {CONDITIONS, KINDS, LANGS, MATERIALS, PRODUCT_CATEGORIES, SERVICE_CATEGORIES, type Category, type Condition, type Kind, type Lang, type Listing, type Material, type Version} from './types.ts';
import {feeTo, plain, townOf} from './towns.ts';
import type {Found} from './shop.ts';
import type {Key} from './messages/en.ts';

export type Search = {
  q: string; place: string; type: '' | 'product' | 'service'; cat: Category | ''; sort: '' | 'low' | 'high' | 'rated';
  near: boolean; stars: '' | '4' | '4.5'; min: number; max: number; w: number; d: number; h: number;
  kind: Kind[]; cond: Condition[]; mat: Material[];
};
export type Params = Record<string, string | string[] | undefined>;
const typeOf = (cat: string) => (PRODUCT_CATEGORIES as readonly string[]).includes(cat) ? 'product' : (SERVICE_CATEGORIES as readonly string[]).includes(cat) ? 'service' : '';

/** Reads the search from the page address. Anything unknown is ignored. */
export function readSearch(p: Params): Search {
  const all = (k: string) => [p[k] ?? []].flat(), one = (k: string) => (all(k)[0] ?? '').trim().slice(0, 100);
  const pick = <T extends string>(k: string, list: readonly T[]) => list.find(x => x === one(k)) ?? '';
  const many = <T extends string>(k: string, list: readonly T[]) => list.filter(x => all(k).includes(x));
  const size = (k: string) => { const n = Math.floor(Number(one(k))); return n > 0 && n < 1e9 ? n : 0; };
  const s: Search = {
    q: one('q'), place: one('place'), type: pick('type', ['product', 'service']), cat: pick('cat', [...PRODUCT_CATEGORIES, ...SERVICE_CATEGORIES]), sort: pick('sort', ['low', 'high', 'rated']),
    near: one('near') === '1', stars: pick('stars', ['4', '4.5']), min: size('min'), max: size('max'), w: size('w'), d: size('d'), h: size('h'),
    kind: many('kind', KINDS), cond: many('cond', CONDITIONS), mat: many('mat', MATERIALS)
  };
  if (s.cat && s.type && s.type !== typeOf(s.cat)) s.cat = '';
  if (s.cat) s.type = typeOf(s.cat);
  if (s.type !== 'product') Object.assign(s, {w: 0, d: 0, h: 0, kind: [], cond: [], mat: []});   // these only make sense for furniture
  if (!s.kind.includes('pre_owned')) s.cond = [];
  if (!townOf(s.place)) s.near = false;
  if (s.min && s.max && s.min > s.max) [s.min, s.max] = [s.max, s.min];
  return s;
}
/** Writes the search as a page address, without empty parts. */
export function writeSearch(s: Partial<Search>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(s)) {
    if (Array.isArray(v)) v.forEach(x => u.append(k, x));
    else if (v && !(k === 'type' && s.cat)) u.set(k, v === true ? '1' : String(v));
  }
  return u.size ? `?${u}` : '';
}
export const cleared = (s: Search): Partial<Search> => ({q: s.q, place: s.place, type: s.type, sort: s.sort});

const SKIP = new Set(['l', 'd', 'au', 'aux', 'dans', 'chez', 'le', 'la', 'les', 'un', 'une', 'de', 'du', 'des', 'et', 'ou', 'pour', 'avec', 'en', 'sur', 'mon', 'ma', 'a', 'an', 'the', 'and', 'or', 'of', 'for', 'with', 'in', 'to', 'my', '的', '和', '或', '我', '要']);
const HAN = /\p{Script=Han}/u;
const words = (s: string) => plain(s).match(/[\p{L}\p{N}]+/gu) ?? [];
/** The words worth looking for, without plural endings. Chinese has no spaces, so it is split by dictionary. */
const wanted = (q: string) => words(HAN.test(q) ? [...new Intl.Segmenter('zh', {granularity: 'word'}).segment(q)].map(x => x.segment).join(' ') : q)
  .filter(w => !SKIP.has(w)).map(w => w.replace(/(?<=.{3})(es|s|x)$/, ''));

/** 0 when a word is not found. A word in the title counts most. */
function score(l: Listing, want: string[]) {
  if (!want.length) return 1;
  const names = (...keys: Key[]) => LANGS.map((x: Lang) => keys.map(k => texts(x).t(k)).join(' ')).join(' '), every = (w: Record<Lang, string>) => Object.values(w).join(' ');
  const more = l.type === 'product' ? names(`kind.${l.kind}`, ...l.materials.map(m => `mat.${m}` as const)) : l.included.map(every).join(' ');
  const parts: [string[], number][] = [[words(every(l.title)), 5], [words(names(`cat.${l.category}`)), 3], [words(`${every(l.text)} ${more}`), 1]];
  let sum = 0;
  for (const w of want) {
    const part = parts.find(([list]) => list.some(x => HAN.test(w) ? x.includes(w) : x.startsWith(w)));
    if (!part) return 0;
    sum += part[1];
  }
  return sum;
}
export const canBuy = (kind: Kind, v: Version) => kind === 'made_to_order' || (v.stock ?? 0) > 0;

export type Hit = Found & {far: boolean; price: number; from: boolean; version?: Version; index?: number};

/** The listings that match, each with its cheapest version that matches, so the price and size shown are ones the buyer can have. */
export function find(list: Found[], s: Search): Hit[] {
  const town = townOf(s.place), want = wanted(s.q), out: (Hit & {rank: number})[] = [];
  for (const f of list) {
    const l = f.listing;
    if ((s.type && l.type !== s.type) || (s.cat && l.category !== s.cat)) continue;
    const rank = score(l, want);
    if (!rank || (s.stars && !(f.rating && f.rating.avg >= Number(s.stars)))) continue;
    const far = !!town && (l.type === 'service' ? !l.areas.includes(town) : feeTo(f.seller, town) === null);
    if (s.near && far) continue;
    const priced = (n: number) => (!s.min || n >= s.min) && (!s.max || n <= s.max);
    if (l.type === 'service') { if (priced(l.price)) out.push({...f, far, rank, price: l.price, from: false}); continue; }
    if (s.kind.length && !s.kind.includes(l.kind)) continue;
    if (s.cond.length && l.kind === 'pre_owned' && !(l.condition && s.cond.includes(l.condition))) continue;
    if (s.mat.length && !s.mat.some(m => l.materials.includes(m))) continue;
    const vs = l.versions.filter(v => canBuy(l.kind, v) && priced(v.price) && (['w', 'd', 'h'] as const).every(k => !s[k] || v[k] <= s[k])).sort((a, b) => a.price - b.price);
    if (vs.length) out.push({...f, far, rank, price: vs[0].price, from: vs.at(-1)!.price > vs[0].price, version: vs[0], index: l.versions.indexOf(vs[0])});
  }
  const by = {'': () => 0, low: (a: Hit, b: Hit) => a.price - b.price, high: (a: Hit, b: Hit) => b.price - a.price, rated: (a: Hit, b: Hit) => (b.rating?.avg ?? 0) - (a.rating?.avg ?? 0)}[s.sort];
  return out.sort((a, b) => Number(a.far) - Number(b.far) || by(a, b) || b.rank - a.rank);
}
