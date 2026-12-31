// Sample listings for the seller pages and search, kept in this browser only. Needs cart.js and account.js, and reviews.js where ratings are shown; the seller pages also load orders.js and seller.js.
// States follow the listing state model in docs/02-requirements-model.md.
const KINDS = {ready_stock: 'In stock', made_to_order: 'Made to order', pre_owned: 'Second-hand'};
const CONDITIONS = {like_new: 'Like new', good: 'Good', fair: 'Fair, with signs of use', for_repair: 'Needs repair'};
const MATERIALS = ['Solid wood', 'Plywood', 'MDF or chipboard', 'Metal', 'Glass', 'Fabric or leather'];
const CATEGORIES = {
  product: ['Beds', 'Kids and bunk beds', 'Wardrobes', 'Dressers', 'Dining sets', 'Coffee tables', 'TV units', 'Kitchens', 'Shelves', 'Shoe racks', 'Doors'],
  service: ['Assembly', 'Door fitting', 'Furniture repair']
};
const AREAS = PLACES;   // Examples; the real area is drawn on a map.
const DURATIONS = {30: '30 minutes', 60: '1 hour', 90: '1.5 hours', 120: '2 hours', 180: '3 hours', 240: '4 hours', 480: 'A whole day'};
const MAX_PHOTOS = 10;

const sizeText = v => v.w && v.d && v.h ? `${v.w} × ${v.d} × ${v.h} cm` : '';
const versionName = v => (v.name || '').trim() || (v.w && v.d ? `${v.w} × ${v.d} cm` : '');
const priceText = d => {
  if (d.type === 'service') return d.price ? money(d.price) : 'No price yet';
  // A sold-out version's price is left out, unless everything is sold out.
  const left = d.versions.filter(v => canBuy(d, v)), p = (left.length ? left : d.versions).map(v => v.price).filter(Boolean);
  return p.length ? (new Set(p).size > 1 ? 'From ' : '') + money(Math.min(...p)) : 'No price yet';
};
const blank = type => type === 'service'
  ? {type, photos: [], title: '', category: '', text: '', included: '', excluded: '', price: '', minutes: '', areas: []}
  : {type, photos: [], title: '', category: '', text: '', kind: '', condition: '', materials: [], assembly: '', versions: [{}]};

const pageOf = l => `${l.data.type}.html?id=${l.id}`;
// Approved, not paused, and from an approved seller (BR-01).
const onSale = l => l.status === 'active' && Account.sells(l.seller);
const canBuy = (d, v) => d.kind === 'made_to_order' || v.stock > 0;
const optionText = v => [(v.name || '').trim(), sizeText(v)].filter(Boolean).join(', ');
const ratingText = l => { const t = ratingOf(l); return !t ? 'No reviews yet' : `Rated ${t.avg} of 5 (${t.n === 1 ? '1 review' : `${t.n} reviews`})`; };
// Sample photos also exist at full size and at 300 px.
const photo = (src, size) => src.replace(/^(\.\.\/img\/.*)-600\.jpg$/, `$1${size === 'full' ? '' : '-300'}.jpg`);
// The photos of a listing: one large, and buttons for the rest.
const gallery = d => `<img id="big" src="${esc(photo(d.photos[0].src, 'full'))}" alt="${esc(d.title)}">` + (d.photos.length > 1
  ? `<div class="thumbs">${d.photos.map((p, n) => `<button type="button" data-pic="${n}" aria-label="Photo ${n + 1} of ${d.photos.length}" aria-pressed="${!n}"><img src="${esc(p.src)}" width="72" height="72" alt=""></button>`).join('')}</div>` : '');
