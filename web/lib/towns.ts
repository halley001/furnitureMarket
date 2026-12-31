import type {Seller, Service} from './types.ts';
import type {Texts} from './text.ts';

// Main towns. The API will also know quarters and villages.
export const COAST = ['Mutengene', 'Tiko', 'Buea', 'Limbe'];
export const SOUTH_WEST = [...COAST, 'Muyuka', 'Kumba', 'Mamfe'];
export const TOWNS = [...SOUTH_WEST, 'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam'];

/** Lower case, without accents. */
export const plain = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/** The town as we write it, or nothing when we do not know it. */
export const townOf = (typed: string) => TOWNS.find(t => plain(t) === plain(typed));

const zone = (home: string, town: string) => town === home || (COAST.includes(town) && COAST.includes(home)) ? 0 : SOUTH_WEST.includes(town) ? 1 : 2;
/** What delivery to this town costs, or null when the seller does not go there. 0 is free. */
export const feeTo = (s: Seller, town: string) => s.towns.includes(town) ? s.fees[zone(s.town, town)] ?? null : null;
export const delivers = (s: Seller) => s.towns.some(t => s.fees[zone(s.town, t)] != null);

export const areaText = (areas: Service['areas'], {t, list}: Texts) =>
  TOWNS.every(x => areas.includes(x)) ? t('area.country') : areas.length === SOUTH_WEST.length && SOUTH_WEST.every(x => areas.includes(x)) ? t('area.region') : list(areas);

/** One line for each run of days with the same hours. */
export function hoursLines(hours: Seller['hours'], {t, weekday}: Texts) {
  const runs: {from: number; to: number; h: string[]}[] = [];
  hours.forEach((h, n) => {
    const last = runs.at(-1);
    if (!h) return;
    if (last && last.to === n - 1 && String(last.h) === String(h)) last.to = n; else runs.push({from: n, to: n, h});
  });
  return runs.map(r => {
    const line = t(r.from === r.to ? 'hours.one' : r.to - r.from === 1 ? 'hours.two' : 'hours.run', {day: weekday(r.from), last: weekday(r.to), from: r.h[0], to: r.h[1]});
    return line[0].toUpperCase() + line.slice(1);
  });
}
