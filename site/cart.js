// Sample cart for the page designs. It lives in this browser only; the real cart comes from the API.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The CFA franc has no smaller unit, so prices are whole numbers.
const money = n => Math.round(n).toLocaleString(LANG === 'fr' ? 'fr-FR' : 'en-US') + '\u00a0FCFA';
const MAX_MADE = 20;         // Made to order has no stock, so this caps one order
const HOLD_MINUTES = 15;   // BR-02
// VAT in Cameroon, already in the price. Only some sellers must charge it (Q7); which samples do is an example.
const VAT = 0.1925, VAT_SELLERS = ['Sample Workshop', 'Sample Beds'];
const taxRate = seller => VAT_SELLERS.includes(seller) ? VAT : 0;
const taxIn = (total, seller) => total * taxRate(seller) / (1 + taxRate(seller));

// Main towns. The real site also knows quarters and villages, and each seller sets their own zones (FR-22, FR-51).
const COAST = ['Mutengene', 'Tiko', 'Buea', 'Limbe'];
const SOUTH_WEST = [...COAST, 'Muyuka', 'Kumba', 'Mamfe'];
const PLACES = [...SOUTH_WEST, 'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam'];
const HOME = {'Sample Workshop': 'Mutengene', 'Sample Joinery': 'Buea', 'Sample Beds': 'Limbe', 'Sample Carpentry': 'Mutengene', 'Sample Repairs': 'Kumba'};
// Example delivery prices: near the seller, the rest of the South West Region, the rest of Cameroon. null: does not deliver there.
const DELIVERY = {'Sample Workshop': [5000, 15000, 40000], 'Sample Joinery': [4000, 12000, null], 'Sample Beds': [6000, 18000, 45000]};
const ONLY = {};           // the towns a new seller chose, when not everywhere
const plain = s => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const placeOf = town => PLACES.find(p => plain(p) === plain(town));
const isNear = (seller, p) => p === HOME[seller] || (COAST.includes(p) && COAST.includes(HOME[seller]));
// What delivery to this town costs, or null when the seller does not go there.
const feeTo = (seller, town) => {
  const p = placeOf(town), rates = DELIVERY[seller] || [null, null, null];
  if (ONLY[seller] && !ONLY[seller].includes(p)) return null;
  return rates[isNear(seller, p) ? 0 : SOUTH_WEST.includes(p) ? 1 : 2];
};
const delivers = (seller, town) => feeTo(seller, town) !== null;
const unknownTown = town => `We do not know \u201c${town}\u201d yet. Check the spelling, or choose the nearest town from the list.`;
const deliveryText = seller => {
  if (ONLY[seller] && ONLY[seller].length < PLACES.length) {
    const fees = [...new Set(ONLY[seller].map(p => feeTo(seller, p)))].sort((a, b) => a - b);
    return fees.map(f => `${money(f)} to ${areasText(ONLY[seller].filter(p => feeTo(seller, p) === f))}`).join('; ');
  }
  const [near, region, country] = DELIVERY[seller];
  return `${money(near)} near ${HOME[seller]}, ${money(region)} in the rest of the South West Region` + (country ? ` and ${money(country)} elsewhere in Cameroon` : '');
};
const areasText = list => list.length === PLACES.length ? 'all of Cameroon' : list.length === SOUTH_WEST.length && SOUTH_WEST.every(p => list.includes(p)) ? 'the South West Region' : list.join(', ').replace(/, ([^,]*)$/, ' and $1');
// Every field with list="towns" suggests the towns.
document.body.insertAdjacentHTML('beforeend', `<datalist id="towns">${PLACES.map(p => `<option>${p}</option>`).join('')}</datalist>`);

// How a buyer can pay. Refunds go back the same way.
const PAY = {mtn: 'MTN Mobile Money account', orange: 'Orange Money account', card: 'card'};

