// Proactive activity pop-ups: something happened in the shop + what to do about it.
// Data comes from the shop_activity tool (demo data until Etsy stats are connected).
const ICONS = {
  eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  cart: '<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
  bag: '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tool = (name, args = {}) => fetch(`/api/tools/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(args) })
  .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; });

export function startActivity({ firstDelay = 5000, every = 12000, max = 2 } = {}) {
  if (document.getElementById('act-stack')) return;
  const box = document.createElement('div');
  box.id = 'act-stack'; box.className = 'act-stack'; box.setAttribute('aria-live', 'polite');
  document.body.appendChild(box);
  let queue = [];
  let paused = false;
  box.addEventListener('mouseenter', () => { paused = true; });
  box.addEventListener('mouseleave', () => { paused = false; });

  async function next() {
    if (paused || document.hidden) return;
    if (!queue.length) queue = (await tool('shop_activity', { count: 6 }).catch(() => ({ events: [] }))).events || [];
    const e = queue.shift();
    if (!e) return;
    const card = document.createElement('div');
    card.className = `act act-${e.type}`;
    card.innerHTML = `
      <div class="act-top"><span class="act-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[e.icon] || ''}</svg></span>
        <div class="act-txt"><b>${esc(e.headline)}</b><small>${esc(e.detail)}</small></div>
        ${e.image ? `<img src="${esc(e.image)}" alt="">` : ''}
        <button class="act-x" aria-label="Dismiss">×</button></div>
      <p class="act-rec"><span>Suggestion</span>${esc(e.recommendation)}</p>
      <div class="act-foot">${e.action ? `<button class="act-do">${esc(e.action.label)}</button>` : ''}<em>Demo data</em></div>`;
    const close = () => { card.classList.add('out'); setTimeout(() => card.remove(), 250); };
    card.querySelector('.act-x').onclick = close;
    const doBtn = card.querySelector('.act-do');
    if (doBtn) doBtn.onclick = async () => {
      if (e.action.href) { location.href = e.action.href; close(); return; }
      doBtn.disabled = true; doBtn.textContent = 'Working…';
      try { await tool(e.action.tool, e.action.args); doBtn.textContent = 'Done ✓'; setTimeout(close, 1400); }
      catch (err) { doBtn.textContent = 'Failed'; doBtn.title = err.message; }
    };
    box.prepend(card);
    while (box.children.length > max) box.lastElementChild.remove();
  }
  setTimeout(() => { next(); setInterval(next, every); }, firstDelay);
}
