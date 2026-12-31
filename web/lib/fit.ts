import type {Version} from './types.ts';
type Size = Pick<Version, 'w' | 'd' | 'h'>;

/** Does the piece fit the free space? It is turned a quarter if it only fits that way. Negative numbers are missing space. */
export function fit(item: Size, room: Size) {
  const turned = (item.w > room.w || item.d > room.d) && item.d <= room.w && item.w <= room.d;
  const w = turned ? item.d : item.w, d = turned ? item.w : item.d;
  const left = {w: room.w - w, d: room.d - d, h: room.h - item.h};
  return {turned, w, d, left, fits: left.w >= 0 && left.d >= 0 && left.h >= 0};
}
