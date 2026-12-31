import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {More} from '../../../../components/More.tsx';
import {Photo} from '../../../../components/Photo.tsx';
import {Reviews, ratingText} from '../../../../components/Reviews.tsx';
import {TownCheck} from '../../../../components/TownCheck.tsx';
import {lower, pageOf} from '../../../../lib/show.ts';
import {getReviews, getService, moreFrom} from '../../../../lib/shop.ts';
import {isLang, texts} from '../../../../lib/text.ts';
import {areaText, hoursLines, townOf} from '../../../../lib/towns.ts';

type Props = PageProps<'/[lang]/services/[id]'>;

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {lang, id} = await params, found = await getService(id);
  return isLang(lang) && found ? {title: found.listing.title[lang], description: found.listing.text[lang]} : {};
}

export default async function ServicePage({params, searchParams}: Props) {
  const {lang, id} = await params, asked = await searchParams, found = await getService(id);
  if (!isLang(lang) || !found) notFound();
  const {listing: l, seller, rating} = found, tx = texts(lang), {t, money} = tx, find = `/${lang}/search`, area = areaText(l.areas, tx);
  const place = String(asked.place ?? '').trim().slice(0, 100), town = townOf(place), price = money(l.price);
  return (
    <>
      <section className="intro"><div className="wrap">
        <div>
          <ol className="crumbs" aria-label={t('nav.here')}><li><Link href={`${find}?type=service`}>{t('nav.services')}</Link></li><li><Link href={`${find}?cat=${l.category}`}>{t(`cat.${l.category}`)}</Link></li></ol>
          <h1 className="small">{l.title[lang]}</h1>
          <p className="about">{l.text[lang]}</p>
          <p className="price">{l.minutes >= 480 ? t('job.price.day', {price}) : t('job.price', {price, time: lower(t(`time.${l.minutes}`))})}</p>
          <p>{t('job.by', {seller: seller.name})} <a href="#reviews">{ratingText(rating, tx)}</a></p>
        </div>
        <div className="photos">{l.photos.map((p, n) => <Photo key={p} name={p} alt={n ? t('item.photo', {n: n + 1, all: l.photos.length}) : l.title[lang]} sizes="(max-width:820px) 92vw, 420px" first={!n} full />)}</div>
      </div></section>
      <div className="tape" aria-hidden="true" />
      <section className="sec"><div className="wrap more">
        <div><h2>{t('job.where')}</h2>
          <TownCheck action={pageOf(l, lang)} town={town ?? place} label={t('town.label')} hint={t('find.where.hint')} button={t('town.check')}>
            {!place ? t('card.works', {area}) : !town ? t('find.unknown', {town: place}) : l.areas.includes(town) ? t('town.work', {town}) : t('town.work.no', {town, area})}
          </TownCheck>
        </div>
        <div><h2>{t('job.hours')}</h2><ul>{hoursLines(seller.hours, tx).map(x => <li key={x}>{x}</li>)}</ul>
          <p style={{marginTop: 18}}><button className="btn wide" type="button" disabled aria-describedby="later">{t('item.order')}</button></p><p className="hint" id="later" style={{marginTop: 8}}>{t('item.order.later')}</p>
          <p style={{marginTop: 12}}>{t('job.held')}</p>
        </div>
      </div></section>
      <section className="sec reviews"><div className="wrap know">
        <div><h2>{t('job.in')}</h2><ul>{l.included.map(x => <li key={x.en}>{x[lang]}</li>)}</ul></div>
        {l.excluded.length > 0 && <div><h2>{t('job.out')}</h2><ul>{l.excluded.map(x => <li key={x.en}>{x[lang]}</li>)}</ul></div>}
        <div><h2>{t('job.plans')}</h2><ul>{([1, 2, 3] as const).map(n => <li key={n}>{t(`job.plans.${n}`)}</li>)}</ul></div>
        <More list={await moreFrom(l)} tx={tx} />
      </div></section>
      <Reviews rating={rating} list={await getReviews(l.id)} tx={tx} />
    </>
  );
}
