// Sample orders for the page designs, kept in this browser only. Needs cart.js.
// Statuses and rules follow docs/02-requirements-model.md (BR-03 to BR-12, BR-19, BR-20 and the order item states).
const HOUR = 3600000, DAY = 24 * HOUR;
const INSPECT_DAYS = 3, ANSWER_DAYS = 3, RETURN_DAYS = 15, FAULT_DAYS = 30;
const ts = t => new Date(t).getTime();
const plus = (t, days) => ts(t) + days * DAY;
const day = t => new Intl.DateTimeFormat(LOCALE, {weekday: 'long', day: 'numeric', month: 'long'}).format(new Date(t));
const isoDay = t => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const confirmBy = t => { const d = new Date(t); for (let n = 0; n < 2;) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n++; } return d.getTime(); };
const cost = i => i.price * i.qty;
const starts = i => ts(`${i.date}T${i.time}`), ends = i => ts(`${i.date}T${i.end}`);
const closed = i => ['cancelled', 'refunded'].includes(i.status);
const isLate = i => ['confirmed', 'in_progress'].includes(i.status) && (i.type === 'service' ? ends(i) : i.due ? plus(i.due, 1) : Infinity) < Date.now();

const Orders = {
  list: [],
  load() {
    try { this.list = JSON.parse(localStorage.getItem('fm-orders-3')) || samples(); } catch { this.list = samples(); }
    this.tick(); this.save();
  },
  save() { localStorage.setItem('fm-orders-3', JSON.stringify(this.list)); },
  reset() { this.list = samples(); this.save(); },
  get(id) { return this.list.find(o => o.id === id); },
  move(i, status) { i.status = status; i.hist[status] = Date.now(); },
  // What the real system's scheduled jobs would do.
  tick() {
    for (const o of this.list) for (const i of o.items) {
      if (i.status === 'paid' && i.type === 'product' && confirmBy(i.hist.paid) < Date.now()) { i.refund = cost(i); i.why = 'The seller did not confirm in time.'; this.move(i, 'cancelled'); }
      if (i.status === 'fulfilled' && plus(i.hist.fulfilled, INSPECT_DAYS) < Date.now()) this.move(i, 'completed');
      if (i.status === 'disputed' && !i.claim.offer && !i.claim.refused && !i.claim.agreed && !i.claim.support && plus(i.claim.at, ANSWER_DAYS) < Date.now()) i.claim.support = 'The seller did not answer in time.';
    }
  },
  // Called when a sample payment works: one order per seller.
  place(groups, address, buyer, by, pay) {
    let n = Math.max(1000, ...this.list.map(o => +o.id.slice(3)));
    for (const g of groups) {
      g.id = `FM-${++n}`;
      this.list.unshift({id: g.id, by, buyer, seller: g.seller, placed: Date.now(), hand: g.hand, fee: g.fee, address: g.hand === 'delivery' ? address : '', at: g.hand === 'collect' ? `${Shops.of(g.seller).at}, ${homeOf(g.seller)}` : '',
        items: g.items.map(i => ({...i, pay, kind: i.kind || 'stock', status: i.type === 'service' ? 'confirmed' : 'paid', hist: {paid: Date.now(), ...(i.type === 'service' && {confirmed: Date.now()})}}))});
    }
    this.save();
  },
  // The delivery charge comes back only when every product in the order is cancelled or refunded (BR-07),
  // and not when the buyer simply changed their mind after it was delivered.
  feeBack(o, except) { return o.fee && o.items.filter(i => i.type === 'product').every(i => (i === except || closed(i)) && i.claim?.key !== 'return') ? o.fee : 0; },
  refunded(o) { return o.items.reduce((n, i) => n + (i.refund || 0), 0) + this.feeBack(o); },
  // null when the buyer cannot cancel; otherwise what they get back and what it costs (BR-09, BR-10).
  cancelTerms(o, i) {
    if (!['paid', 'confirmed'].includes(i.status)) return null;
    if (i.type === 'service') {
      if (starts(i) < Date.now()) return null;
      const charge = startsSoon(i) ? Math.round(cost(i) / 2) : 0;
      return {charge, fee: 0, back: cost(i) - charge};
    }
    const fee = this.feeBack(o, i);
    return {charge: 0, fee, back: cost(i) + fee};
  },
  cancel(o, i) { const t = this.cancelTerms(o, i); if (!t) return null; i.refund = cost(i) - t.charge; i.charge = t.charge; i.why = 'You cancelled this.'; this.move(i, 'cancelled'); this.save(); return t; },
  accept(i) { if (i.status !== 'fulfilled') return false; this.move(i, 'completed'); this.save(); return true; },
  // The problems a buyer can report now (BR-10, BR-11, BR-20).
  reasons(i) {
    const work = i.type === 'service', r = [];
    if (isLate(i)) return [['late', work ? 'The carpenter did not come' : 'It has not arrived']];
    if (!['fulfilled', 'completed'].includes(i.status)) return r;
    if (Date.now() <= plus(i.hist.fulfilled, FAULT_DAYS)) r.push(['fault', work ? 'The work has a fault' : 'It is damaged or faulty'], ['wrong', work ? 'The work is not what we agreed' : 'It is not as described']);
    if (i.status === 'fulfilled') r.push(['missing', work ? 'The work was not done' : 'It never arrived']);
    if (!work && i.kind === 'stock' && Date.now() <= plus(i.hist.fulfilled, RETURN_DAYS)) r.push(['mind', 'I changed my mind']);
    return r;
  },
  report(i, claim) { i.claim = {...claim, at: Date.now(), paidOut: i.status === 'completed'}; this.move(i, 'disputed'); this.save(); },
  takeOffer(i) { i.refund = i.claim.offer.amount; this.move(i, 'completed'); this.save(); },
  putRight(i) { this.move(i, 'completed'); this.save(); },
  escalate(i) { i.claim.support = 'You asked support to decide.'; this.save(); }
};

