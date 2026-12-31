import Link from 'next/link';
import {pageOf, priceOf} from '../lib/show.ts';
import type {Texts} from '../lib/text.ts';
import type {Listing} from '../lib/types.ts';
import {Photo} from './Photo.tsx';

export function More({list, tx}: {list: Listing[]; tx: Texts}) {
  return list.length > 0 && (
    <div className="group"><h2>{tx.t('item.more')}</h2><ul>{list.map(l => (
      <li key={l.id}><Link className="job" href={pageOf(l, tx.lang)}><Photo name={l.photos[0]} alt="" sizes="72px" /><div><strong>{l.title[tx.lang]}</strong><p>{priceOf(l, tx)}</p></div></Link></li>
    ))}</ul></div>
  );
}