const wireGallery = (box, d) => box.addEventListener('click', e => {
  const b = e.target.closest('[data-pic]'); if (!b) return;
  $('big').src = photo(d.photos[+b.dataset.pic].src, 'full');
  box.querySelectorAll('[data-pic]').forEach(x => x.setAttribute('aria-pressed', x === b));
});
const moreFrom = l => {
  const list = Listings.list.filter(x => x.seller === l.seller && x.id !== l.id && onSale(x)).slice(0, 3);
  return list.length ? `<div class="group"><h2>More from this seller</h2><ul>${list.map(x => `<li><a class="job" href="${pageOf(x)}"><img src="${esc(x.data.photos[0].src)}" width="72" height="72" alt=""><div><strong>${esc(x.data.title)}</strong><p>${priceText(x.data)}</p></div></a></li>`).join('')}</ul></div>` : '';
};
// Shown when a listing is paused, unknown or not approved: buyers only see approved listings (BR-01).
const notForSale = type => `<div class="wrap empty"><h1 class="small">This is not for sale right now</h1><p class="lead">The seller may have paused it. If you have already ordered it, your order continues.</p><p class="acts"><a class="btn" href="search.html?type=${type}">${type === 'service' ? 'Find a carpenter' : 'See all furniture'}</a><a class="btn quiet" href="orders.html">Your orders</a></p></div>`;

// Everything still missing, as [step, message]. Used by each step and before sending.
function missing(d) {
  const m = [], need = (step, ok, text) => { if (!ok) m.push([step, text[0].toUpperCase() + text.slice(1)]); };
  need('photos', d.photos.length, 'Add at least one photo.');
  need('about', letters(d.title) >= 5, 'Write a name of at least 5 letters.');
  need('about', d.category, 'Choose a category.');
  if (d.type === 'product') {
    need('about', d.kind, 'Choose how you sell it.');
    need('about', d.kind !== 'pre_owned' || d.condition, 'Choose the condition.');
  }
  need('about', letters(d.text) >= 20, 'Describe it in at least 20 letters.');
  if (d.type === 'service') {
    need('about', d.included.trim(), 'Say what is included.');
    need('price', Number.isInteger(d.price) && d.price > 0, 'Enter a price in whole francs.');
    need('price', d.minutes > 0, 'Choose how long the job takes.');
    need('price', d.areas.length, 'Choose at least one area where you work.');
    return m;
  }
  const [v] = d.versions;
  need('size', v.w > 0 && v.d > 0 && v.h > 0, 'Enter the width, depth and height.');
  need('size', v.kg > 0, 'Enter the weight. A good guess is fine.');
  need('size', d.materials.length, 'Choose at least one material.');
  need('size', d.assembly, 'Say if the buyer has to put it together.');
  d.versions.forEach((x, n) => {
    const which = n ? `Version ${n + 1}: ` : '';
    if (n) need('price', x.w > 0 && x.d > 0 && x.h > 0 && x.kg > 0, `${which}enter the full size and weight.`);
    need('price', Number.isInteger(x.price) && x.price > 0, `${which}enter a price in whole francs.`);
    if (d.kind === 'made_to_order') need('price', Number.isInteger(x.lead) && x.lead > 0, `${which}enter how many days it takes to make.`);
    if (d.kind === 'ready_stock') need('price', Number.isInteger(x.stock) && x.stock >= 0, `${which}enter how many you have.`);
  });
  need('price', typeof seller === 'undefined' || canSend(seller) || canCollect(seller), 'Say how buyers get your furniture, in your shop settings.');
  const names = d.versions.map(x => versionName(x).toLowerCase());
  need('price', d.versions.length < 2 || new Set(names).size === names.length, 'Give each version a different name.');
  return m;
}