const Cart = {
  data: {items: [], hand: {}, town: ''},
  load() {
    try { this.data = {...this.data, ...JSON.parse(localStorage.getItem('fm-cart-2') || '{}')}; } catch { /* start empty */ }
    const before = this.data.items.length;
    this.data.items = this.data.items.filter(i => i.type !== 'service' || new Date(`${i.date}T${i.time}`) > new Date());
    this.dropped = before - this.data.items.length;
    if (this.dropped) this.save(); else this.badge();
  },
  save() { localStorage.setItem('fm-cart-2', JSON.stringify(this.data)); this.badge(); },
  count() { return this.data.items.reduce((n, i) => n + i.qty, 0); },
  badge() { const el = $('cart'); if (el) el.textContent = this.count() ? `Cart (${this.count()})` : 'Cart'; },
  // Returns false when the cart already holds all the stock, or the same time slot.
  add(item) {
    const old = this.data.items.find(i => i.key === item.key);
    if (old && old.qty >= old.stock) return false;
    if (old) old.qty++; else this.data.items.push({...item, qty: 1});
    this.save();
    return true;
  },
  setQty(key, qty) {
    this.data.items = this.data.items.filter(i => i.key !== key || qty > 0);
    const item = this.data.items.find(i => i.key === key);
    if (item) item.qty = Math.min(qty, item.stock);
    this.save();
  },
  setHand(seller, hand) { this.data.hand[seller] = hand; this.save(); },
  clear() { this.data = {items: [], hand: {}, town: ''}; this.save(); },
  // One group per seller, because each seller receives their own order (FR-33).
  groups() {
    return [...new Set(this.data.items.map(i => i.seller))].map(seller => {
      const items = this.data.items.filter(i => i.seller === seller);
      const goods = items.some(i => i.type === 'product');
      const hand = goods ? this.data.hand[seller] || 'delivery' : null;
      const send = hand === 'delivery', open = send && !this.data.town;   // open: the price depends on the town
      const cost = !send ? 0 : open ? DELIVERY[seller][0] : feeTo(seller, this.data.town);
      const far = cost === null, fee = cost || 0;
      const total = items.reduce((n, i) => n + i.price * i.qty, 0) + fee;
      return {seller, items, hand, fee, total, open, far};
    });
  },
  total() { return this.groups().reduce((n, g) => n + g.total, 0); }
};
const dayText = iso => new Intl.DateTimeFormat(LOCALE, {weekday: 'long', day: 'numeric', month: 'long'}).format(new Date(iso + 'T00:00'));
// Within 24 hours, cancelling a booking costs half the price (BR-09).
const startsSoon = i => i.type === 'service' && new Date(`${i.date}T${i.time}`) - Date.now() < 24 * 3600000;
const lineText = i => i.type === 'service' ? `${dayText(i.date)}, ${i.time} to ${i.end}, at ${i.address}` : i.option;

const feeText = g => g.hand !== 'delivery' ? 'Free' : g.far ? 'Not possible' : (g.open ? 'From ' : '') + money(g.fee);
// The totals box, the same on the cart, checkout and confirmation pages.
const totals = (groups, total, label = 'Total') => `<dl class="facts">` + groups.map(g =>
  `<dt class="who">${esc(g.seller)}</dt><dd class="who"></dd>` +
  g.items.map(i => `<dt>${esc(i.name)}${i.qty > 1 ? ` × ${i.qty}` : ''}</dt><dd>${money(i.price * i.qty)}</dd>`).join('') +
  (g.hand ? `<dt>${g.hand === 'delivery' ? 'Delivery' : 'You collect'}</dt><dd>${feeText(g)}</dd>` : '') +
  (taxRate(g.seller) ? `<dt>VAT included</dt><dd>${money(taxIn(g.total, g.seller))}</dd>` : '')).join('') +
  `<dt class="total">${label}${groups.some(g => g.open) ? ', from' : ''}</dt><dd class="total">${money(total)}</dd></dl>`;

const sendText = seller => { const t = Cart.data.town, fee = t ? feeTo(seller, t) : DELIVERY[seller][0]; return fee === null ? `Not to ${esc(t)}` : (t ? '' : 'From ') + money(fee); };
const handChoice = (g, n) => `<fieldset class="choice"><legend>How will you get it?</legend>
  <label><input type="radio" name="hand${n}" data-seller="${esc(g.seller)}" value="delivery" ${g.hand === 'delivery' ? 'checked' : ''}><span>Delivery<small data-fee="${esc(g.seller)}">${sendText(g.seller)}</small></span></label>
  <label><input type="radio" name="hand${n}" data-seller="${esc(g.seller)}" value="collect" ${g.hand === 'collect' ? 'checked' : ''}><span>I collect it<small>Free</small></span></label></fieldset>`;

const addSamples = () => {
  const d = new Date(); do d.setDate(d.getDate() + 1); while (d.getDay() === 0);
  const date = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  Cart.add({key: 'L-5:120 × 120 × 40 cm', type: 'product', name: 'Square two-tier coffee table', option: '120 × 120 × 40 cm', price: 85000, stock: 3, seller: 'Sample Workshop', url: 'product.html?id=L-5', img: '../img/products/coffee-tables/coffee-table-square-two-tier-34-300.jpg'});
  Cart.add({key: `L-2:${date}:13:00`, type: 'service', name: 'Furniture assembly', price: 15000, stock: 1, seller: 'Sample Carpentry', url: 'service.html?id=L-2', img: '../img/products/kitchens/kitchen-cabinet-set-honey-wood-41-300.jpg', date, time: '13:00', end: '15:00', address: 'Sample Quarter, near the market, Mutengene', notes: ''});
};
const emptyCart = `<div class="empty"><h1 class="small">Your cart is empty</h1><p class="lead">Find a piece of furniture, or book a carpenter for a job at home.</p>
  <p class="acts"><a class="btn" href="search.html?type=product">Browse furniture</a><a class="btn quiet" href="search.html?type=service">Book a carpenter</a></p>
  <p class="note">Looking at the design? <button class="link" type="button" id="samples">Fill the cart with sample items</button></p></div>`;

Cart.load();
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
