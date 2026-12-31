// English, French and Chinese. The pages are written in English; lang-fr.js and lang-zh.js hold each text
// in the other language, and this file swaps it in as the page is drawn. Loaded in the head, before every other script.
// In the real site each text has a key and the server sends the page in the right language.
const LANGS = {en: ['English', 'en', 'en-GB'], fr: ['Français', 'fr', 'fr-FR'], zh: ['中文', 'zh-Hans', 'zh-CN']};   // name, code for the page, dates
const LANG = (() => {
  let saved = ''; try { saved = localStorage.getItem('fm-lang'); } catch { /* use the browser's language */ }
  const first = (navigator.language || '').slice(0, 2).toLowerCase();
  return saved in LANGS ? saved : first in LANGS ? first : 'en';
})();
const LOCALE = LANGS[LANG][2];
document.documentElement.lang = LANGS[LANG][1];
// How long a text is. A Chinese character says about as much as two letters.
const letters = t => t.trim().length + (t.match(/\p{Script=Han}/gu) || []).length;
let tr = s => s;           // the text in the language of the page

function startLanguage(list) {
  const zh = LANG === 'zh', gap = zh ? '' : ' ';
  const tidy = s => s.replace(/[ \n\t\u00a0]+/g, ' ').replace(/\u2019/g, "'").trim();
  const exact = new Map(), shapes = [], done = new Map();
  for (const [en, to] of Object.entries(list)) {
    if (!en.includes('{}')) { exact.set(tidy(en), to); continue; }
    const parts = tidy(en).split('{}');
    shapes.push({re: new RegExp(`^${parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`, 's'), to, size: parts.join('').length, long: /[.?!] \S/.test(en), colon: en.includes(': ')});
  }
  shapes.sort((a, b) => b.size - a.size);
  const cap = s => s[0].toUpperCase() + s.slice(1), low = s => s[0].toLowerCase() + s.slice(1);
  const word = s => exact.get(s) ?? (exact.has(cap(s)) ? low(exact.get(cap(s))) : exact.has(low(s)) ? cap(exact.get(low(s))) : undefined);
  // Short shapes such as "{} and {}" also fit what people type, so they need values this file knows.
  const known = v => /\d/.test(v) || find(v) !== undefined || (typeof PLACES !== 'undefined' && PLACES.includes(v));
  const shape = (s, long) => {
    for (const x of shapes) {
      if (long && !x.long) continue;
      const m = s.match(x.re); if (!m) continue;
      if (x.size <= 6 && !(x.colon ? known(m[1]) : m.slice(1).every(known))) continue;
      let n = 0; return x.to.replace(/\{(\d?)\}/g, (_, d) => { const v = m[d || ++n]; return find(v) ?? v; });
    }
  };
  // Returns undefined when there is no translation of this text.
  function find(s) {
    s = tidy(s); if (!/\p{L}{2}/u.test(s)) return undefined;
    if (/^[\d,]+ FCFA$/.test(s)) return zh ? s : s.replace(/,/g, '\u202f');   // a price written in the page
    const whole = word(s); if (whole !== undefined) return whole;
    const sentences = s.split(/(?<=[.?!]) (?=\S)/);
    if (sentences.length > 1) {
      const all = shape(s, true); if (all !== undefined) return all;
      const each = sentences.map(find); if (each.some(x => x !== undefined)) return each.map((x, i) => x ?? sentences[i]).join(gap);
    }
    const one = shape(s, false); if (one !== undefined) return one;
    const items = s.split(', ');
    if (items.length > 1) { const each = items.map(find); if (each.some(x => x !== undefined)) return each.map((x, i) => x ?? items[i]).join(zh ? '，' : ', '); }
    if (/[.,]$/.test(s)) { const x = find(s.slice(0, -1)); if (x !== undefined) return x + (zh ? {'.': '。', ',': '，'}[s.at(-1)] : s.at(-1)); }
  }
  tr = s => {
    if (!s) return s;
    if (!done.has(s)) {
      let x = find(s); if (zh) x = x?.replace(/(\p{Script=Han})([A-Za-z])/gu, '$1 $2').replace(/([A-Za-z])(\p{Script=Han})/gu, '$1 $2').replace(/(\p{Script=Han}) +(?=\p{Script=Han})/gu, '$1');
      else x = (x ?? s).replace(/(\d)\.(\d)(?= sur 5| ou plus)/g, '$1,$2').replace(/(^|\s)1 (?=(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)(?!\p{L}))/gu, '$11er ');
      if (x === s) x = undefined;
      done.set(s, x === undefined ? s : s.match(/^\s*/)[0] + x.replace(/ FCFA/g, '\u00a0FCFA') + s.match(/\s*$/)[0]);
    }
    return done.get(s);
  };
  tr.missed = () => [...done].filter(([a, b]) => a === b).map(([a]) => a.trim());   // for checking that nothing was forgotten
  const ATTRS = ['placeholder', 'aria-label', 'alt', 'title'], mine = new WeakMap();
  const text = n => {
    const p = n.parentNode; if (!p || ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(p.nodeName) || p.closest('[data-typed]') || mine.get(n) === n.data) return;   // what people typed stays as typed
    const x = tr(n.data); if (x === n.data) return;
    if (p.nodeName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.text);   // the value stays English
    mine.set(n, x); n.data = x;
  };
  const attrs = e => { for (const a of e.nodeName === 'META' ? ['content'] : ATTRS) { const v = e.getAttribute(a); if (v && mine.get(e)?.[a] !== v) { const x = tr(v); if (x !== v) { mine.set(e, {...mine.get(e), [a]: x}); e.setAttribute(a, x); } } } };
  const walk = n => {
    if (n.nodeType === 3) return text(n);
    if (n.nodeType !== 1) return;
    attrs(n); for (const c of [...n.childNodes]) walk(c);
  };
  new MutationObserver(list => { for (const m of list) if (m.type === 'childList') m.addedNodes.forEach(walk); else if (m.type === 'characterData') text(m.target); else attrs(m.target); })
    .observe(document.documentElement, {childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS});
  walk(document.documentElement);
}
if (LANG !== 'en') document.write(`<script src="lang-${LANG}.js"></` + 'script>');

// The choice of language. The page is loaded again, so what was typed is kept for it, except passwords.
document.addEventListener('DOMContentLoaded', () => {
  const pick = document.createElement('select');
  const fields = () => [...document.querySelectorAll('input[id],textarea[id],select[id]')].filter(f => !['password', 'radio', 'checkbox', 'file', 'hidden'].includes(f.type));
  pick.className = 'lang'; pick.setAttribute('aria-label', 'Language, Langue, 语言');
  for (const [k, [name, code]] of Object.entries(LANGS)) { const o = new Option(name, k, k === LANG, k === LANG); o.lang = code; pick.append(o); }
  pick.onchange = () => {
    localStorage.setItem('fm-lang', pick.value);
    sessionStorage.setItem('fm-typed', JSON.stringify({at: location.href, list: fields().map(f => [f.id, f.value])}));
    location.reload();
  };
  document.querySelector('header .wrap')?.append(pick);
  const kept = JSON.parse(sessionStorage.getItem('fm-typed') || 'null'); sessionStorage.removeItem('fm-typed');
  if (kept?.at === location.href) for (const [id, v] of kept.list) {
    const f = document.getElementById(id); if (!f || f.value === v) continue;
    f.value = v; for (const e of ['input', 'change']) f.dispatchEvent(new Event(e, {bubbles: true}));
  }
});
