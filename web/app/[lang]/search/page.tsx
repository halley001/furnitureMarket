import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Filters} from '../../../components/Filters.tsx';
import {Photo} from '../../../components/Photo.tsx';
import {ratingText} from '../../../components/Reviews.tsx';
import {SearchForm} from '../../../components/SearchForm.tsx';
import {cleared, readSearch, writeSearch, type Hit, type Search} from '../../../lib/search.ts';
import {lower, pageOf, sizeOf} from '../../../lib/show.ts';
import {search} from '../../../lib/shop.ts';
import {isLang, texts, type Texts} from '../../../lib/text.ts';
import {areaText, feeTo, townOf} from '../../../lib/towns.ts';
import {CONDITIONS, KINDS, MATERIALS, PRODUCT_CATEGORIES, SERVICE_CATEGORIES} from '../../../lib/types.ts';

const titleOf = (s: Search, {t}: Texts) => s.q ? t('find.for', {words: s.q}) : s.cat ? t(`cat.${s.cat}`) : s.type ? t(s.type === 'product' ? 'nav.furniture' : 'nav.services') : t('find.everything');

export async function generateMetadata({params, searchParams}: PageProps<'/[lang]/search'>): Promise<Metadata> {
  const {lang} = await params;
  if (!isLang(lang)) return {};
  const tx = texts(lang);
  return {title: titleOf(readSearch(await searchParams), tx), description: tx.t('find.about')};
}

/** Every filter in use: its name, and the search without it. */
function inUse(s: Search, {t, money, number}: Texts) {
  const out: {name: string; without: Partial<Search>}[] = [], add = (name: string, change: Partial<Search>) => out.push({name, without: {...s, ...change}});
  if (s.cat) add(t(`cat.${s.cat}`), {cat: ''});
  if (s.min) add(t('find.chip.min', {price: money(s.min)}), {min: 0});
  if (s.max) add(t('find.chip.max', {price: money(s.max)}), {max: 0});
  if (s.near) add(t('find.near.chip'), {near: false});
  if (s.stars) add(t('find.chip.stars', {n: number(Number(s.stars))}), {stars: ''});
  for (const k of ['w', 'd', 'h'] as const) if (s[k]) add(t(`find.chip.${k}`, {n: s[k]}), {[k]: 0});
  for (const v of s.kind) add(t(`kind.${v}`), {kind: s.kind.filter(x => x !== v), ...(v === 'pre_owned' && {cond: []})});
  for (const v of s.cond) add(t(`cond.${v}`), {cond: s.cond.filter(x => x !== v)});
  for (const v of s.mat) add(t(`mat.${v}`), {mat: s.mat.filter(x => x !== v)});
  return out;
}

function Card({hit, town, tx}: {hit: Hit; town?: string; tx: Texts}) {
  const {t, money, lang} = tx, {listing: l, seller, far, version} = hit, home = seller.town;
  const reach = () => {
    if (l.type === 'service') return !town ? t('card.works', {area: areaText(l.areas, tx)}) : t(far ? 'card.works.not' : 'card.works', {area: town});
    if (!town) return t('card.home', {town: home});
    const fee = feeTo(seller, town);
    if (fee === null) return t(seller.pickup ? 'card.delivery.collect' : 'card.delivery.none', {town, home});
    return fee ? t('card.delivery', {town, price: money(fee)}) : t('card.delivery.free', {town});
  };
  const u = new URLSearchParams();
  if (hit.index) u.set('v', String(hit.index));
  if (town) u.set('place', town);
  return (
    <li><Link className="hit" href={`${pageOf(l, lang)}${u.size ? `?${u}` : ''}`}>
      <Photo name={l.photos[0]} alt="" sizes="(max-width:600px) 116px, 300px" />
      <div>
        <span className={l.type === 'service' ? 'tag act' : 'tag'}>{t(`card.${l.type}`)}</span>
        <h2>{l.title[lang]}</h2>
        <p>{l.type === 'service' ? t('card.takes', {time: lower(t(`time.${l.minutes}`))}) : <>{t(`kind.${l.kind}`)}{l.condition && `, ${lower(t(`cond.${l.condition}`))}`}<br />{version && sizeOf(version)}</>}</p>
        <p className="price">{hit.from ? t('card.price.from', {price: money(hit.price)}) : money(hit.price)}</p>
        <p className={far ? 'no' : undefined}>{reach()}</p>
        <p>{ratingText(hit.rating, tx)}</p>
      </div>
    </Link></li>
  );
}

