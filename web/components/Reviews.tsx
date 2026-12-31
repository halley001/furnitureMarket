import type {Texts} from '../lib/text.ts';
import type {Rating, Review} from '../lib/types.ts';

const STARS = [5, 4, 3, 2, 1] as const;
export const ratingText = (r: Rating | null, {t, number}: Texts) => !r ? t('rev.none') : t(r.n === 1 ? 'rev.one' : 'rev.many', {avg: number(r.avg), n: r.n});

export function Reviews({rating, list, tx}: {rating: Rating | null; list: Review[]; tx: Texts}) {
  const {t, date, number, lang} = tx;
  return (
    <section className="sec reviews" id="reviews"><div className="wrap">
      <h2>{t('rev.h')}</h2><p className="hint">{t('rev.who')}</p>
      {!rating ? <p className="lead">{t('rev.none')}</p> : <div className="two-up">
        <div className="rating">
          <p><b className="avg">{number(rating.avg)}</b> {t('rev.of5')}</p>
          <p className="hint">{t(rating.n === 1 ? 'rev.count.one' : 'rev.count', {n: rating.n})}</p>
          <dl>{STARS.map(k => <div key={k} style={{display: 'contents'}}>
            <dt><span aria-hidden="true">{k} ★</span><span className="sr">{t(`rev.${k}`)}</span></dt>
            <dd><span className="fill" style={{width: `${rating.counts[k - 1] / rating.n * 100}%`}} /></dd>
            <dd>{rating.counts[k - 1]}</dd>
          </div>)}</dl>
        </div>
        <div>{list.map(r => <article className="review" key={r.who + r.on}>
          <p><span className="stars" role="img" aria-label={t('rev.stars', {n: r.stars})}>{'★'.repeat(r.stars)}<i>{'★'.repeat(5 - r.stars)}</i></span> <b>{t(`rev.${r.stars as 1 | 2 | 3 | 4 | 5}`)}</b></p>
          <p className="said">{r.text[lang]}</p>
          <p className="hint">{r.who}, <time dateTime={r.on}>{date(r.on)}</time></p>
          {r.reply && <blockquote><b>{t('rev.reply')}</b><p className="said">{r.reply.text[lang]}</p><p className="hint"><time dateTime={r.reply.on}>{date(r.reply.on)}</time></p></blockquote>}
        </article>)}</div>
      </div>}
    </div></section>
  );
}
