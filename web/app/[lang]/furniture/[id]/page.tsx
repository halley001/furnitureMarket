import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {FitRoom, type FitTexts} from '../../../../components/FitRoom.tsx';
import {More} from '../../../../components/More.tsx';
import {Photo} from '../../../../components/Photo.tsx';
import {Reviews, ratingText} from '../../../../components/Reviews.tsx';
import {TownCheck} from '../../../../components/TownCheck.tsx';
import {canBuy} from '../../../../lib/search.ts';
import {lower, pageOf, sizeOf} from '../../../../lib/show.ts';
import {getProduct, getReviews, moreFrom} from '../../../../lib/shop.ts';
import {isLang, texts} from '../../../../lib/text.ts';
import {delivers, feeTo, hoursLines, townOf} from '../../../../lib/towns.ts';

type Props = PageProps<'/[lang]/furniture/[id]'>;

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {lang, id} = await params, found = await getProduct(id);
  return isLang(lang) && found ? {title: found.listing.title[lang], description: found.listing.text[lang]} : {};
}

export default async function ProductPage({params, searchParams}: Props) {
  const {lang, id} = await params, asked = await searchParams, found = await getProduct(id);
  if (!isLang(lang) || !found) notFound();
  const {listing: l, seller, rating} = found, tx = texts(lang), {t, money} = tx, home = seller.town, find = `/${lang}/search`, here = pageOf(l, lang);
  const made = l.kind === 'made_to_order', used = l.condition ? lower(t(`cond.${l.condition}`)) : '', can = (v: (typeof l.versions)[number]) => canBuy(l.kind, v);
  const first = Math.max(0, l.versions.findIndex(can)), wish = Number(asked.v ?? first), index = l.versions[wish] && can(l.versions[wish]) ? wish : first, v = l.versions[index];
  const place = String(asked.place ?? '').trim().slice(0, 100), town = townOf(place), send = delivers(seller), collect = seller.pickup;

  const reach = () => {
    if (!place) return t(send ? collect ? 'town.send.collect' : 'town.send' : 'town.collect', {home});
    if (!town) return t('find.unknown', {town: place});
    const fee = feeTo(seller, town);
    if (fee === null) return t(collect ? 'town.no.collect' : 'town.no', {town, home});
    return fee ? t('town.costs', {town, price: money(fee)}) : t('town.free', {town});
  };
  const have = !can(v) ? t('item.sold.out') : made ? t('item.have.made', {n: v.lead ?? 0}) : used ? t('item.have.used', {condition: used}) : t('item.have.stock', {n: v.stock ?? 0});
  const facts = [
    [t('item.f.plan'), `${v.w} × ${v.d} cm`], [t('item.f.height'), `${v.h} cm`], [t('item.f.weight'), `${v.kg} kg`],
    [t('item.f.material'), l.materials.map(m => t(`mat.${m}`)).join(lang === 'zh' ? '、' : ', ')], [t('item.f.assembly'), t(l.apart ? 'item.apart' : 'item.whole')],
    [t('item.f.condition'), used ? t('item.used', {condition: used}) : t(made ? 'item.new.made' : 'item.new.stock')]
  ];
  const fit: FitTexts = {h: t('fit.h'), p: t('fit.p'), w: t('fit.w'), d: t('fit.d'), height: t('fit.height'), plan: t('fit.plan'), range: t('fit.range'), yes: t('fit.yes'), turn: t('fit.turn'), no: t('fit.no'), wide: t('fit.wide'), deep: t('fit.deep'), high: t('fit.high')};

  return (
    <>
      <div className="wrap"><ol className="crumbs" aria-label={t('nav.here')}><li><Link href={`${find}?type=product`}>{t('nav.furniture')}</Link></li><li><Link href={`${find}?cat=${l.category}`}>{t(`cat.${l.category}`)}</Link></li></ol></div>
      <div className="wrap product">
        <div className="photos">{l.photos.map((p, n) => <Photo key={p} name={p} alt={n ? t('item.photo', {n: n + 1, all: l.photos.length}) : l.title[lang]} sizes="(max-width:820px) 92vw, 640px" first={!n} full />)}</div>
        <div className="buy">
          <div><h1 className="small">{l.title[lang]}</h1><p className="by">{t(l.kind === 'pre_owned' ? 'item.sold.by' : 'item.made.by', {seller: seller.name})}</p><p className="by"><a className="go" href="#reviews">{ratingText(rating, tx)}</a></p></div>
          <div><p className="price">{money(v.price)}</p><p className="size">{t('item.size', {w: v.w, d: v.d, h: v.h})}</p></div>
          {l.versions.length > 1 && <div className="choice" role="group" aria-label={t('item.choose')}>{l.versions.map((x, n) => can(x)
            ? <Link key={sizeOf(x)} href={`${here}?v=${n}${place ? `&place=${encodeURIComponent(place)}` : ''}`} replace scroll={false} aria-current={n === index ? 'true' : undefined}><span>{x.w} × {x.d} cm<small>{money(x.price)}</small></span></Link>
            : <span key={sizeOf(x)}>{x.w} × {x.d} cm<small>{t('item.sold.out')}</small></span>)}</div>}
          <p className="about">{l.text[lang]}</p>
          <TownCheck action={here} keep={index ? {v: String(index)} : undefined} town={town ?? place} label={t('town.label')} hint={t('town.hint')} button={t('town.check')}>{reach()}</TownCheck>
          <div><p style={{fontWeight: 600, marginBottom: 12}}>{have}</p><button className="btn wide" type="button" disabled aria-describedby="later">{t('item.order')}</button><p className="hint" id="later" style={{marginTop: 8}}>{t('item.order.later')}</p></div>
          <p>{t('item.held')}</p>
        </div>
      </div>
      <div className="tape" aria-hidden="true" />
      <FitRoom item={{w: v.w, d: v.d, h: v.h}} texts={fit} comma={lang === 'zh' ? '，' : ', '} />
      <section className="sec"><div className="wrap more">
        <div><h2>{t('item.details')}</h2><dl className="facts">{facts.map(([k, x]) => <div key={k} style={{display: 'contents'}}><dt>{k}</dt><dd>{x}</dd></div>)}</dl></div>
        <div><h2>{t('item.rules')}</h2>
          <p>{t(send ? made ? 'item.day.made' : 'item.day.stock' : made ? 'item.day.made.collect' : 'item.day.collect')} {t(l.apart ? 'item.parts' : 'item.measure')}</p>
          {l.apart && <p><Link className="go" href={`${find}?cat=assembly`}>{t('item.assemble')}</Link></p>}
          <p>{t(made ? 'item.cancel.made' : 'item.cancel.stock')}</p>
        </div>
        <div><h2>{t('item.seller')}</h2><p>{t('item.seller.town', {seller: seller.name, town: home})}</p>
          {collect && <><p>{t('item.collect.hours')}</p><ul>{hoursLines(seller.hours, tx).map(x => <li key={x}>{x}</li>)}</ul></>}
          <More list={await moreFrom(l)} tx={tx} />
        </div>
      </div></section>
      <Reviews rating={rating} list={await getReviews(l.id)} tx={tx} />
    </>
  );
}
