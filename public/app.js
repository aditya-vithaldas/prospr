import { startActivity } from './activity.js';
// Store Manager UI. Every action calls the same tools agents use over MCP: POST /api/tools/<name>.
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PLAT = { etsy: 'Etsy' }; // live marketplaces
const SOON = { ebay: 'eBay', amazon: 'Amazon' };
const soonChips = () => Object.values(SOON).map((n) => `<span class="chip soon">${n} · Coming soon</span>`).join('');
const soonTabs = () => Object.values(SOON).map((n) => `<button role="tab" class="soon" disabled aria-disabled="true">${n} <span class="small">Coming soon</span></button>`).join('');
const STATUS = { on_track: 'On track', needs_work: 'Needs work', blocked: 'Blocked' };
const SEV = { blocker: 'Blocker', major: 'Major', minor: 'Minor' };
let state = {};
let ui = { filter: 'all', productTab: 'etsy', platform: 'etsy' };

async function api(path, body, method) {
  const res = await fetch(path, { method: method || (body !== undefined ? 'POST' : 'GET'), headers: { 'content-type': 'application/json' }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `${res.status}`);
  return data;
}
const tool = (name, args = {}) => api(`/api/tools/${name}`, args);

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 3200); }
async function act(btn, fn, done) {
  if (btn) btn.disabled = true;
  try { const r = await fn(); if (done) toast(typeof done === 'function' ? done(r) : done); await refreshMeta(); route(); return r; }
  catch (e) { toast(e.message); } finally { if (btn) btn.disabled = false; }
}

// ---------- routing ----------
const views = { home, onboard, catalog, product, platforms, orders, principles, mcp };
function route() {
  const [name, arg] = (location.hash.slice(1) || '').split('/');
  if (!state.onboarded) { location.replace('/onboard.html'); return; } // first run: full-screen onboarding, no menu
  const v = views[name] ? name : 'home';
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === (v === 'product' ? 'catalog' : v)));
  views[v](decodeURIComponent(arg || '')).catch((e) => { $('#work').innerHTML = `<div class="card">${esc(e.message)}</div>`; });
}
window.addEventListener('hashchange', route);

async function refreshMeta() {
  state = await api('/api/state');
  $('#nav-cat').textContent = state.counts.products || '';
  const open = state.counts.orders;
  $('#nav-ord').textContent = open || '';
  const i = state.integrations;
  $('#nav-foot').innerHTML = `${state.connected ? `Connected: ${esc(state.connected.shopName || state.connected.ref || state.connected.type)}<br>` : ''}Agent: ${i.claude ? 'Claude' : 'rules only'}<br>Storage: ${i.store === 'mongodb' ? 'MongoDB' : 'local file'}`;
  { const ps = state.ui?.panels || []; $('#nav-plugins').innerHTML = ps.length ? '<div class="nav-section">Extensions</div>' + ps.map((p) => `<a href="#" data-panel="${esc(p.id)}">${esc(p.title)}</a>`).join('') : ''; }
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-panel]');
  if (!a) return;
  e.preventDefault();
  openPanel(a.dataset.panel, a.dataset.query || '');
});
function openPanel(id, query) {
  const p = state.ui.panels.find((x) => x.id === id);
  if (!p) return;
  $('#panel-title').textContent = p.title;
  $('#panel-frame').src = p.url + (query ? (p.url.includes('?') ? '&' : '?') + query : '');
  $('#rail-agent').hidden = true; $('#rail-panel').hidden = false;
}
$('#panel-close').onclick = () => { $('#rail-agent').hidden = false; $('#rail-panel').hidden = true; $('#panel-frame').src = 'about:blank'; };
const pluginActions = (where, query) => (state.ui?.actions || []).filter((a) => a.where === where).map((a) => `<button class="btn sm outline" data-panel="${esc(a.panel)}" data-query="${esc(query)}">${esc(a.label)}</button>`).join('');