export default async function SearchPage({params, searchParams}: PageProps<'/[lang]/search'>) {
  const {lang} = await params;
  if (!isLang(lang)) notFound();
  const s = readSearch(await searchParams), tx = texts(lang), {t} = tx, here = `/${lang}/search`;
  const hits = await search(s), town = townOf(s.place), used = inUse(s, tx), near = hits.filter(x => !x.far).length;
  const count = t(hits.length === 1 ? 'find.one' : 'find.many', {n: hits.length}) + (town && near < hits.length ? (lang === 'zh' ? '，' : ', ') + t('find.reach', {n: near, town}) : '');

  const box = (name: 'min' | 'max' | 'w' | 'd' | 'h', label: string) => <label>{label}<input className="field" name={name} type="number" inputMode="numeric" min={1} defaultValue={s[name] || ''} /></label>;
  const ticks = (name: 'kind' | 'cond' | 'mat', legend: string, options: [string, string][]) => (
    <fieldset className="choice"><legend>{legend}</legend>{options.map(([v, text]) => <label key={v}><input type="checkbox" name={name} value={v} defaultChecked={(s[name] as string[]).includes(v)} /><span>{text}</span></label>)}</fieldset>
  );
  const filters = <div className="filters">
    <label>{t('find.category')}<select className="field" name="cat" key={s.cat} defaultValue={s.cat}>
      <option value="">{t('find.type.all')}</option>
      {s.type !== 'service' && <optgroup label={t('nav.furniture')}>{PRODUCT_CATEGORIES.map(c => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}</optgroup>}
      {s.type !== 'product' && <optgroup label={t('find.type.service')}>{SERVICE_CATEGORIES.map(c => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}</optgroup>}
    </select></label>
    {town && <label className="tick"><input type="checkbox" name="near" value="1" defaultChecked={s.near} /><span>{t('find.near', {town})}</span></label>}
    <div><b>{t('find.price')}</b><div className="duo">{box('min', t('find.from'))}{box('max', t('find.upto'))}</div></div>
    {s.type === 'product' ? <>
      <div><b>{t('find.fit')}</b><div className="trio">{box('w', t('find.width'))}{box('d', t('find.depth'))}{box('h', t('find.height'))}</div></div>
      {ticks('kind', t('find.kind'), KINDS.map(k => [k, t(`kind.${k}`)]))}
      {s.kind.includes('pre_owned') && ticks('cond', t('find.cond'), CONDITIONS.map(k => [k, t(`cond.${k}`)]))}
      {ticks('mat', t('find.mat'), MATERIALS.map(k => [k, t(`mat.${k}`)]))}
    </> : !s.type && <Link className="link" href={here + writeSearch({...s, type: 'product'})}>{t('find.furniture')}</Link>}
    <label>{t('find.rating')}<select className="field" name="stars" key={s.stars} defaultValue={s.stars}>
      <option value="">{t('find.rating.any')}</option><option value="4">{t('find.rating.4')}</option><option value="4.5">{t('find.rating.45')}</option>
    </select></label>
    <button className="btn quiet">{t('find.apply')}</button>
  </div>;

  return (
    <>
      <div className="tape" aria-hidden="true" />
      <div className="wrap"><SearchForm action={here} search={writeSearch(s)}>
        <div className="find">
          <label>{t('find.what')}<input className="field" name="q" type="search" placeholder={t('find.what.hint')} defaultValue={s.q} /></label>
          <label>{t('find.where')}<input className="field" name="place" list="towns" autoComplete="off" placeholder={t('find.where.hint')} defaultValue={town ?? s.place} /></label>
          <button className="btn">{t('find.go')}</button>
        </div>
        <p className="status" role="status">{s.place && !town && t('find.unknown', {town: s.place})}</p>
        <div className="top">
          <h1 className="small">{titleOf(s, tx)}</h1>
          <fieldset className="choice"><legend className="sr">{t('find.show')}</legend>
            {([['', 'find.type.all'], ['product', 'nav.furniture'], ['service', 'find.type.service']] as const).map(([v, key]) =>
              <label key={v}><input type="radio" name="type" value={v} defaultChecked={s.type === v} /><span>{t(key)}</span></label>)}
          </fieldset>
        </div>
        <Filters label={t('find.filters')} button={used.length ? t('find.filters.n', {n: used.length}) : t('find.filters')} filters={filters}
          tools={<>
            <p className="n" role="status">{count}</p>
            <label><span>{t('find.sort')}</span><select className="field" name="sort" key={s.sort} defaultValue={s.sort}>
              <option value="">{t('find.sort.best')}</option><option value="low">{t('find.sort.low')}</option><option value="high">{t('find.sort.high')}</option><option value="rated">{t('find.sort.rated')}</option>
            </select></label>
          </>}
          chips={used.length > 0 && <div className="chips">
            {used.map(f => <Link key={f.name} className="chip" href={here + writeSearch(f.without)} scroll={false} aria-label={t('find.remove', {name: f.name})}>{f.name}</Link>)}
            {used.length > 1 && <Link className="link" href={here + writeSearch(cleared(s))} scroll={false}>{t('find.clear')}</Link>}
          </div>}
          hits={hits.length ? <ul className="list">{hits.map(h => <Card key={h.listing.id} hit={h} town={town} tx={tx} />)}</ul>
            : <div className="none"><h2>{t('find.none')}</h2><p className="lead">{t('find.none.p')}</p><p className="acts"><Link className="btn quiet" href={here}>{t('find.see')}</Link></p></div>} />
      </SearchForm></div>
    </>
  );
}
