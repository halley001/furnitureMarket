// The seller's side of the sample orders. Needs cart.js and orders.js.
const COMMISSION = 0.10;   // Example only; set by category (FR-64). Not charged on delivery or tax (BR-08).
// The samples, or the shop of whoever is signed in.
const seller = ['Sample Workshop', 'Sample Carpentry', 'Sample Joinery', 'Sample Beds', 'Sample Repairs', Account.user?.shop?.name].find(n => n && n === localStorage.getItem('fm-seller')) || 'Sample Workshop';
const earns = amount => Math.round(amount - amount / (1 + taxRate(seller)) * COMMISSION);
const canStart = i => i.type === 'service' && i.status === 'confirmed' && starts(i) - Date.now() < HOUR;
const mine = () => Orders.list.filter(o => o.seller === seller).flatMap(o => o.items.map((i, n) => ({o, i, n})));

// What the seller has to do next: group, one line, and when it is due.
function task(o, i) {
  const c = i.claim, by = t => ({by: t});
  switch (i.status) {
    case 'paid': return {group: 'now', text: 'Confirm or decline', ...by(confirmBy(i.hist.paid))};
    case 'confirmed':
      if (i.type === 'service') return isLate(i) ? {group: 'now', text: 'The booked time has passed. Finish the job here', late: true}
        : canStart(i) ? {group: 'now', text: 'Start the job', ...by(starts(i))} : {group: 'soon', text: `${dayText(i.date)}, ${i.time}`, ...by(starts(i))};
      return {group: 'now', text: i.kind === 'made' ? 'Start making it' : o.hand === 'delivery' ? 'Pack and send it' : 'Get it ready to collect', late: isLate(i), ...by(i.due)};
    case 'in_progress':
      if (i.type === 'service') return {group: 'now', text: 'Finish and add photos', late: isLate(i), ...by(ends(i))};
      return {group: isLate(i) ? 'now' : 'soon', text: o.hand === 'delivery' ? 'Deliver it' : 'Hand it over', late: isLate(i), ...by(i.due)};
    case 'fulfilled': return {group: 'wait', text: `You are paid on ${day(plus(i.hist.fulfilled, INSPECT_DAYS))} unless the buyer reports a problem`};
    case 'disputed':
      if (c.support) return {group: 'wait', text: 'A support agent is deciding'};
      if (c.agreed) return c.agreed.kind === 'return' ? {group: 'now', text: 'Refund the buyer when you have it back'} : {group: 'now', text: 'Put it right', ...by(c.agreed.by)};
      if (c.offer) return {group: 'wait', text: 'The buyer is thinking about your offer'};
      if (c.refused) return {group: 'wait', text: 'The buyer can ask support to decide'};
      return {group: 'now', text: 'Answer the problem', ...by(plus(c.at, ANSWER_DAYS))};
    default: return {group: 'done', text: ''};
  }
}
const sellerTag = (o, i) => {
  const t = task(o, i), late = t.late;
  const text = late ? 'Late' : {paid: 'New order', fulfilled: 'Waiting for the buyer', completed: 'Paid to you'}[i.status] || label(o, i);
  return `<span class="tag ${late || i.status === 'disputed' ? 'red' : t.group === 'now' ? 'act' : t.group === 'done' ? 'off' : ''}">${text}</span>`;
};

const Seller = {
  save(i, status) { if (status) Orders.move(i, status); Orders.save(); },
  confirm(i, date) { i.due = ts(date + 'T00:00'); this.save(i, 'confirmed'); },
  begin(i) { this.save(i, 'in_progress'); },
  deliver(i, proof) { i.proof = proof; this.save(i, 'fulfilled'); },
  finish(i, photos, note) { i.proof = {kind: 'photos', photos, note}; this.save(i, 'fulfilled'); },
  // Declining or cancelling always refunds the buyer in full (BR-12).
  cancel(i, reason) { i.refund = cost(i); i.why = `The seller cancelled: ${reason}`; this.save(i, 'cancelled'); },
  refund(i) { i.refund = cost(i); this.save(i, 'refunded'); },
  agree(i, text, by) { i.claim.agreed = {kind: ['return', 'full'].includes(i.claim.key) ? 'return' : 'fix', text, by: by && ts(by + 'T00:00'), at: Date.now()}; this.save(); },
  offer(i, amount, text) { i.claim.offer = {amount, text, at: Date.now()}; this.save(); },
  refuse(i, text) { i.claim.refused = {text, at: Date.now()}; this.save(); }
};
