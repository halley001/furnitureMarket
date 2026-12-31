// What each seller decides about their shop: delivery prices, collection, towns and working hours (FR-14, FR-51).
// Samples, kept in this browser only. Loaded before cart.js. A seller changes them on shop-settings.html.

// Main towns. The real site also knows quarters and villages.
const COAST = ['Mutengene', 'Tiko', 'Buea', 'Limbe'];
const SOUTH_WEST = [...COAST, 'Muyuka', 'Kumba', 'Mamfe'];
const PLACES = [...SOUTH_WEST, 'Douala', 'Yaoundé', 'Bamenda', 'Bafoussam'];
const OTHER = 'other towns';   // towns that are not in the list
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const plain = s => s.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const placeOf = town => PLACES.find(p => plain(p) === plain(town));

// Prices are by zone: near the seller, the rest of the South West Region, the rest of Cameroon.
const zoneOf = (home, p) => p === home || (COAST.includes(p) && COAST.includes(home)) ? 0 : SOUTH_WEST.includes(p) ? 1 : 2;
const zoneTowns = (home, z) => [...PLACES, OTHER].filter(p => zoneOf(home, p) === z);
const zoneName = (home, z) => z === 2 ? 'The rest of Cameroon' : z === 1 ? (SOUTH_WEST.includes(home) ? 'The rest of the South West Region' : 'The South West Region') : zoneTowns(home, 0).length > 1 ? `Near ${home}` : `In ${home}`;

const usual = () => [...Array.from({length: 6}, () => ['08:00', '17:00']), null];   // Monday first; null: closed
const everywhere = [...PLACES, OTHER];
// fees: the price for each zone, or null. towns: where they deliver. at: where buyers collect. jobs: where they work. off: days closed.
const newShop = (town, more) => ({town, fees: [null, null, null], towns: [], pickup: false, at: '', jobs: [], days: usual(), off: [], ...more});
const Shops = {
  first: {
    'Sample Workshop': newShop('Mutengene', {fees: [5000, 15000, 40000], towns: everywhere, pickup: true, at: 'Sample Street, behind the filling station'}),
    'Sample Joinery': newShop('Buea', {fees: [4000, 12000, null], towns: SOUTH_WEST, pickup: true, at: 'Sample Road, opposite the school'}),
    'Sample Beds': newShop('Limbe', {fees: [6000, 18000, 45000], towns: everywhere, pickup: true, at: 'Sample Avenue, next to the pharmacy'}),
    'Sample Carpentry': newShop('Mutengene', {jobs: COAST}),
    'Sample Repairs': newShop('Kumba', {jobs: SOUTH_WEST})
  },
  saved: {},
  load() { try { this.saved = JSON.parse(localStorage.getItem('fm-shops')) || {}; } catch { this.saved = {}; } },
  of(name) { return this.saved[name] || this.first[name] || newShop(''); },
  save(name, shop) { this.saved[name] = shop; localStorage.setItem('fm-shops', JSON.stringify(this.saved)); },
  reset(name) { delete this.saved[name]; localStorage.setItem('fm-shops', JSON.stringify(this.saved)); },
  forget(name) { delete this.first[name]; this.reset(name); }
};
Shops.load();
const homeOf = seller => Shops.of(seller).town;

// What delivery to this town costs, or null when the seller does not go there. 0: free.
const feeTo = (seller, town) => { const s = Shops.of(seller), p = placeOf(town) || OTHER; return s.towns.includes(p) ? s.fees[zoneOf(s.town, p)] : null; };
const delivers = (seller, town) => feeTo(seller, town) !== null;
const reached = s => everywhere.filter(p => s.towns.includes(p) && s.fees[zoneOf(s.town, p)] !== null);
const canSend = seller => reached(Shops.of(seller)).length > 0;
const canCollect = seller => Shops.of(seller).pickup;
const lowestFee = seller => Math.min(...reached(Shops.of(seller)).map(p => feeTo(seller, p)));
const unknownTown = town => `We do not know \u201c${town}\u201d yet. Check the spelling, or choose the nearest town from the list.`;
const areasText = list => PLACES.every(p => list.includes(p)) ? 'all of Cameroon' : list.length === SOUTH_WEST.length && SOUTH_WEST.every(p => list.includes(p)) ? 'the South West Region' : list.join(', ').replace(/, ([^,]*)$/, ' and $1');
// Follows "Delivery costs". Only for a seller who delivers.
const deliveryText = seller => {
  const s = Shops.of(seller), to = reached(s), all = z => zoneTowns(s.town, z).every(p => to.includes(p)), [near, region, country] = s.fees;
  if (SOUTH_WEST.includes(s.town) && all(0) && all(1) && (all(2) || !to.some(p => zoneOf(s.town, p) === 2)))
    return `${money(near)} near ${s.town}, ${money(region)} in the rest of the South West Region` + (all(2) ? ` and ${money(country)} elsewhere in Cameroon` : '');
  return [...new Set(to.map(p => feeTo(seller, p)))].sort((a, b) => a - b).map(f => `${money(f)} to ${areasText(to.filter(p => feeTo(seller, p) === f))}`).join('; ');
};

// Working hours. A date is written 2027-01-04 and a time 08:00, always Cameroon time.
const minutesOf = t => +t.slice(0, 2) * 60 + +t.slice(3), timeOf = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const hoursOn = (s, date) => s.off.some(x => x.from <= date && date <= x.to) ? null : s.days[(new Date(`${date}T12:00`).getDay() + 6) % 7];
const isOpen = (s, date, from, to) => { const h = hoursOn(s, date); return !!h && h[0] <= from && to <= h[1]; };
// The times a job of this length can start: one after the other, from opening time.
const startsOn = (s, date, minutes) => {
  const h = hoursOn(s, date), list = []; if (!h) return list;
  for (let m = minutesOf(h[0]); m + minutes <= minutesOf(h[1]); m += Math.max(60, Math.ceil(minutes / 60) * 60)) list.push(timeOf(m));
  return list;
};
// One line for each run of days with the same hours.
const hoursLines = s => {
  const runs = [];
  s.days.forEach((h, n) => { const last = runs.at(-1); if (!h) return; if (last && last.to === n - 1 && String(last.h) === String(h)) last.to = n; else runs.push({from: n, to: n, h}); });
  return runs.map(r => `${r.from === r.to ? WEEK[r.from] : `${WEEK[r.from]} ${r.to - r.from > 1 ? 'to' : 'and'} ${WEEK[r.to]}`}, ${r.h[0]} to ${r.h[1]}`);
};
const hoursList = seller => `<ul class="hours">${hoursLines(Shops.of(seller)).map(x => `<li>${x}</li>`).join('')}</ul>`;

// Every field with list="towns" suggests the towns.
document.body.insertAdjacentHTML('beforeend', `<datalist id="towns">${PLACES.map(p => `<option>${p}</option>`).join('')}</datalist>`);
