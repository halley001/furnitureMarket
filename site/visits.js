// Counts visits (Vercel Web Analytics) and measures loading speed (Speed Insights), on the published site only.
// Both must be enabled in the Vercel dashboard.
if (!['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname)) {
  // Send only the page address, and which listing it shows. Order numbers and search words stay here.
  const clean = e => {
    const u = new URL(e.url), id = /\/(product|service)(\.html)?$/.test(u.pathname) && u.searchParams.get('id');
    return {...e, url: u.origin + u.pathname + (/^L-\d+$/.test(id) ? `?id=${id}` : '')};
  };
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
  window.si = window.si || function () { (window.siq = window.siq || []).push(arguments); };
  window.va('beforeSend', clean);
  window.si('beforeSend', clean);
  for (const part of ['insights', 'speed-insights']) {
    const s = document.createElement('script');
    s.src = `/_vercel/${part}/script.js`; s.defer = true;
    document.head.append(s);
  }
}