// ---------- Onboard ----------
async function onboard() {
  const s = state;
  const step = !s.steps.connect ? 1 : !s.steps.import ? 2 : !s.steps.review ? 3 : 4;
  const st = (n, label) => `<div class="step ${step > n ? 'done' : step === n ? 'now' : ''}"><b>${step > n ? '✓' : n}</b>${label}</div>`;
  $('#work').innerHTML = `
    <div class="page-head"><img src="/illustrations/folder.png" alt=""><div><h1>Onboard your store</h1><p class="muted" style="margin:4px 0 0">Bring your products in, let the agent check them against the standard, then fix what it finds in one click.</p></div></div>
    <div class="steps">${st(1, 'Connect')}${st(2, 'Import')}${st(3, 'Review')}</div>
    <section class="stack">
      <h2>1 · Connect where your products are</h2>
      <div class="grid3">
        <div class="card stack">
          <h3>Etsy shop</h3>
          <p class="muted small" style="margin:0">Reads your active listings and open orders. Nothing is changed on Etsy until you press Publish.</p>
          ${s.integrations.etsyLive ? '<a class="btn primary" href="/auth/etsy" style="display:inline-flex;align-items:center;justify-content:center;text-decoration:none">Connect Etsy</a>' : '<p class="small muted" style="margin:0">Live Etsy needs ETSY_KEYSTRING in .env.</p>'}
          <button class="btn ${s.integrations.etsyLive ? '' : 'primary'}" id="demo">Use the demo shop</button>
        </div>
        <form class="card stack" id="f-url">
          <h3>A web page</h3>
          <label for="url">Product or shop page</label>
          <input id="url" type="text" placeholder="https://yourshop.com/products/tee" required>
          <button class="btn outline">Import from page</button>
        </form>
        <form class="card stack" id="f-folder">
          <h3>A local folder</h3>
          <label for="folder">Folder with catalog.json, or one folder per product</label>
          <input id="folder" type="text" placeholder="~/shop/products" required>
          <button class="btn outline">Import folder</button>
        </form>
      </div>
    </section>
    <section class="stack">
      <h2>2 · Import</h2>
      <div class="card row between"><span>${s.counts.products ? `<strong>${s.counts.products}</strong> products in your catalog.` : 'No products yet.'} ${s.connected?.mode ? `Etsy ${esc(s.connected.mode)} shop connected.` : ''}</span>
      <button class="btn ${step === 2 ? 'primary' : ''}" id="imp-etsy" ${s.connected?.mode ? '' : 'disabled'}>Import from Etsy</button></div>
      ${s.connected?.mode === 'live' ? `<div class="card row between"><span>Try the API safely: save your best-scoring product to ${esc(s.connected.shopName || 'your shop')} as a <strong>draft</strong>. Drafts aren't published or visible to buyers.</span><button class="btn" id="etsy-draft">Save sample draft on Etsy</button></div>` : ''}
    </section>
    <section class="stack">
      <h2>3 · Review with the agent</h2>
      <div class="card row between"><span>${s.counts.reviewed}/${s.counts.products} reviewed against <a href="#principles">the principles</a>${s.integrations.claude ? '' : ' (rule checks only; add a Claude key for photo and copy review)'}.</span>
      <span class="row"><button class="btn ${step === 3 ? 'primary' : ''}" id="rev" ${s.counts.products ? '' : 'disabled'}>Review all</button>${step === 4 ? '<a class="btn primary" href="#catalog" style="display:inline-flex;align-items:center;text-decoration:none">Go to catalog</a>' : ''}</span></div>
    </section>`;
  $('#demo').onclick = (e) => act(e.target, () => api('/api/connect/demo', {}), 'Demo shop connected');
  $('#imp-etsy').onclick = (e) => act(e.target, () => tool('import_catalog', { source: 'etsy' }), (r) => `Imported ${r.imported} products`);
  $('#f-url').onsubmit = (e) => { e.preventDefault(); act(e.submitter, () => tool('import_catalog', { source: 'url', ref: $('#url').value }), (r) => `Imported ${r.imported} products`); };
  $('#f-folder').onsubmit = (e) => { e.preventDefault(); act(e.submitter, () => tool('import_catalog', { source: 'folder', ref: $('#folder').value }), (r) => `Imported ${r.imported} products`); };
  $('#etsy-draft') && ($('#etsy-draft').onclick = (e) => act(e.target, () => tool('etsy_create_sample_draft', {}), (r) => `Saved "${r.title}" as an Etsy draft (listing ${r.listingId}); open it in Shop Manager to review`));
  $('#rev').onclick = (e) => act(e.target, () => tool('review_all', { onlyUnreviewed: false }), 'The agent is reviewing; follow along on the right');
}

// ---------- Dashboard: signals, sales chart, views chart, 2-3 recommendations ----------
const fmtDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
function signalTile(label, value, change, href) {
  const up = change >= 0;
  return `<a class="dash-stat" href="${href}"><span>${label}</span><b>${value}</b><em class="${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(change)}% vs last week</em></a>`;
}
/** One-series SVG chart. kind 'bar' or 'line'. Hover: per-bar tooltip, or crosshair for the line. */
function miniChart(el, days, key, kind, fmt) {
  const W = 560, H = 200, L = 40, R = 10, T = 12, B = 26, pw = W - L - R, ph = H - T - B;
  const max = Math.max(1, ...days.map((d) => d[key]));
  const step = Math.pow(10, Math.floor(Math.log10(max))); const top = Math.ceil(max / step) * step;
  const y = (v) => T + ph - (v / top) * ph;
  const xw = pw / days.length;
  const x = (i) => L + xw * i + xw / 2;
  const ticks = [0, top / 2, top];
  let marks = '';
  if (kind === 'bar') {
    const bw = Math.max(2, xw * 0.68);
    marks = days.map((d, i) => { const h = Math.max(d[key] ? 1 : 0, T + ph - y(d[key])); const x0 = L + xw * i + (xw - bw) / 2, y0 = T + ph - h, r = Math.min(4, bw / 2, h);
      return `<path data-i="${i}" class="bar" d="M${x0},${T + ph}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${T + ph}Z"/>`; }).join('');
  } else {
    const pts = days.map((d, i) => `${x(i)},${y(d[key])}`).join(' ');
    marks = `<polygon class="area" points="${x(0)},${T + ph} ${pts} ${x(days.length - 1)},${T + ph}"/><polyline class="line" points="${pts}"/><line class="cross" y1="${T}" y2="${T + ph}" x1="-10" x2="-10"/><circle class="dot" r="4" cx="-10" cy="-10"/>`;
  }
  const lab = [0, Math.floor(days.length / 2), days.length - 1];
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(key)} per day, last ${days.length} days">
    ${ticks.map((t) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${fmt(t)}</text>`).join('')}
    ${marks}
    ${lab.map((i) => `<text class="ax" x="${x(i)}" y="${H - 6}" text-anchor="middle">${fmtDay(days[i].date)}</text>`).join('')}
    <rect class="hit" x="${L}" y="${T}" width="${pw}" height="${ph}" fill="transparent"/></svg><div class="tip" hidden></div>`;
  const svg = el.querySelector('svg'), tip = el.querySelector('.tip');
  const show = (i) => {
    const d = days[i]; if (!d) return;
    tip.replaceChildren(Object.assign(document.createElement('b'), { textContent: fmt(d[key]) }), Object.assign(document.createElement('span'), { textContent: ` ${fmtDay(d.date)}` }));
    tip.hidden = false; tip.style.left = `${(x(i) / W) * 100}%`;
    svg.querySelectorAll('.bar').forEach((b) => b.classList.toggle('on', +b.dataset.i === i));
    const c = svg.querySelector('.cross'); if (c) { c.setAttribute('x1', x(i)); c.setAttribute('x2', x(i)); const dt = svg.querySelector('.dot'); dt.setAttribute('cx', x(i)); dt.setAttribute('cy', y(d[key])); }
  };
  svg.addEventListener('pointermove', (e) => { const r = svg.getBoundingClientRect(); show(Math.min(days.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width * W - L) / xw)))); });
  svg.addEventListener('pointerleave', () => { tip.hidden = true; svg.querySelectorAll('.bar.on').forEach((b) => b.classList.remove('on')); const c = svg.querySelector('.cross'); if (c) { c.setAttribute('x1', -10); c.setAttribute('x2', -10); svg.querySelector('.dot').setAttribute('cx', -10); } });
}
async function home() {
  const [stats, recs] = await Promise.all([tool('shop_stats', {}), tool('recommendations', {}).catch(() => [])]);
  const euro = (v) => `€${Math.round(v).toLocaleString()}`;
  const sample = stats.sample ? '<span class="chip sample">Sample data</span>' : '';
  $('#work').innerHTML = `
    <div class="row between"><h1>Your shop this week</h1>${sample}</div>
    <div class="dash-stats">
      ${signalTile('Views', stats.week.views.toLocaleString(), stats.change.views, '#catalog')}
      ${signalTile('Favourites', stats.week.favorites, stats.change.favorites, '#catalog')}
      ${signalTile('Orders', stats.week.orders, stats.change.orders, '#orders')}
      ${signalTile('Sales', euro(stats.week.revenue), stats.change.revenue, '#orders')}
    </div>
    <div class="dash-cols">
      <section class="card"><div class="row between"><h2>Sales per day</h2><span class="small muted">last 30 days</span></div><div class="chart" id="ch-sales"></div></section>
      <section class="card"><div class="row between"><h2>Views per day</h2><span class="small muted">last 30 days</span></div><div class="chart" id="ch-views"></div></section>
    </div>
    <section class="card stack"><h2>Recommended</h2>
      ${recs.length ? recs.map((r) => `<div class="dash-rec" data-rec="${esc(r.id)}"><div><b>${esc(r.title)}</b><span class="small muted">${esc(r.why)}</span></div>
        <div class="row">${r.approve.href ? `<a class="btn sm primary" href="${esc(r.approve.href)}">${esc(r.approve.label)}</a>` : `<button class="btn sm primary" data-approve="${esc(r.id)}">${esc(r.approve.label)}</button>`}<button class="btn sm ghost" data-dismiss-rec="${esc(r.id)}">Dismiss</button></div></div>`).join('') : '<p class="muted">Nothing to do right now.</p>'}
    </section>`;
  miniChart($('#ch-sales'), stats.days, 'revenue', 'bar', euro);
  miniChart($('#ch-views'), stats.days, 'views', 'line', (v) => Math.round(v).toLocaleString());
  const byId = Object.fromEntries(recs.map((r) => [r.id, r]));
  document.querySelectorAll('[data-approve]').forEach((b) => (b.onclick = () => { const r = byId[b.dataset.approve]; act(b, () => tool(r.approve.tool, r.approve.args), 'Done'); }));
  document.querySelectorAll('[data-dismiss-rec]').forEach((b) => (b.onclick = () => act(b, () => tool('dismiss_recommendation', { id: b.dataset.dismissRec }), 'Dismissed')));
}