const Listings = {
  list: [],
  load() { try { this.list = JSON.parse(localStorage.getItem('fm-listings-3')) || sampleListings(); } catch { this.list = sampleListings(); } },
  // False when the browser has no room left, which only happens in this preview.
  save() { try { localStorage.setItem('fm-listings-3', JSON.stringify(this.list)); return true; } catch { return false; } },
  reset() { this.list = sampleListings(); this.save(); },
  // What any visitor may open.
  open(id, type) { return this.list.find(l => l.id === id && onSale(l) && l.data.type === type); },
  mine() { return this.list.filter(l => l.seller === seller && l.status !== 'archived'); },
  get(id) { return this.list.find(l => l.id === id && l.seller === seller); },
  create(type) {
    const l = {id: `L-${Math.max(0, ...this.list.map(x => +x.id.slice(2))) + 1}`, seller, status: 'draft', data: blank(type)};
    if (type === 'service') l.data.areas = PLACES.filter(p => Shops.of(seller).jobs.includes(p));
    this.list.unshift(l); this.save(); return l;
  },
  // A live or paused listing keeps showing the old version until the changes are saved.
  working(l) { return l.status === 'draft' ? l.data : l.pending ||= structuredClone(l.data); },
  finish(l) {
    if (missing(this.working(l)).length) return false;
    if (l.status === 'draft') { l.status = 'in_review'; delete l.reason; } else { l.data = l.pending; delete l.pending; }
    return this.save();
  },
  move(l, status, reason) { l.status = status; if (reason) l.reason = reason; else delete l.reason; this.save(); }
};

