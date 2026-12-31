// Sample reviews for the page designs, kept in this browser only. Needs cart.js and account.js; writing one also needs orders.js and chats.js.
// One review per finished item, by its buyer, and one reply by the seller (FR-71, BR-15, BR-18).
const REVIEW_DAYS = 60, MAX_REVIEW = 1000, FIRST_REVIEWS = 5;
const STARS = ['Very bad', 'Bad', 'Fair', 'Good', 'Very good'];
// Example ratings that came before: how many of 1, 2, 3, 4 and 5. The sample reviews below are among them.
const BEFORE = {'L-4': [0, 0, 0, 3, 6], 'L-3': [0, 0, 1, 4, 7], 'L-6': [0, 0, 1, 2, 2], 'L-1': [0, 0, 1, 3, 0], 'L-8': [0, 0, 0, 1, 5], 'L-9': [0, 0, 0, 1, 2], 'L-11': [0, 0, 1, 3, 4], 'L-13': [0, 1, 2, 6, 5], 'L-2': [0, 0, 1, 6, 14], 'L-12': [0, 0, 1, 3, 3]};

const Reviews = {
  list: [],
  load() { try { this.list = JSON.parse(localStorage.getItem('fm-reviews')) || sampleReviews(); } catch { this.list = sampleReviews(); } },
  save() { localStorage.setItem('fm-reviews', JSON.stringify(this.list)); },
  reset() { this.list = sampleReviews(); this.save(); },
  about(listing) { return this.list.filter(r => r.listing === listing).sort((a, b) => b.at - a.at); },
  of(o, n) { return this.list.find(r => r.order === o.id && r.item === n); },
  toShop(name) { return this.list.filter(r => r.seller === name).sort((a, b) => !!a.reply - !!b.reply || b.at - a.at); },
  waiting(name) { return this.toShop(name).filter(r => !r.reply).length; },
  until(i) { return plus(i.hist.completed, REVIEW_DAYS); },
  // Only the buyer of a finished item, once, within 60 days, and never their own shop.
  can(o, n) {
    const i = o?.items[n];
    return !!i && Account.owns(o) && i.status === 'completed' && Date.now() <= this.until(i) && !this.of(o, n) && Account.user.shop?.name !== o.seller;
  },
  write(o, n, stars, text) {
    if (!this.can(o, n)) return false;
    const i = o.items[n];
    this.list.push({id: `R-${Math.max(0, ...this.list.map(r => +r.id.slice(2))) + 1}`, order: o.id, item: n, by: Account.user.id, who: shortName(Account.user.name), seller: o.seller, listing: i.url.match(/id=(L-\d+)/)?.[1], name: i.name, stars, text, at: Date.now(), typed: true});
    this.save(); return true;
  },
  answer(r, text) { if (r.reply) return false; r.reply = {text, at: Date.now(), typed: true}; this.save(); return true; },
  report(r, why) { r.reported = {why, at: Date.now()}; this.save(); },
  // When an account is deleted the review stays, without the name.
  forget(id) { for (const r of this.list) if (r.by === id) { r.who = 'Deleted account'; delete r.by; } this.save(); }
};