// The history of one item, and what comes next (FR-55).
const steps=(o,i)=>{
  const h=i.hist, s=i.status, list=i.type==='service'
    ?[['confirmed','Booked and paid',`${dayText(i.date)}, ${i.time} to ${i.end}`],['in_progress','Work started',''],['fulfilled','Work done',''],['completed','Seller paid','']]
    :[['paid','Paid',''],['confirmed','Confirmed by the seller',''],['in_progress',i.kind==='made'?'Being made':o.hand==='delivery'?'Sent':'Ready to collect',''],['fulfilled',o.hand==='delivery'?'Delivered':'Collected',''],['completed','Seller paid','']];
  if(closed(i)||s==='disputed'){
    const reached=list.filter(([k])=>h[k]&&k!=='completed'||(k==='completed'&&h[k]&&h[k]<h[s]));
    return [...reached.map(([k,t])=>[t,day(h[k]),'']),[s==='disputed'?'Problem reported':s==='cancelled'?'Cancelled':'Refunded',day(h[s]),'now']];
  }
  if(h.disputed) list.splice(-1,0,['disputed','Problem reported','']);
  const cur=list.findIndex(([k])=>k===s);
  return list.map(([k,t,x],n)=>[t,n>cur?(k==='fulfilled'&&i.type==='product'&&i.due?`Expected ${day(i.due)}`:k==='completed'&&s==='fulfilled'?day(plus(h.fulfilled,INSPECT_DAYS)):k==='confirmed'&&s==='paid'?`By ${day(confirmBy(h.paid))}, or you get all your money back`:''):x||day(h[k]),n>cur?'todo':n===cur&&s!=='completed'?'now':'']);
};
// The buyer gives this code to the seller on receiving the item, as proof of delivery.
const code = o => String(1000 + o.id.slice(3) * 7919 % 9000);

const label = (o, i) => i.type === 'service'
  ? {confirmed: 'Booked', in_progress: 'Work started', fulfilled: 'Work done, please check it', completed: 'Finished', disputed: 'Problem open', cancelled: 'Cancelled', refunded: 'Refunded'}[i.status]
  : {paid: 'Waiting for the seller', confirmed: 'Confirmed', in_progress: i.kind === 'made' ? 'Being made' : o.hand === 'delivery' ? 'On its way' : 'Ready to collect', fulfilled: o.hand === 'delivery' ? 'Delivered, please check it' : 'Collected, please check it', completed: 'Finished', disputed: 'Problem open', cancelled: 'Cancelled', refunded: 'Refunded'}[i.status];
const needsYou = i => i.status === 'fulfilled' || (i.status === 'disputed' && (i.claim.offer || i.claim.refused || i.claim.agreed?.kind === 'fix') && !i.claim.support) || isLate(i);
const tone = i => i.status === 'disputed' || isLate(i) ? 'red' : needsYou(i) ? 'act' : closed(i) || i.status === 'completed' ? 'off' : '';
const tag = (o, i) => `<span class="tag ${tone(i)}">${isLate(i) ? 'Late' : label(o, i)}</span>`;

const moneyLine = i => {
  const back = i.refund ? `${money(i.refund)} refunded to your ${PAY[i.pay || 'mtn']}.` : '';
  if (i.status === 'cancelled') return back + (i.charge ? ` ${money(i.charge)} went to the seller for the late cancellation.` : '');
  if (i.status === 'refunded') return back;
  if (i.status === 'disputed') return i.claim.paidOut ? 'The seller was already paid. Any refund is taken back from them.' : `${money(cost(i))} is frozen until this is settled.`;
  if (i.status === 'completed') return `${back} ${money(cost(i) - (i.refund || 0))} released to the seller.`.trim();
  if (i.status === 'fulfilled') return `We are holding ${money(cost(i))}. It goes to the seller on ${day(plus(i.hist.fulfilled, INSPECT_DAYS))} unless you report a problem.`;
  return `We are holding ${money(cost(i))}.`;
};

