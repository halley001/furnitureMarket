import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {test} from 'node:test';
import {fit} from '../lib/fit.ts';
import {en, type Key} from '../lib/messages/en.ts';
import {fr} from '../lib/messages/fr.ts';
import {zh} from '../lib/messages/zh.ts';
import {listings, ratings, reviews, sellers} from '../lib/sample.ts';
import {readSearch, writeSearch, type Params} from '../lib/search.ts';
import {getProduct, getService, search} from '../lib/shop.ts';
import {cheapest, priceOf} from '../lib/show.ts';
import {texts} from '../lib/text.ts';
import {areaText, feeTo, hoursLines, SOUTH_WEST, townOf} from '../lib/towns.ts';

const ids = async (p: Params) => (await search(readSearch(p))).map(h => h.listing.id);
const seller = (id: string) => sellers.find(s => s.id === id)!;

test('every text exists in French and Chinese, with the same values', () => {
  const values = (s: string) => [...s.matchAll(/\{\w+\}/g)].map(m => m[0]).sort().join();
  for (const [name, list] of Object.entries({fr, zh})) {
    assert.deepEqual(Object.keys(list).sort(), Object.keys(en).sort());
    for (const k of Object.keys(en) as Key[]) { assert.ok(list[k].trim(), `${name} ${k}`); assert.equal(values(list[k]), values(en[k]), `${name} ${k}`); }
  }
});
test('the samples fit together', () => {
  for (const l of listings) { assert.ok(seller(l.seller), l.id); for (const p of l.photos) assert.ok(existsSync(join(import.meta.dirname, `../../img/products/${p}.jpg`)), p); }
  for (const r of reviews) assert.ok(ratings[r.listing][r.stars - 1] > 0);
});
test('a paused or unknown listing cannot be opened or found', async () => {
  assert.equal(await getProduct('L-1'), null);
  assert.equal(await getProduct('L-999'), null);
  assert.equal(await getProduct('L-2'), null, 'a service is not a product');
  assert.ok(await getService('L-2'));
  assert.ok(!(await ids({})).includes('L-1'));
});
test('delivery is priced by zone', () => {
  const w = seller('sample-workshop'), j = seller('sample-joinery');
  assert.deepEqual([feeTo(w, 'Buea'), feeTo(w, 'Mamfe'), feeTo(w, 'Douala')], [5000, 15000, 40000]);
  assert.equal(feeTo(j, 'Douala'), null);
  assert.equal(feeTo(seller('sample-repairs'), 'Kumba'), null);
});
test('towns are known with or without accents and capitals', () => {
  assert.equal(townOf(' yaounde '), 'Yaoundé');
  assert.equal(townOf('Paris'), undefined);
});
test('words are found in every language, and in any order', async () => {
  assert.deepEqual(await ids({q: 'wardrobe'}), ['L-3']);
  assert.deepEqual(await ids({q: 'mirror wardrobes'}), ['L-3']);
  assert.ok((await ids({q: 'armoire'})).includes('L-3'));
  assert.ok((await ids({q: '衣柜'})).includes('L-3'));
  for (const q of ["l'armoire", 'l’armoire', 'armoires', 'armoire au miroir']) assert.ok((await ids({q})).includes('L-3'), q);
  assert.deepEqual(await ids({q: 'glasses'}), await ids({q: 'glass'}));
  assert.deepEqual(await ids({q: 'zzzz'}), []);
});
test('filters narrow the list, and the price shown matches them', async () => {
  const [hit] = await search(readSearch({cat: 'coffee-tables', w: '110'}));
  assert.deepEqual([hit.price, hit.index, hit.from], [70000, 1, false]);
  const all = await search(readSearch({cat: 'coffee-tables'}));
  assert.deepEqual([all[0].price, all[0].from], [70000, true]);
  assert.deepEqual(await ids({type: 'product', kind: 'pre_owned', cond: 'fair'}), []);
  assert.ok((await search(readSearch({stars: '4.5'}))).every(h => h.rating!.avg >= 4.5));
  const prices = (await search(readSearch({sort: 'low'}))).map(h => h.price);
  assert.deepEqual(prices, prices.toSorted((a, b) => a - b));
});
test('listings that cannot reach the buyer come last, or are left out', async () => {
  const far = (await search(readSearch({place: 'Douala'}))).map(h => h.far);
  assert.ok(far.includes(true)); assert.deepEqual(far, far.toSorted());
  assert.ok((await search(readSearch({place: 'Douala', near: '1'}))).every(h => !h.far));
});
test('a strange page address is cleaned up', () => {
  const s = readSearch({type: 'x', cat: 'beds', sort: 'drop', min: '500', max: '100', w: '-3', near: '1', kind: ['made_to_order', 'bad']});
  assert.deepEqual([s.type, s.sort, s.min, s.max, s.w, s.near, s.kind], ['product', '', 100, 500, 0, false, ['made_to_order']]);
  assert.equal(readSearch({type: 'service', cat: 'beds'}).cat, '');
  assert.deepEqual(readSearch(Object.fromEntries(new URLSearchParams(writeSearch(s)))), s);
  assert.equal(writeSearch(readSearch({})), '');
});
test('the room check turns the piece when that helps', () => {
  assert.equal(fit({w: 220, d: 100, h: 76}, {w: 300, d: 240, h: 250}).turned, false);
  const f = fit({w: 220, d: 100, h: 76}, {w: 150, d: 240, h: 250});
  assert.deepEqual([f.turned, f.fits, f.left], [true, true, {w: 50, d: 20, h: 174}]);
  assert.equal(fit({w: 220, d: 100, h: 76}, {w: 220, d: 100, h: 76}).fits, true);
  assert.equal(fit({w: 220, d: 100, h: 76}, {w: 220, d: 100, h: 75}).fits, false);
});
test('prices, hours and areas are written for each language', () => {
  assert.equal(texts('en').money(85000), '85,000\u00a0FCFA');
  assert.equal(texts('fr').money(85000), '85\u202f000\u00a0FCFA');
  assert.deepEqual(hoursLines(seller('sample-beds').hours, texts('en')), ['Monday to Saturday, 08:00 to 17:00']);
  assert.equal(areaText(SOUTH_WEST, texts('en')), 'the South West Region');
  assert.equal(areaText(['Kumba', 'Buea'], texts('fr')), 'Kumba et Buea');
});
test('the price shown leaves out versions that are sold out', () => {
  const l = listings.find(x => x.id === 'L-5')!, tx = texts('en');
  assert.ok(l.type === 'product');
  assert.equal(priceOf(l, tx), 'From 70,000\u00a0FCFA');
  const [big, small] = l.versions, sold = {...l, versions: [big, {...small, stock: 0}]};
  assert.equal(priceOf(sold, tx), '85,000\u00a0FCFA');
  assert.deepEqual([cheapest(l).index, cheapest(sold).index], [1, 0]);
});
