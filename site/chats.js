// Sample messages for the page designs, kept in this browser only. Needs cart.js, account.js and orders.js; starting one from a listing also needs listings.js.
// One conversation per buyer and listing, or per order (FR-70).
const MAX_MESSAGE = 1000, MAX_SEND_PHOTOS = 4;

// Contact details are hidden until the buyer has paid an order with this seller. Only the hidden form is ever saved.
const HIDDEN = '\u2063';
const CONTACT = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?:https?:\/\/|www\.)\S+|\b(?:wa|t)\.me\/\S+|(?<!\d)(?:(?:\+|00)[\s.()-]*\d(?:[\s.()-]*\d){7,14}|(?:237[\s.-]*)?(?:6[\s.-]*[2-9]|2[\s.-]*[2-4])(?:[\s.-]*\d){7})(?!\d)/gi;
const hasContact = text => text.search(CONTACT) >= 0;

// Ready-made messages. Each person reads them in their own language, because this site holds every translation.
const READY = {
  buyer: {
    product: ['Is it still available?', 'When can you deliver it?', 'What wood is it made of?', 'Can you send more photos?'],
    service: ['How soon can you come?', 'Do you bring your own tools?', 'What should I prepare?'],
    order: ['When will it arrive?', 'Please call me when you are near.', 'Can we choose another day?', 'Thank you.']
  },
  seller: {
    product: ['Yes, it is available.', 'Sorry, it is sold.', 'I can deliver it this week.', 'I will send you a photo.'],
    service: ['Yes, I can do that.', 'I bring my own tools.', 'Please send a photo of the place.'],
    order: ['I am on my way.', 'It will be ready on the agreed day.', 'Please send a photo of the entrance.', 'Thank you.']
  }
};
const readyFor = (c, side) => READY[side][c.order ? 'order' : c.type];

const Chats = {
  list: [],
  load() { try { this.list = JSON.parse(localStorage.getItem('fm-chats')) || sampleChats(); } catch { this.list = sampleChats(); } },
  // False when the browser has no room left, which only happens in this preview.
  save() { try { localStorage.setItem('fm-chats', JSON.stringify(this.list)); return true; } catch { return false; } },
  reset() { this.list = sampleChats(); this.save(); },
  // Each side sees only its own conversations.
  of(side, shop) { return this.list.filter(c => side === 'seller' ? c.seller === shop : c.by === Account.user?.id).sort((a, b) => b.list.at(-1).at - a.list.at(-1).at); },
  open(id, side, shop) { return this.of(side, shop).find(c => c.id === id); },
  // The conversation about a listing or an order. A new one is saved only when the first message is sent.
  about(listing) {
    const u = Account.user;
    return this.list.find(c => c.listing === listing.id && c.by === u.id)
      || {by: u.id, buyer: u.name, seller: listing.seller, listing: listing.id, type: listing.data.type, name: listing.data.title, img: listing.data.photos[0].src, seen: {}, list: []};
  },
  aboutOrder(o) {
    const i = o.items[0], more = o.items.length - 1;
    return this.list.find(c => c.order === o.id)
      || {by: o.by || 'sample', buyer: o.buyer, seller: o.seller, order: o.id, type: i.type, name: i.name + (more ? ` and ${more} more` : ''), img: i.img, seen: {}, list: []};
  },
  paid(c) { return !!c.order || Orders.list.some(o => o.seller === c.seller && (o.by || 'sample') === c.by); },
  fresh(c, side) { return c.list.filter(m => m.from !== side && m.at > (c.seen[side] || 0)).length; },
  count(side, shop) { return this.of(side, shop).filter(c => this.fresh(c, side)).length; },
  read(c, side) { if (!c.id || !this.fresh(c, side)) return; c.seen[side] = Date.now(); this.save(); },
  // Each photo is a message of its own; the words go with the first.
  send(c, side, text, photos = []) {
    const ready = readyFor(c, side).find(r => r === text || tr(r) === text), at = Date.now(), isNew = !c.id;
    const words = ready ? {text: ready, ready: true} : {text: this.paid(c) ? text : text.replace(CONTACT, HIDDEN), typed: true};
    const add = (photos.length ? photos : ['']).map((photo, n) => ({from: side, at: at + n, ...(n ? {text: ''} : words), ...(photo && {photo})}));
    if (isNew) { c.id = `C-${Math.max(0, ...this.list.map(x => +x.id.slice(2))) + 1}`; this.list.push(c); }
    const was = c.seen[side]; c.list.push(...add); c.seen[side] = at + add.length;
    if (this.save()) return true;
    c.list.splice(-add.length); c.seen[side] = was; if (isNew) { this.list.pop(); delete c.id; }
    return false;
  },
  report(c, side, why) { (c.reports ||= []).push({side, why, at: Date.now()}); this.save(); },
  // When an account is deleted: questions about listings go, messages about orders stay with the payment records, without the name.
  forget(id) { this.list = this.list.filter(c => c.by !== id || c.order); for (const c of this.list) if (c.by === id) c.buyer = 'Deleted account'; this.save(); }
};