function sampleListings() {
  const pic = p => [{src: `../img/products/${p}-600.jpg`, alt: ''}];
  const item = (id, seller, status, photo, title, category, kind, text, versions, more = {}, extra = {}) =>
    ({id, seller, status, ...extra, data: {type: 'product', photos: pic(photo), title, category, kind, condition: '', assembly: 'no', materials: ['Solid wood'], text, versions, ...more}});
  const job = (id, seller, photo, title, category, text, included, excluded, price, minutes, areas, extra = {}) =>
    ({id, seller, status: 'active', ...extra, data: {type: 'service', photos: pic(photo), title, category, text, included, excluded, price, minutes, areas}});
  return [
    item('L-7', 'Sample Workshop', 'draft', 'beds/bed-upholstered-light-grey-panelled-51', 'Light grey bed with panelled headboard', 'Beds', 'ready_stock', 'A wide padded bed with a panelled headboard and a silver trim.', [{w: 190, d: 215, h: 130, kg: 85, price: 270000, stock: 2}], {materials: ['Plywood', 'Fabric or leather']}, {reason: 'Please say what the padded parts are covered with, so buyers know how to clean them.'}),
    item('L-5', 'Sample Workshop', 'active', 'coffee-tables/coffee-table-square-two-tier-34', 'Square two-tier coffee table', 'Coffee tables', 'ready_stock', 'A low table with a thick top and a second shelf for books and trays.', [{w: 120, d: 120, h: 40, kg: 38, price: 85000, stock: 3}, {w: 100, d: 100, h: 40, kg: 30, price: 70000, stock: 2}], {}),
    item('L-4', 'Sample Workshop', 'active', 'dining-sets/dining-set-dark-wood-eight-chairs-33', 'Dining table with eight chairs', 'Dining sets', 'made_to_order', 'A long table with eight high-backed chairs, stained dark and varnished.', [{w: 220, d: 100, h: 76, kg: 140, price: 450000, lead: 28}], {}),
    item('L-3', 'Sample Workshop', 'active', 'wardrobes/wardrobe-three-door-mirror-mahogany-38', 'Three-door wardrobe with mirror', 'Wardrobes', 'made_to_order', 'Hanging space on both sides, a mirror in the middle and three drawers below.', [{w: 150, d: 60, h: 210, kg: 95, price: 280000, lead: 30}], {materials: ['Solid wood', 'Glass']}),
    item('L-6', 'Sample Workshop', 'active', 'kids-and-bunk-beds/cot-bed-upholstered-wood-25', "Child's bed with padded ends", 'Kids and bunk beds', 'ready_stock', 'A sturdy bed for a small child, with soft padded ends and a slatted base.', [{w: 160, d: 80, h: 95, kg: 32, price: 110000, stock: 2}], {materials: ['Solid wood', 'Fabric or leather']}),
    item('L-1', 'Sample Workshop', 'paused', 'beds/bed-dark-mahogany-panelled-40', 'Panelled mahogany bed', 'Beds', 'made_to_order', 'A dark bed with a high panelled headboard and a matching foot end.', [{w: 180, d: 210, h: 130, kg: 110, price: 320000, lead: 35}], {}),
    item('L-8', 'Sample Joinery', 'active', 'beds/bed-solid-wood-with-nightstands-39', 'Wooden bed with two bedside tables', 'Beds', 'ready_stock', 'A wide panelled bed with a slatted base and two matching bedside tables.', [{w: 250, d: 210, h: 140, kg: 130, price: 250000, stock: 1}], {assembly: 'yes'}),
    item('L-9', 'Sample Joinery', 'active', 'kids-and-bunk-beds/bunk-bed-built-in-central-stairs-29', 'Built-in bunk beds with middle stairs', 'Kids and bunk beds', 'made_to_order', 'Four sleeping places on two sides, with drawers in the steps and under the beds.', [{w: 300, d: 200, h: 210, kg: 260, price: 650000, lead: 45}], {materials: ['Plywood', 'Solid wood'], assembly: 'yes'}),
    item('L-10', 'Sample Joinery', 'active', 'bar-shelves/bar-wall-shelf-diamond-wine-rack-9', 'Wall shelf with wine rack', 'Shelves', 'made_to_order', 'An open shelf for glasses and bottles, with three diamond racks in the middle.', [{w: 90, d: 25, h: 110, kg: 24, price: 60000, lead: 14}, {w: 120, d: 25, h: 140, kg: 33, price: 75000, lead: 14}], {materials: ['MDF or chipboard']}),
    item('L-11', 'Sample Joinery', 'active', 'kitchens/kitchen-wall-cabinets-glass-doors-13', 'Kitchen wall cabinets with glass doors', 'Kitchens', 'made_to_order', 'A row of wall cabinets with panelled doors, two of them with glass.', [{w: 240, d: 35, h: 70, kg: 60, price: 190000, lead: 21}], {materials: ['Solid wood', 'Glass']}),
    item('L-13', 'Sample Beds', 'active', 'beds/bed-upholstered-brown-velvet-48', 'Padded bed with bedside tables', 'Beds', 'made_to_order', 'A soft brown headboard and sides, with a bedside table with drawers.', [{w: 260, d: 215, h: 130, kg: 120, price: 310000, lead: 21}], {materials: ['Plywood', 'Fabric or leather'], assembly: 'yes'}),
    item('L-14', 'Sample Beds', 'active', 'beds/bed-upholstered-plum-velvet-54', 'Dark padded bed, second-hand', 'Beds', 'pre_owned', 'A large padded bed, used for one year. One small mark at the back.', [{w: 270, d: 215, h: 140, kg: 125, price: 150000, stock: 1}], {condition: 'good', materials: ['Plywood', 'Fabric or leather'], assembly: 'yes'}),
    job('L-2', 'Sample Carpentry', 'kitchens/kitchen-cabinet-set-honey-wood-41', 'Furniture assembly', 'Assembly', 'I put your furniture together where it will stand and check that it is level.', 'Assembly, levelling, basic tools and fixings, taking away the packaging', 'Electrical or plumbing work, missing parts', 15000, 120, COAST.slice()),
    job('L-12', 'Sample Repairs', 'kitchens/kitchen-cabinets-louvred-red-wood-43', 'Cupboard and room doors fitted', 'Door fitting', 'I hang a new door, or put right one that sticks or hangs crooked.', 'Hinges, screws and adjusting', 'The door itself, painting', 20000, 180, ['Kumba', 'Muyuka', 'Buea']),
    job('L-15', 'Sample Repairs', 'beds/bed-upholstered-silver-gold-trim-55', 'Bed slats and frame repair', 'Furniture repair', 'I replace broken slats and make a loose bed frame firm again.', 'Up to six new slats, screws and glue', 'New fabric or padding', 10000, 60, SOUTH_WEST.slice())
  ];
}
Listings.load();
