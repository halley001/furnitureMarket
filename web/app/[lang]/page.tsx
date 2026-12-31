import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Photo} from '../../components/Photo.tsx';
import {cheapest, pageOf, priceOf, sizeOf} from '../../lib/show.ts';
import {featured} from '../../lib/shop.ts';
import {isLang, texts} from '../../lib/text.ts';
import {PRODUCT_CATEGORIES} from '../../lib/types.ts';

export default async function Home({params}: PageProps<'/[lang]'>) {
  const {lang} = await params;
  if (!isLang(lang)) notFound();
  const tx = texts(lang), {t} = tx, find = `/${lang}/search`, cards = await featured();
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>{t('home.h1')}</h1>
          <p>{t('home.intro')}</p>
          <p>{t('site.based')}</p>
          <form action={find} role="search">
            <label>{t('find.what')}<input name="q" type="search" placeholder={t('find.what.hint')} /></label>
            <label>{t('find.where')}<input name="place" list="towns" autoComplete="off" placeholder={t('find.where.hint')} /></label>
            <button className="btn">{t('find.go')}</button>
          </form>
        </div>
        <Photo name="beds/bed-dark-mahogany-panelled-40" alt={t('home.photo')} sizes="(max-width:680px) 100vw, 48vw" first full />
      </section>
      <div className="tape" aria-hidden="true" />

      <section className="sec"><div className="wrap">
        <div className="head"><h2>{t('home.fit.h')}</h2><p>{t('home.fit.p')}</p></div>
        <ul className="cats" aria-label={t('home.categories')}>{PRODUCT_CATEGORIES.map(c => <li key={c}><Link href={`${find}?cat=${c}`}>{t(`cat.${c}`)}</Link></li>)}</ul>
        <ul className="cards">{cards.map(l => <li key={l.id}><Link href={pageOf(l, lang) + (cheapest(l).index ? `?v=${cheapest(l).index}` : '')}>
          <Photo name={l.photos[0]} alt="" sizes="(max-width:960px) 45vw, 280px" />
          <h3>{l.title[lang]}</h3><p>{t(`kind.${l.kind}`)}, {sizeOf(cheapest(l).version)}</p><p className="price">{priceOf(l, tx)}</p>
        </Link></li>)}</ul>
        <p className="acts"><Link className="btn" href={`${find}?type=product`}>{t('home.all')}</Link></p>
      </div></section>

      <section className="sec services"><div className="wrap split">
        <Photo name="kitchens/kitchen-cabinet-set-honey-wood-41" alt={t('home.job.photo')} sizes="(max-width:680px) 92vw, 45vw" full />
        <div>
          <h2>{t('home.job.h')}</h2>
          <p className="lead">{t('home.job.p')}</p>
          <ul className="jobs">{([['assembly', 'home.job.assembly'], ['door-fitting', 'home.job.doors'], ['repair', 'home.job.repair']] as const).map(([c, about]) =>
            <li key={c}><h3><Link href={`${find}?cat=${c}`}>{t(`cat.${c}`)}</Link></h3><p>{t(about)}</p></li>)}</ul>
          <Link className="btn" href={`${find}?type=service`}>{t('home.job.all')}</Link>
        </div>
      </div></section>

      <section className="sec" id="how"><div className="wrap">
        <h2>{t('home.how.h')}</h2>
        <p className="lead">{t('home.how.p')}</p>
        <ol className="steps">{([1, 2, 3, 4] as const).map(n => <li key={n}><h3>{t(`home.how.${n}`)}</h3><p>{t(`home.how.${n}p`)}</p></li>)}</ol>
        <p className="key">{t('home.how.key')}</p>
      </div></section>

      <section className="sec sell" id="sell"><div className="wrap">
        <div><h2>{t('home.sell.h')}</h2><p>{t('home.sell.p')}</p></div>
        <ul>{([1, 2, 3] as const).map(n => <li key={n}><strong>{t(`home.sell.${n}`)}</strong>{t(`home.sell.${n}p`)}</li>)}</ul>
      </div></section>

      <section className="sec"><div className="wrap faq">
        <h2>{t('home.faq')}</h2>
        <div>{([1, 2, 3, 4, 5, 6] as const).map(n => <details key={n} open={n === 1}><summary>{t(`home.faq.${n}`)}</summary><p>{t(`home.faq.${n}p`)}</p></details>)}</div>
      </div></section>
    </>
  );
}
