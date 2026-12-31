// Sample accounts for the page designs, kept in this browser only. Needs shops.js and cart.js.
// Passwords are never stored or checked here, and no identity or bank details are asked for.
const VERIFY_HOURS = 24, RESET_HOURS = 1, MIN_PASSWORD = 10;
const SHOP_STATUS = {pending: 'Being checked', approved: 'Approved', rejected: 'Not approved', suspended: 'Suspended'};

const Account = {
  db: null,
  load() {
    try { this.db = JSON.parse(localStorage.getItem('fm-accounts-2')); } catch { /* start with the sample */ }
    this.db ||= {current: '', users: [{id: 'sample', name: 'Sample Buyer', email: 'buyer@example.com', phone: '+237 600 00 00 00', verified: true, addresses: [{label: 'Home', street: 'Sample Quarter, near the market', town: 'Mutengene', notes: ''}]}]};
    this.shops();
  },
  // A new seller starts with the towns they chose, and sets delivery and collection on shop-settings.html.
  shops() {
    for (const {shop} of this.db.users) if (shop?.name) {
      Shops.first[shop.name] = newShop(shop.town, {towns: shop.areas, jobs: shop.areas});
    }
  },
  save() { localStorage.setItem('fm-accounts-2', JSON.stringify(this.db)); },
  get user() { return this.db.users.find(u => u.id === this.db.current); },
  find(email) { return this.db.users.find(u => u.email.toLowerCase() === email.trim().toLowerCase()); },
  add(name, email) { const u = {id: `u${Date.now()}`, name: name.trim(), email: email.trim(), phone: '', verified: false, addresses: []}; this.db.users.push(u); this.save(); return u; },
  // The cart follows the buyer: what they chose before signing in is added to what their account already held.
  signIn(u) {
    this.db.current = u.id;
    for (const i of u.cart?.items || []) if (!Cart.data.items.some(x => x.key === i.key)) Cart.data.items.push(i);
    Cart.data.hand = {...u.cart?.hand, ...Cart.data.hand}; Cart.data.town ||= u.cart?.town || '';
    delete u.cart; Cart.save(); this.save();
  },
  signOut() { const u = this.user; if (!u) return; u.cart = Cart.data; this.db.current = ''; Cart.clear(); this.save(); },
  // Personal details are erased. The real system keeps financial records for the legal period.
  remove() { if (this.user?.shop?.name) Shops.forget(this.user.shop.name); this.db.users = this.db.users.filter(u => u.id !== this.db.current); this.db.current = ''; Cart.clear(); this.save(); },
  owns(order) { return !!order && !!this.user && (order.by || 'sample') === this.user.id; },
  shopOf(name) { return this.db.users.map(u => u.shop).find(s => s?.name === name); },
  // Only an approved seller's listings can be seen or bought (BR-01). The sample sellers are approved.
  sells(name) { const s = this.shopOf(name); return !s || s.status === 'approved'; }
};
Account.load();

const here = () => location.pathname.split('/').pop() + location.search + location.hash;
// Only pages of this site may be opened after signing in.
const safeNext = (n, other) => /^[a-z-]+\.html([?#].*)?$/.test(n || '') && !n.startsWith('sign-in') ? n : other;
if ($('me')) {
  $('me').textContent = Account.user ? 'Account' : 'Sign in';
  $('me').href = Account.user ? 'account.html' : `sign-in.html?next=${encodeURIComponent(here())}`;
}
if ('private' in document.body.dataset && !Account.user) {
  document.documentElement.hidden = true;
  location.replace(`sign-in.html?next=${encodeURIComponent(here())}`);
}
// A note on the seller pages while the seller cannot sell yet.
const shopNote = name => Account.sells(name) ? '' : `<p class="cash" style="margin-top:18px"><b>${SHOP_STATUS[Account.shopOf(name).status]}.</b> ${Account.shopOf(name).status === 'pending' ? 'You can prepare listings now, and send them once you are approved.' : 'Buyers cannot see your listings.'} <a href="sell.html" style="display:flex;align-items:center;min-height:44px;width:max-content">See the details</a></p>`;

// What is wrong with a new password, or nothing. The real system also refuses passwords known from leaks.
const weak = (p, about = []) => {
  const low = p.toLowerCase();
  if (p.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (new Set(low).size < 4 || /^(password|1234567890|qwertyuiop|furnituremarket)/.test(low)) return 'This password is too easy to guess. Try a few words together.';
  if (about.some(a => a.length > 3 && low === a.toLowerCase())) return 'Do not use your name or email as the password.';
  return '';
};
const passwordField = (id, label, kind, hint = '') => `<label for="${id}">${label}<span class="secret"><input class="field" id="${id}" name="${id}" type="password" autocomplete="${kind}-password" maxlength="128" required><button type="button" class="link" data-show="${id}" aria-pressed="false">Show</button></span>${hint ? `<span class="hint" style="display:block;margin-top:4px">${hint}</span>` : ''}</label>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-show]'); if (!b) return;
  const f = $(b.dataset.show), on = f.type === 'password';
  f.type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on);
});
const NO_REAL = 'This preview does not store or check passwords. Do not type one you really use.';