function samples() {
  const now = Date.now(), buyer = 'Sample Buyer', ago = d => now - d * DAY, img = p => `../img/products/${p}-300.jpg`;
  const at = (d, h) => { const x = new Date(now + d * DAY); x.setHours(h, 0, 0, 0); return x.getTime(); };
  const table = {type: 'product', kind: 'stock', name: 'Square two-tier coffee table', option: '120 × 120 × 40 cm', price: 85000, qty: 1, img: img('coffee-tables/coffee-table-square-two-tier-34'), url: 'product.html?id=L-5'};
  const job = {type: 'service', name: 'Furniture assembly', price: 15000, qty: 1, img: img('kitchens/kitchen-cabinet-set-honey-wood-41'), url: 'service.html?id=L-2', address: 'Sample Quarter, near the market, Mutengene'};
  const shop = {buyer, seller: 'Sample Workshop', hand: 'delivery', fee: 5000, address: 'Sample Quarter, near the market, Mutengene'}, crew = {buyer, seller: 'Sample Carpentry', hand: null, fee: 0, address: ''};
  let later = at(5, 10); if (new Date(later).getDay() === 0) later = at(6, 10);
  const nowAt = at(0, Math.min(new Date(now).getHours(), 21));   // a job due to start this hour
  const soon = new Date(now).getHours() < 8 ? at(0, 15) : at(1, 8);
  const slot = t => ({date: isoDay(t), time: `${String(new Date(t).getHours()).padStart(2, '0')}:00`, end: `${String(new Date(t).getHours() + 2).padStart(2, '0')}:00`});
  return [
    {id: 'FM-1008', ...crew, placed: ago(1.2), items: [{...job, ...slot(nowAt), notes: 'A wardrobe in two boxes, second floor. Park behind the building.', status: 'confirmed', hist: {paid: ago(1.2), confirmed: ago(1.2)}}]},
    {id: 'FM-1007', ...shop, placed: ago(.1), items: [{...table, status: 'paid', hist: {paid: ago(.1)}}]},
    {id: 'FM-1006', ...crew, placed: ago(1), items: [{...job, ...slot(later), status: 'confirmed', hist: {paid: ago(1), confirmed: ago(1)}}]},
    {id: 'FM-1005', ...crew, placed: ago(3), items: [{...job, ...slot(soon), status: 'confirmed', hist: {paid: ago(3), confirmed: ago(3)}}]},
    {id: 'FM-1004', ...shop, placed: ago(30), items: [
      {type: 'product', kind: 'made', name: 'Dining table with eight chairs', option: '220 × 100 × 76 cm', price: 450000, qty: 1, img: img('dining-sets/dining-set-dark-wood-eight-chairs-33'), url: 'product.html?id=L-4', status: 'fulfilled', hist: {paid: ago(30), confirmed: ago(29), in_progress: ago(27), fulfilled: ago(1)}},
      {...table, status: 'in_progress', due: ts(isoDay(now + 2 * DAY) + 'T00:00'), hist: {paid: ago(30), confirmed: ago(29), in_progress: ago(.5)}}]},
    {id: 'FM-1003', ...shop, placed: ago(40), items: [{type: 'product', kind: 'made', name: 'Three-door wardrobe with mirror', option: '150 × 60 × 210 cm', price: 280000, qty: 1, img: img('wardrobes/wardrobe-three-door-mirror-mahogany-38'), url: 'product.html?id=L-3', status: 'in_progress', due: ts(isoDay(now - 3 * DAY) + 'T00:00'), hist: {paid: ago(40), confirmed: ago(39), in_progress: ago(35)}}]},
    {id: 'FM-1002', ...shop, placed: ago(12), items: [{...table, status: 'disputed', hist: {paid: ago(12), confirmed: ago(11), in_progress: ago(6), fulfilled: ago(4), disputed: ago(2)}, claim: {at: ago(2), key: 'part', reason: 'It is damaged or faulty', want: 'Part of the money back', text: 'There is a long scratch on the lower shelf.', photos: 2, offer: {amount: 20000, text: 'Sorry about the scratch. I can refund 20,000 FCFA and you keep the table.', at: ago(1)}}}]},
    {id: 'FM-1001', ...shop, placed: ago(20), items: [{type: 'product', kind: 'stock', name: "Child's bed with padded ends", option: '160 × 80 × 95 cm', price: 110000, qty: 1, img: img('kids-and-bunk-beds/cot-bed-upholstered-wood-25'), url: 'product.html?id=L-6', status: 'completed', hist: {paid: ago(20), confirmed: ago(19), in_progress: ago(12), fulfilled: ago(10), completed: ago(7)}}]},
    {id: 'FM-1000', ...shop, placed: ago(48), items: [{type: 'product', kind: 'made', name: 'Panelled mahogany bed', option: '180 × 210 × 130 cm', price: 320000, qty: 1, img: img('beds/bed-dark-mahogany-panelled-40'), url: 'product.html?id=L-1', status: 'disputed', hist: {paid: ago(48), confirmed: ago(47), in_progress: ago(44), fulfilled: ago(3), disputed: ago(1)}, claim: {at: ago(1), key: 'part', reason: 'It is not as described', want: 'Part of the money back', text: 'The bed is darker than in the photos.', photos: 3}}]}
  ];
}
Orders.load();