// Before an order the seller sees the first name and one letter, not the full name.
const nameOf = (c, side) => {
  if (side === 'buyer') return c.seller;
  const [first, ...rest] = c.buyer.split(/\s+/);
  return Chats.paid(c) || !rest.length ? c.buyer : `${first} ${rest.at(-1)[0]}.`;
};
const clock = t => new Intl.DateTimeFormat('en-GB', {hour: '2-digit', minute: '2-digit'}).format(new Date(t));
const sayDay = t => isoDay(t) === isoDay(Date.now()) ? 'Today' : isoDay(t) === isoDay(Date.now() - DAY) ? 'Yesterday' : day(t);
// What someone typed is shown as typed; lang.js leaves data-typed alone.
const words = m => m.typed ? esc(m.text).split(HIDDEN).map(p => p && `<span data-typed>${p}</span>`).join('<i class="hid">hidden</i>') : `<span>${esc(m.text)}</span>`;
const chatLink = (q, side) => `chat.html?${q}${side === 'seller' ? '&as=seller' : ''}`;
const newText = n => n ? `${n} new` : '';

function sampleChats() {
  const now = Date.now(), ago = h => now - h * HOUR, pic = p => `../img/products/${p}.jpg`;
  const c = (id, seller, about, type, name, img, list, seen, more = {}) => ({id, by: 'sample', buyer: 'Sample Buyer', seller, ...about, type, name, img: pic(`${img}-300`), list, seen, ...more});
  const b = (h, text, more) => ({from: 'buyer', at: ago(h), text, ...more}), s = (h, text, more) => ({from: 'seller', at: ago(h), text, ...more});
  return [
    c('C-1', 'Sample Workshop', {listing: 'L-4'}, 'product', 'Dining table with eight chairs', 'dining-sets/dining-set-dark-wood-eight-chairs-33', [
      b(27, 'What wood is it made of?', {ready: true}),
      s(3, 'It is solid mahogany with a dark stain. Here is the table in our workshop.', {photo: pic('dining-sets/dining-set-dark-wood-eight-chairs-33-600')})
    ], {buyer: ago(27), seller: ago(3)}),
    c('C-2', 'Sample Joinery', {listing: 'L-8'}, 'product', 'Wooden bed with two bedside tables', 'beds/bed-solid-wood-with-nightstands-39', [
      b(52, 'Is it still available?', {ready: true}), s(50, 'Yes, it is available.', {ready: true}), b(49, 'Is the mattress included?')
    ], {buyer: ago(49), seller: ago(50)}),
    c('C-3', 'Sample Carpentry', {order: 'FM-1006'}, 'service', 'Furniture assembly', 'kitchens/kitchen-cabinet-set-honey-wood-41', [
      b(22, 'The gate is blue. Please call me when you are near.'), s(21, 'I will call you before I come. Is there a socket in the room?')
    ], {buyer: ago(20), seller: ago(21)}),
    c('C-4', 'Sample Workshop', {order: 'FM-1003'}, 'product', 'Three-door wardrobe with mirror', 'wardrobes/wardrobe-three-door-mirror-mahogany-38', [
      b(1, 'When will it arrive?', {ready: true})
    ], {buyer: ago(1)}),
    c('C-5', 'Sample Workshop', {listing: 'L-5'}, 'product', 'Square two-tier coffee table', 'coffee-tables/coffee-table-square-two-tier-34', [
      b(6, `Can you deliver it on Saturday? Call me on ${HIDDEN}`, {typed: true})
    ], {buyer: ago(6)}, {by: 'other', buyer: 'Sample Visitor'})
  ];
}
Chats.load();
