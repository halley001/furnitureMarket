'use client';
import {useState} from 'react';
import {fill} from '../lib/fill.ts';
import {fit} from '../lib/fit.ts';

type Size = {w: number; d: number; h: number};
export type FitTexts = Record<'h' | 'p' | 'w' | 'd' | 'height' | 'plan' | 'range' | 'yes' | 'turn' | 'no' | 'wide' | 'deep' | 'high', string>;

/** Draws the piece in the buyer's room, to scale, and says whether it fits. */
export function FitRoom({item, texts: x, comma}: {item: Size; texts: FitTexts; comma: string}) {
  const [typed, setTyped] = useState({w: '300', d: '240', h: '250'});
  const room = {w: Math.floor(Number(typed.w)), d: Math.floor(Number(typed.d)), h: Math.floor(Number(typed.h))}, ok = Object.values(room).every(n => n >= 20 && n <= 1500);
  const f = fit(item, room), scale = Math.min(440 / Math.max(room.w, f.w), 310 / Math.max(room.d, f.d)), cx = 305, cy = 172;
  const over = ([[f.left.w, x.wide], [f.left.d, x.deep], [f.left.h, x.high]] as const).filter(([n]) => n < 0).map(([n, text]) => fill(text, {n: -n}));
  const box = (w: number, d: number) => ({x: cx - w * scale / 2, y: cy - d * scale / 2, width: w * scale, height: d * scale});
  const field = (k: keyof Size, label: string) => <label>{label}<input className="field" type="number" inputMode="numeric" min={20} max={1500} value={typed[k]} onChange={e => setTyped({...typed, [k]: e.target.value})} /></label>;
  return (
    <section className="sec fit"><div className="wrap">
      <div>
        <h2>{x.h}</h2><p>{x.p}</p>
        <div className="nums">{field('w', x.w)}{field('d', x.d)}{field('h', x.height)}</div>
        <p className="status" role="status">{!ok ? x.range : over.length ? fill(x.no, {why: over.join(comma)}) : fill(f.turned ? x.turn : x.yes, f.left)}</p>
      </div>
      <svg viewBox="0 0 560 400" role="img" aria-label={x.plan}>{ok && <>
        <rect {...box(room.w, room.d)} fill="#142c7d" stroke="#fff" strokeWidth="3" />
        <rect {...box(f.w, f.d)} fill="#ffd02e" />
        {f.w * scale > 110 && f.d * scale > 24 && <text x={cx} y={cy + 5} style={{fill: '#17191f'}}>{`${f.w} × ${f.d} cm`}</text>}
        <text x={cx} y={cy + Math.max(room.d, f.d) * scale / 2 + 28}>{`${room.w} cm`}</text>
        <text transform={`translate(${cx - Math.max(room.w, f.w) * scale / 2 - 16} ${cy}) rotate(-90)`}>{`${room.d} cm`}</text>
      </>}</svg>
    </div></section>
  );
}