// ---------- Catalog ----------
function dots(p) {
  return `<span class="dots">${Object.entries(PLAT).map(([id, n]) => {
    const x = p.platforms?.[id];
    const cls = !x ? '' : x.blocked ? 'no' : x.score >= 80 ? 'ready' : 'work';
    return `<span class="dot ${cls}" title="${n}: ${x ? (x.blocked ? 'blocked' : `${x.score}/100`) : '?'}">${n[0]}${id === 'ebay' ? 'B' : ''}</span>`;
  }).join('')}</span>`;
}
const img = (src, alt) => (src ? `<img class="thumb" src="${esc(src)}" alt="${esc(alt)}" loading="lazy" onerror="this.outerHTML='<div class=&quot;thumb empty&quot;>No photo</div>'">` : '<div class="thumb empty">No photo</div>');

async function catalog() {
  const list = await tool('list_products', {});
  if (!list.length) { $('#work').innerHTML = '<div class="empty-state"><img src="/illustrations/hero.png" alt=""><h2>No products yet</h2><p><a href="/onboard.html">Set up your store</a> to import them.</p></div>'; return; }
  const n = (s) => list.filter((p) => p.status === s).length;
  const shown = ui.filter === 'all' ? list : list.filter((p) => p.status === ui.filter);
  $('#work').innerHTML = `
    <div class="row between"><div class="page-head"><img src="/illustrations/details.png" alt=""><div><h1>Catalog</h1><p class="muted" style="margin:4px 0 0">${list.length} products · ${n('on_track')} on track · ${n('needs_work')} need work · ${n('blocked')} blocked</p></div></div>
    <div class="row"><a class="btn outline" href="/onboard.html">Add products</a><button class="btn primary" id="rev">Review all with the agent</button></div></div>
    <div class="filters" role="group" aria-label="Filter">${[['all', 'All'], ['blocked', 'Blocked'], ['needs_work', 'Needs work'], ['on_track', 'On track']].map(([k, l]) => `<button class="${ui.filter === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <div class="grid">${shown.map((p) => `
      <button class="card product" data-id="${esc(p.id)}">
        ${img(p.image, p.title)}
        <span class="row between" style="align-items:flex-start;flex-wrap:nowrap"><h3 style="line-height:1.35">${esc(p.title || 'Untitled')}</h3><span class="score ${p.status}">${p.score}</span></span>
        <span class="row"><span class="chip ${p.status}">${STATUS[p.status]}</span>${p.idea ? '<span class="chip">Idea</span>' : ''}<span class="small muted">${p.openFindings ? `${p.openFindings} to fix` : 'Nothing to fix'}</span></span>
        ${dots(p)}
      </button>`).join('')}</div>`;
  document.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { ui.filter = b.dataset.f; catalog(); }));
  document.querySelectorAll('.product').forEach((b) => (b.onclick = () => { location.hash = `product/${encodeURIComponent(b.dataset.id)}`; }));
  $('#rev').onclick = (e) => act(e.target, () => tool('review_all', { onlyUnreviewed: false }), 'The agent is reviewing; follow along on the right');
}