// Everyone can read a review, so it shows the first name and one letter.
const shortName = name => { const [first, ...rest] = name.trim().split(/\s+/); return rest.length ? `${first} ${rest.at(-1)[0]}.` : first; };
const tally = (ids, reviews) => {
  const c = [0, 0, 0, 0, 0];
  for (const id of ids) BEFORE[id]?.forEach((x, k) => { c[k] += x; });
  for (const r of reviews) if (!r.before) c[r.stars - 1]++;
  const n = c.reduce((a, b) => a + b, 0);
  return n ? {counts: c, n, avg: Math.round(c.reduce((a, x, k) => a + x * (k + 1), 0) / n * 10) / 10} : null;
};
const ratingOf = l => tally([l.id], Reviews.about(l.id));
const reviewDay = t => new Intl.DateTimeFormat(LOCALE, {day: 'numeric', month: 'long', year: 'numeric'}).format(new Date(t));
const starsHtml = n => `<span class="stars" role="img" aria-label="${n} of 5">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
const said = x => `<p class="said"${x.typed ? ' data-typed' : ''}>${esc(x.text)}</p>`;
const reviewHtml = (r, extra = '') => `<article class="review" id="${r.id}"><p>${starsHtml(r.stars)} <b>${STARS[r.stars - 1]}</b></p>${r.text ? said(r) : ''}
  <p class="hint"><span${r.typed && r.who !== 'Deleted account' ? ' data-typed' : ''}>${esc(r.who)}</span>, <time datetime="${new Date(r.at).toISOString()}">${reviewDay(r.at)}</time></p>
  ${r.reply ? `<blockquote><b>The seller answered</b>${said(r.reply)}<p class="hint">${reviewDay(r.reply.at)}</p></blockquote>` : ''}${extra}</article>`;
// The average, and how many gave each rating.
const ratingBox = t => `<div class="rating"><p><b class="avg">${t.avg.toLocaleString(LOCALE)}</b> of 5</p><p class="hint">${t.n === 1 ? '1 rating' : `${t.n} ratings`}</p>
  <dl>${[5, 4, 3, 2, 1].map(k => `<dt><span aria-hidden="true">${k} ★</span><span class="sr">${STARS[k - 1]}</span></dt><dd><span class="fill" style="width:${t.counts[k - 1] / t.n * 100}%"></span></dd><dd>${t.counts[k - 1]}</dd>`).join('')}</dl></div>`;
// The reviews on a listing page.
const reviewSection = l => {
  const t = ratingOf(l), list = Reviews.about(l.id).filter(r => r.text);
  return `<section class="sec reviews" id="reviews"><div class="wrap"><h2>Reviews</h2><p class="hint">Only people who have bought this can review it.</p>${t ? `<div class="two-up">${ratingBox(t)}
    <div>${list.length ? list.map((r, n) => reviewHtml(r).replace('<article ', n < FIRST_REVIEWS ? '<article ' : '<article hidden ')).join('') : '<p>Nobody has written a comment yet.</p>'}${list.length > FIRST_REVIEWS ? `<button class="btn quiet" type="button" id="all-reviews">Show all ${list.length}</button>` : ''}</div></div>` : '<p style="margin-top:14px">No reviews yet.</p>'}</div></section>`;
};
const wireReviews = () => { const b = $('all-reviews'); if (b) b.onclick = () => { const more = document.querySelectorAll('.review[hidden]'); more.forEach(x => { x.hidden = false; }); b.remove(); more[0].tabIndex = -1; more[0].focus(); }; };
// What is wrong with a text that everyone will read, or nothing.
const notPublic = text => hasContact(text) ? 'Take out phone numbers, emails and links. Everyone can read this.' : '';

function sampleReviews() {
  const ago = d => Date.now() - d * 86400000;
  const r = (id, seller, listing, name, who, stars, d, text, reply) => ({id, seller, listing, name, who, stars, at: ago(d), text, before: true, ...(reply && {reply: {text: reply, at: ago(d - 2)}})});
  return [
    r('R-1', 'Sample Workshop', 'L-4', 'Dining table with eight chairs', 'Sample N.', 5, 34, 'Heavy, solid and well finished. All eight chairs stand firm.', 'Thank you. Wipe it with a dry cloth to keep the shine.'),
    r('R-2', 'Sample Workshop', 'L-4', 'Dining table with eight chairs', 'Sample K.', 4, 71, 'Beautiful table. It came four days later than planned.'),
    r('R-3', 'Sample Workshop', 'L-3', 'Three-door wardrobe with mirror', 'Sample T.', 3, 12, 'Good wood, but one door had to be adjusted after a week.'),
    r('R-4', 'Sample Workshop', 'L-6', "Child's bed with padded ends", 'Sample E.', 5, 45, 'My son loves it, and the padding is soft.', 'We are happy to hear that.'),
    r('R-5', 'Sample Joinery', 'L-8', 'Wooden bed with two bedside tables', 'Sample A.', 5, 28, 'Exactly as in the photos. The men carried it up to the second floor.'),
    r('R-6', 'Sample Beds', 'L-13', 'Padded bed with bedside tables', 'Sample M.', 2, 52, 'The colour is darker than in the photos.', 'Sorry about that. We have added new photos taken in daylight.'),
    r('R-7', 'Sample Carpentry', 'L-2', 'Furniture assembly', 'Sample F.', 5, 9, 'On time, quick, and the room was left clean.'),
    r('R-8', 'Sample Carpentry', 'L-2', 'Furniture assembly', 'Sample B.', 4, 40, 'Good work. Bring a longer ladder next time.', 'Thank you, I have one now.'),
    r('R-9', 'Sample Repairs', 'L-12', 'Cupboard and room doors fitted', 'Sample D.', 4, 23, 'The door closes well again.')
  ];
}
Reviews.load();