function fixControl(p, f) {
  if (f.status !== 'open') return `<span class="chip">${f.status === 'dismissed' ? 'Dismissed' : 'Fixed'}</span>`;
  const dismiss = `<button class="btn sm ghost" data-dismiss="${esc(f.id)}">Dismiss</button>`;
  if (!f.fix) return dismiss;
  if (f.fix.needsInput) {
    return `<form class="row" data-input="${esc(f.id)}">${f.fix.needsInput.map((k) => `<label class="row" style="gap:6px">${esc(k)}<input name="${esc(k)}" placeholder="${k === 'colors' ? 'Navy, White' : k === 'printMethod' ? 'DTG' : ''}" style="width:150px" required></label>`).join('')}<button class="btn sm outline">Save</button></form>${dismiss}`;
  }
  if (f.fix.agent) return `<button class="btn sm outline" data-agentfix="${esc(f.id)}">${esc(f.fix.label)}</button>${dismiss}`;
  const preview = f.fix.patch && Object.entries(f.fix.patch).filter(([k]) => k !== 'addSizeChartImage').map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? '…' : v}`).join(' · ');
  return `<button class="btn sm outline" data-fix="${esc(f.id)}" title="${esc(preview)}">${esc(f.fix.label)}</button>${dismiss}`;
}

async function product(id) {
  const p = await tool('get_product', { productId: id });
  const open = p.findings.filter((f) => f.status === 'open' && (f.platform === 'all' || PLAT[f.platform]));
  const order = { blocker: 0, major: 1, minor: 2 };
  const fs = [...p.findings].filter((f) => f.platform === 'all' || PLAT[f.platform]).sort((a, b) => (a.status !== 'open') - (b.status !== 'open') || order[a.severity] - order[b.severity]);
  const safe = open.filter((f) => f.fix?.patch && !f.fix.partial).length;
  const r = p.readiness;
  if (!PLAT[ui.productTab]) ui.productTab = 'etsy';
  const d = p.drafts?.[ui.productTab];
  const limit = { etsy: 140, ebay: 80, amazon: 200 }[ui.productTab];
  $('#work').innerHTML = `
    <a href="#catalog" class="small">← Catalog</a>
    <div class="row" style="gap:20px;align-items:flex-start;flex-wrap:wrap">
      <div style="width:220px;flex:0 0 220px" class="stack">${img(p.images?.[0]?.src, p.title)}
        <div class="row">${(p.images || []).slice(1, 5).map((im) => `<img src="${esc(im.src)}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:6px;background:var(--panel)">`).join('')}</div></div>
      <div class="stack" style="flex:1 1 320px;min-width:0">
        <div class="row between" style="align-items:flex-start"><h1 style="font-size:24px">${esc(p.title || 'Untitled')}</h1><span class="score ${r.status}" style="font-size:32px">${r.overall}</span></div>
        <div class="row"><span class="chip ${r.status}">${STATUS[r.status]}</span>${Object.entries(PLAT).map(([k, n]) => `<span class="chip ${r.platforms[k].blocked ? 'bad' : r.platforms[k].score >= 80 ? 'ok' : 'warn'}">${n} ${r.platforms[k].blocked ? 'blocked' : r.platforms[k].score}</span>`).join('')}${soonChips()}</div>
        <dl class="kv">${[['Type', p.productType], ['Price', p.price != null ? `$${p.price}` : ''], ['Cost', p.cost != null ? `$${p.cost}` : ''], ['Sizes', (p.sizes || []).join(', ')], ['Colours', (p.colors || []).join(', ')], ['Fabric', [p.material, p.weight].filter(Boolean).join(', ')], ['Fit', p.fit], ['Print', p.printMethod], ['Source', p.source?.type]].map(([k, v]) => `<dt>${k}</dt><dd>${v ? esc(v) : '<span class="muted">missing</span>'}</dd>`).join('')}</dl>
        ${p.review ? `<p class="small muted" style="margin:0">Agent: ${esc(p.review.summary || '')}</p>` : ''}
        <div class="row"><button class="btn primary" id="review">${p.review ? 'Review again' : 'Review with the agent'}</button>${safe ? `<button class="btn outline" id="fixall">Apply ${safe} safe fix${safe > 1 ? 'es' : ''}</button>` : ''}${p.history?.length ? '<button class="btn ghost" id="undo">Undo last change</button>' : ''}${pluginActions('product', `productId=${encodeURIComponent(p._id)}`)}</div>
      </div>
    </div>
    <section class="card">
      <h2 style="margin-bottom:6px">What to fix <span class="muted small">(${open.length} open)</span></h2>
      ${fs.length ? fs.map((f) => `<div class="finding ${f.status !== 'open' ? 'done' : ''}">
        <span class="chip sev ${f.severity}">${SEV[f.severity]}</span><span class="pid" title="Principle">${esc(f.principle)}</span>
        <span class="msg">${esc(f.message)}${f.platform !== 'all' ? ` <span class="chip">${PLAT[f.platform] || esc(f.platform)}</span>` : ''}${f.source === 'agent' ? ' <span class="small muted">· agent</span>' : ''}</span>
        <span class="row">${fixControl(p, f)}</span></div>`).join('') : '<p class="muted">Nothing to fix. Nice.</p>'}
    </section>
    <section class="card stack">
      <div class="tabs" role="tablist">${Object.entries(PLAT).map(([k, n]) => `<button role="tab" aria-selected="${ui.productTab === k}" class="${ui.productTab === k ? 'on' : ''}" data-tab="${k}">${n}${p.drafts?.[k] ? ` · ${p.drafts[k].status}` : ''}</button>`).join('')}${soonTabs()}</div>
      ${d ? `
        <div class="row"><span class="chip ${d.fit === 'ineligible' ? 'bad' : d.fit === 'weak' ? 'warn' : 'ok'}">Fit: ${esc(d.fit)}</span><span class="small muted">${esc(d.fit_reason || '')}</span></div>
        <div><label>Title · ${(d.title || '').length}/${limit}</label><div style="font-weight:600">${esc(d.title)}</div></div>
        <div><label>Category</label><div class="small">${esc(d.category)}</div></div>
        ${d.tags?.length ? `<div><label>${ui.productTab === 'etsy' ? `Tags · ${d.tags.length}/13` : 'Search terms'}</label><div class="tagset">${d.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div></div>` : ''}
        ${d.bullets?.length ? `<div><label>Bullets</label><ul style="margin:4px 0;padding-left:18px">${d.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></div>` : ''}
        ${d.item_specifics && Object.keys(d.item_specifics).length ? `<div><label>Item specifics</label><dl class="kv">${Object.entries(d.item_specifics).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>` : ''}
        <details><summary class="small">Description</summary><p style="white-space:pre-wrap">${esc(d.description)}</p></details>
        <div class="row"><span>Price <strong>$${esc(d.price ?? p.price ?? '—')}</strong></span><span class="muted small">you net about $${esc(d.net ?? '—')} after fees (estimate)</span></div>
        ${d.issues?.length ? `<div class="chip warn">${esc(d.issues.join('; '))}</div>` : ''}
        <div class="row">${d.status === 'draft' ? '<button class="btn primary" id="approve">Approve</button>' : ''}${d.status === 'approved' ? `<button class="btn primary" id="publish">Publish to ${PLAT[ui.productTab]}</button>` : ''}${d.status === 'published' ? `<span class="chip ok">Published${d.mode === 'simulated' ? ' (simulated)' : ''}</span>` : ''}<span class="small muted">Written by ${d.by === 'agent' ? 'the agent' : 'template'}</span></div>`
        : '<p class="muted">No draft yet. Review with the agent to write one for each platform.</p>'}
    </section>`;
  const pid = p._id;
  $('#review').onclick = (e) => act(e.target, () => tool('review_product', { productId: pid }), (r) => `Reviewed: ${r.findings} new findings, drafts for ${r.drafts.join(', ')}`);
  $('#fixall') && ($('#fixall').onclick = (e) => act(e.target, () => tool('apply_all_fixes', { productId: pid }), (r) => `Applied ${r.applied} fixes`));
  $('#undo') && ($('#undo').onclick = (e) => act(e.target, () => tool('undo_last_change', { productId: pid }), 'Undone'));
  document.querySelectorAll('[data-fix]').forEach((b) => (b.onclick = () => act(b, () => tool('apply_fix', { productId: pid, findingId: b.dataset.fix }), 'Fixed')));
  document.querySelectorAll('[data-agentfix]').forEach((b) => (b.onclick = () => act(b, () => tool('review_product', { productId: pid }), 'The agent rewrote it; see the new findings and drafts')));
  document.querySelectorAll('[data-dismiss]').forEach((b) => (b.onclick = () => act(b, () => tool('dismiss_finding', { productId: pid, findingId: b.dataset.dismiss }), 'Dismissed')));
  document.querySelectorAll('[data-input]').forEach((f) => (f.onsubmit = (e) => { e.preventDefault(); act(e.submitter, () => tool('apply_fix', { productId: pid, findingId: f.dataset.input, input: Object.fromEntries(new FormData(f)) }), 'Saved'); }));
  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { ui.productTab = b.dataset.tab; product(pid); }));
  $('#approve') && ($('#approve').onclick = (e) => act(e.target, () => tool('approve_draft', { productId: pid, platform: ui.productTab }), 'Approved'));
  $('#publish') && ($('#publish').onclick = (e) => { if (confirmPublish(ui.productTab)) act(e.target, () => tool('publish_listing', { productId: pid, platform: ui.productTab }), (r) => (r.mode === 'live' ? 'Updated on Etsy' : 'Published (simulated)')); });
}
function confirmPublish(pl) {
  const live = pl === 'etsy' && state.connected?.mode === 'live';
  return !live || window.confirm('This updates the live Etsy listing. Continue?');
}

// ---------- Platforms ----------
async function platforms(arg) {
  if (arg && PLAT[arg]) ui.platform = arg;
  if (!PLAT[ui.platform]) ui.platform = 'etsy';
  const a = await tool('platform_analysis', { platform: ui.platform });
  const gaps = a.gaps.filter((g) => !g.done);
  $('#work').innerHTML = `
    <div class="row between"><div class="page-head"><img src="/illustrations/globe.png" alt=""><div><h1>Platforms</h1><p class="muted" style="margin:4px 0 0">Where your catalog fits, what sells and what buyers search for but don't find.</p></div></div><button class="btn outline" id="refresh">Refresh gaps</button></div>
    <div class="tabs" role="tablist">${Object.entries(PLAT).map(([k, n]) => `<button role="tab" aria-selected="${ui.platform === k}" class="${ui.platform === k ? 'on' : ''}" data-p="${k}">${n}</button>`).join('')}${soonTabs()}</div>
    <div class="grid3">
      <div class="card soft"><label>Ready to list</label><div class="score">${a.ready}<span class="muted" style="font-size:15px">/${a.total}</span></div><div class="small muted">no blockers on ${esc(a.name)}</div></div>
      <div class="card soft"><label>Fit (from agent drafts)</label><div class="small">Great ${a.fit.great} · Good ${a.fit.good} · Weak ${a.fit.weak} · Not eligible ${a.fit.ineligible}${a.fit.notReviewed ? ` · Not reviewed ${a.fit.notReviewed}` : ''}</div></div>
      <div class="card soft"><label>Rules</label><div class="small">Title ≤ ${a.rules.titleMax} chars${a.rules.tagsMax ? ` · ${a.rules.tagsMax} tags` : ''} · ${a.rules.photosMin}+ photos<br>Needs: ${a.rules.requires.join(', ')}</div></div>
    </div>
    <section class="card stack">
      <div class="row between"><h2>Gaps and misses</h2><span class="chip sample">Sample data</span></div>
      ${gaps.length ? gaps.map((g) => `<div class="finding">
        <span class="chip ${g.kind === 'null_search' ? 'warn' : g.kind === 'attribute' ? '' : 'ok'}">${g.kind === 'null_search' ? 'Null search' : g.kind === 'best_seller' ? 'Best seller' : 'Filter'}</span>
        <span class="msg"><strong>${esc(g.query)}</strong>${g.monthlySearches ? ` <span class="small muted">${g.monthlySearches.toLocaleString()}/mo · ${g.results} results</span>` : ''}${g.avgPrice ? ` <span class="small muted">· avg $${g.avgPrice}</span>` : ''}<br><span class="small">${esc(g.recommendation)}</span></span>
        <span class="row">${g.action ? `<button class="btn sm outline" data-gap="${esc(g.id)}">${esc(g.action.label)}</button>` : ''}${pluginActions('gap', `gapId=${encodeURIComponent(g.id)}`)}</span></div>`).join('') : '<p class="muted">No open gaps.</p>'}
    </section>
    <div class="grid3">
      <section class="card"><div class="row between"><h3>Best sellers</h3><span class="chip sample">Sample data</span></div><div class="tablebox"><table><tr><th>Search</th><th>Avg</th><th>Why it sells</th></tr>${a.bestSellers.map((b) => `<tr><td>${esc(b.query)}</td><td>$${esc(b.avgPrice)}</td><td>${esc(b.why)}</td></tr>`).join('')}</table></div></section>
      <section class="card"><div class="row between"><h3>Null searches</h3><span class="chip sample">Sample data</span></div><div class="tablebox"><table><tr><th>Search</th><th>Per month</th><th>Results</th></tr>${a.nullSearches.map((b) => `<tr><td>${esc(b.query)}</td><td>${b.monthlySearches.toLocaleString()}</td><td>${b.results}</td></tr>`).join('')}</table></div></section>
    </div>
    <details class="card"><summary><strong>${esc(a.name)} rules and what works</strong></summary><div class="md">${md(a.doc || '')}</div></details>`;
  if (!a.doc) tool('get_principles').catch(() => {});
  document.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { location.hash = `platforms/${b.dataset.p}`; }));
  document.querySelectorAll('[data-gap]').forEach((b) => (b.onclick = () => act(b, () => tool('apply_gap', { gapId: b.dataset.gap }), 'Done')));
  $('#refresh').onclick = (e) => act(e.target, () => tool('refresh_gaps'), 'Recomputing gaps');
}

// ---------- Orders ----------
async function orders() {
  const list = await tool('list_orders', {});
  const open = list.filter((o) => o.status === 'open');
  $('#work').innerHTML = `
    <div class="row between"><div class="page-head"><img src="/illustrations/delivery.png" alt=""><div><h1>Orders</h1><p class="muted" style="margin:4px 0 0">${open.length} to ship, soonest first, each with how to fulfil it.</p></div></div><button class="btn outline" id="sync">Pull new orders</button></div>
    ${list.length ? list.map((o) => `<section class="card stack" style="${o.status === 'shipped' ? 'opacity:.6' : ''}">
      <div class="row between"><div class="row"><span class="chip">${PLAT[o.platform]}</span><strong>${esc(o.externalId)}</strong><span class="muted">${esc(o.buyer)} · ${esc([o.shipTo?.city, o.shipTo?.country].filter(Boolean).join(', '))}</span></div>
      <div class="row">${o.status === 'shipped' ? `<span class="chip ok">Shipped${o.tracking ? ` · ${esc(o.tracking)}` : ''}</span>` : `<span class="chip ${o.plan.urgency === 'late' ? 'bad' : o.plan.urgency === 'today' ? 'warn' : ''}">${o.plan.urgency === 'late' ? `Late: was due ${o.plan.shipBy}` : `Ship by ${o.plan.shipBy}`}</span>`}<strong>$${esc(o.total)}</strong></div></div>
      ${o.status === 'open' ? `<ol style="margin:0;padding-left:0;list-style:none" class="stack">${o.plan.steps.map((s) => `<li><label class="row" style="font-weight:400;color:var(--ink);font-size:14px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" data-o="${esc(o._id)}" data-s="${s.id}" ${s.done ? 'checked' : ''} style="margin-top:4px;min-height:auto"> <span style="${s.done ? 'text-decoration:line-through;color:var(--ink2)' : ''}">${esc(s.text)}</span></label></li>`).join('')}</ol>
      <form class="row" data-ship="${esc(o._id)}"><input name="tracking" placeholder="Tracking number" style="width:220px"><button class="btn primary sm">Mark shipped</button></form>` : ''}
    </section>`).join('') : '<div class="empty-state"><img src="/illustrations/coffee.png" alt="">No orders yet. <a href="/onboard.html">Set up your store</a> first.</div>'}`;
  $('#sync').onclick = (e) => act(e.target, () => tool('sync_orders'), 'Orders up to date');
  document.querySelectorAll('[data-o]').forEach((c) => (c.onchange = () => act(null, () => tool('mark_order_step', { orderId: c.dataset.o, stepId: c.dataset.s, done: c.checked }))));
  document.querySelectorAll('[data-ship]').forEach((f) => (f.onsubmit = (e) => { e.preventDefault(); act(e.submitter, () => tool('mark_shipped', { orderId: f.dataset.ship, tracking: new FormData(f).get('tracking') || '' }), 'Marked shipped'); }));
}

// ---------- Principles + MCP ----------
async function principles() {
  const text = await tool('get_principles');
  $('#work').innerHTML = `<div class="page-head"><img src="/illustrations/search.png" alt=""><div><h1>Principles</h1><p class="muted" style="margin:4px 0 0">The standard the agent validates every product against. Edit <code>principles/PRINCIPLES.md</code> and the platform files; the agent reloads them on every run.</p></div></div><div class="card md">${md(text)}</div>`;
}
async function mcp() {
  const tools = await api('/api/tools');
  const cfg = JSON.stringify({ mcpServers: { 'store-manager': { command: 'node', args: ['/path/to/storemanager/mcp.js'] } } }, null, 2);
  $('#work').innerHTML = `
    <div class="page-head"><img src="/illustrations/photos.png" alt=""><div><h1>MCP</h1><p class="muted" style="margin:4px 0 0">Every onboarding task is an MCP tool, the same ones this UI uses. Connecting a store and signing in stay in the UI.</p></div></div>
    <div class="grid3">
      <section class="card stack"><h3>Over HTTP</h3><p class="small muted" style="margin:0">Streamable HTTP endpoint while the app runs:</p><pre class="code">${esc(state.mcpUrl)}</pre><p class="small muted" style="margin:0">Claude Code: <code>claude mcp add --transport http store-manager ${esc(state.mcpUrl)}</code></p></section>
      <section class="card stack"><h3>Over stdio</h3><p class="small muted" style="margin:0">For Claude Desktop and other clients:</p><pre class="code">${esc(cfg)}</pre></section>
    </div>
    <section class="card"><h2 style="margin-bottom:8px">${tools.length} tools</h2><div class="tablebox"><table><tr><th>Tool</th><th>What it does</th></tr>${tools.map((t) => `<tr><td><code>${esc(t.name)}</code>${t.approval ? ' <span class="chip warn">asks first</span>' : ''}</td><td>${esc(t.description)}</td></tr>`).join('')}</table></div></section>`;
}

// Small, safe markdown renderer (headings, lists, tables, code, bold, inline code).
function md(src) {
  const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const out = []; const lines = src.split('\n'); let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) { const buf = []; i++; while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]); i++; out.push(`<pre>${esc(buf.join('\n'))}</pre>`); continue; }
    if (/^#{1,3} /.test(l)) { const n = l.match(/^#+/)[0].length; out.push(`<h${n}>${inline(l.slice(n + 1))}</h${n}>`); i++; continue; }
    if (/^\|/.test(l)) { const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]); const cells = (r) => r.split('|').slice(1, -1).map((c) => c.trim()); out.push(`<div class="tablebox"><table>${rows.filter((r) => !/^\|[\s-:|]+\|$/.test(r)).map((r, k) => `<tr>${cells(r).map((c) => (k ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join('')}</tr>`).join('')}</table></div>`); continue; }
    if (/^\s*[-*] /.test(l)) { const items = []; while (i < lines.length && /^\s*[-*] /.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*] /, '')); out.push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`); continue; }
    if (/^\d+\. /.test(l)) { const items = []; while (i < lines.length && /^\d+\. /.test(lines[i])) items.push(lines[i++].replace(/^\d+\. /, '')); out.push(`<ol>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</ol>`); continue; }
    if (/^---+$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (l.trim()) { const buf = []; while (i < lines.length && lines[i].trim() && !/^(#|\||```|\s*[-*] |\d+\. |---)/.test(lines[i])) buf.push(lines[i++]); out.push(`<p>${inline(buf.join(' '))}</p>`); continue; }
    i++;
  }
  return out.join('\n');
}

// ---------- agent rail ----------
let lastActivity = '';
async function pollActivity() {
  try {
    const items = await api('/api/activity');
    const key = items[0]?._id || '';
    if (key !== lastActivity) {
      const first = !lastActivity; lastActivity = key;
      $('#activity').innerHTML = items.slice(0, 10).map((a) => `<li>${esc(a.msg)}</li>`).join('');
      if (!first) { await refreshMeta(); if (!document.activeElement?.matches('input,textarea')) route(); }
    }
  } catch { /* server restarting */ }
}
setInterval(pollActivity, 2500);

const session = Math.random().toString(36).slice(2);
function say(cls, html) { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; $('#chat').append(d); $('#chat').scrollTop = 1e6; return d; }
async function sendChat(body) {
  const wait = say('msg-step', 'Working…');
  try {
    const r = await api('/api/agent/chat', { sessionId: session, ...body });
    wait.remove();
    if (r.steps?.length) say('msg-step', r.steps.map((s) => `${s.ok ? '✓' : '✕'} ${esc(s.tool)}`).join(' · '));
    if (r.reply) say('msg-agent', esc(r.reply));
    if (r.approval?.length) {
      const card = say('fixcard', `<div class="label">NEEDS YOUR OK</div>${r.approval.map((a) => `<div>${esc(a.tool.replace(/_/g, ' '))}: ${esc(JSON.stringify(a.input))}</div>`).join('')}<div class="row"><button class="btn primary sm" data-a="1">Approve</button><button class="btn sm" data-a="0">Decline</button></div>`);
      card.querySelectorAll('[data-a]').forEach((b) => (b.onclick = () => { card.remove(); sendChat({ approval: { approve: b.dataset.a === '1' } }); }));
    }
    await refreshMeta(); route();
  } catch (e) { wait.textContent = e.message; }
}
$('#ask').onsubmit = (e) => {
  e.preventDefault();
  const m = $('#ask-input').value.trim();
  if (!m) return;
  $('#ask-input').value = '';
  say('msg-me', esc(m));
  sendChat({ message: m });
};

window.addEventListener('message', (e) => { if (e.data?.source && e.origin === location.origin) { refreshMeta().then(route); } });

await refreshMeta();
route();
document.getElementById('startover')?.addEventListener('click', startOverFlow);
async function startOverFlow() {
  const n = state?.counts?.products || 0;
  if (!window.confirm(`Start over?\n\nThis removes all ${n} products and their orders from Prospr so you can onboard again.\nYour Etsy shop itself is not changed.`)) return;
  try { await api('/api/start-over', { confirm: 'start over' }); location.href = '/onboard.html'; }
  catch (e) { window.alert(`Couldn't start over: ${e.message}`); }
}
if (state?.onboarded !== false) startActivity({ firstDelay: new URLSearchParams(location.search).has('activity') ? 300 : 6000 });
pollActivity();
const wantPanel = new URLSearchParams(location.search).get('panel');
if (wantPanel) openPanel(wantPanel, '');
