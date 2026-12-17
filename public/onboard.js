import { startActivity } from './activity.js';
// Onboarding, "Calm studio". Landing → where products live → URL or folder → where to sell (Etsy) →
// what success on Etsy means → import + check → fix list (fix one by one or all) → choose what to list →
// "your products are live" dashboard with a sale notification. Every action uses the same tools as MCP.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));

async function api(path, body, method) {
  const res = await fetch(path, { method: method || (body !== undefined ? 'POST' : 'GET'), headers: { 'content-type': 'application/json' }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Something went wrong (${res.status})`);
  return data;
}
const tool = (name, args = {}) => api(`/api/tools/${name}`, args);

const answers = { source: null, ref: null, files: null, folderName: null, sellOn: ['etsy'] };
let state = {};

// ---------- small pieces ----------
const I = {
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  etsy: '<svg viewBox="0 0 24 24"><path d="M5 8h14l-1.2 11H6.2z"/><path d="M9 8a3 3 0 0 1 6 0"/></svg>',
  ebay: '<svg viewBox="0 0 24 24"><path d="M3 12l8-8h9v9l-8 8z"/><circle cx="16" cy="8" r="1.5"/></svg>',
  amazon: '<svg viewBox="0 0 24 24"><path d="M4 7l8-4 8 4v10l-8 4-8-4z"/><path d="M4 7l8 4 8-4M12 11v10"/></svg>',
  tick: '<svg viewBox="0 0 24 24"><path d="M5 12l4 4 10-10"/></svg>',
};
const spot = (name, w, fallback = '') => `<img class="spot" src="/illustrations/${name}.png" width="${w}" alt="" onerror="this.outerHTML=${esc(JSON.stringify(fallback))}">`;
const agent = (text, working) => `<div class="agent${working ? ' working' : ''}"><span class="av"><span></span></span><span id="say">${esc(text)}</span></div>`;
const say = (t) => { const el = $('#say'); if (el) el.textContent = t; };
const STEPS = 6;
function show(html, step, label) {
  $('#steps').innerHTML = step ? Array.from({ length: STEPS }, (_, i) => `<i class="${i < step ? 'on' : ''}"></i>`).join('') : '';
  $('#progress').textContent = label || '';
  $('#stage').innerHTML = html;
  scrollTo(0, 0);
  ($('#stage [data-focus]') || $('#stage .tile:not(:disabled), #stage input, #stage .btn'))?.focus({ preventScroll: true });
}
const errBox = '<p class="err" id="err" hidden></p>';
function fail(e) { const el = $('#err'); if (el) { el.hidden = false; el.textContent = e.message; } }
const back = (fn) => { const b = $('#back'); if (b) b.onclick = fn; };

// ---------- 0 · landing ----------
function landing() {
  show(`<div class="land">
    <div>
      <img src="/logo.svg" alt="" class="hero-logo"><span class="eyebrow">Prospr · Your online sales manager</span>
      <h1 class="hero">You create what you want to sell.<br><span>We decide how to sell it.</span></h1>
      <ul>
        <li><span class="tick">${I.tick}</span><div><b>Every listing checked against what sells</b></div></li>
        <li><span class="tick">${I.tick}</span><div><b>One product, tailored to every marketplace</b></div></li>
        <li><span class="tick">${I.tick}</span><div><b>Nothing goes live without you</b></div></li>
      </ul>
      <div class="row" style="justify-content:flex-start"><button class="btn primary" id="go" data-focus>Get started</button>${state.onboarded ? '<a class="btn quiet" href="/#catalog">Back to my store</a>' : ''}</div>
    </div>
    <div class="stackcol">${spot('hero', 300)}<div class="pcard" aria-hidden="true">
      <span class="eyebrow">Store score</span><div class="score">83<small>/100</small></div><div class="bar"><i style="width:83%"></i></div>
      <div class="fix" style="margin-top:14px"><span class="chip blocker">Blocker</span><span class="what">Add a size chart<small>3 products</small></span><span class="btn accent">Fix</span></div>
      <div class="fix" style="margin-top:8px"><span class="chip major">Major</span><span class="what">Name colours plainly<small>5 products</small></span><span class="btn accent">Fix</span></div>
      <p class="note" style="margin:14px 0 0">23 of 30 ready to list on Etsy</p>
    </div></div>
  </div>`);
  $('#go').onclick = q1;
}

// ---------- 1 · where products live ----------
function q1() {
  show(`<div class="screen">
    ${agent("Hi, I'm your store agent. Let's bring your products in.")}
    <h1 class="q">Where do your products live?</h1>
    <p class="lead">Pick one. You can add more sources later.</p>
    <div class="tiles">
      <button class="tile" data-src="url">${spot('globe', 96, `<span class="icon">${I.globe}</span>`)}<b>A web page</b><small>Enter the URL of your shop or a product</small></button>
      <button class="tile" data-src="folder">${spot('folder', 96, `<span class="icon">${I.folder}</span>`)}<b>A folder on this computer</b><small>Choose the folder with your product photos</small></button>
    </div>
    <button class="btn quiet" id="back">Back</button>
  </div>`, 1, 'Question 1 of 3');
  $$('[data-src]').forEach((b) => { b.onclick = () => { answers.source = b.dataset.src; q2(); }; });
  back(landing);
}

// ---------- 2 · URL or folder ----------
function q2() {
  if (answers.source === 'url') {
    show(`<div class="screen">
      ${agent('A shop page or a single product page both work.')}
      <h1 class="q">What's the page address?</h1>
      <form class="ask" id="f"><input id="ref" type="url" required aria-label="Page address" placeholder="https://yourshop.com/collections/tees" value="${esc(answers.ref || '')}"><button class="btn primary">Continue</button></form>
      <p class="hint">I'll read the products on that page, including photos and prices.</p>
      <button class="btn quiet" id="back">Back</button>
    </div>`, 2, 'Question 2 of 3');
    $('#f').onsubmit = (e) => { e.preventDefault(); answers.ref = $('#ref').value.trim(); q3(); };
  } else {
    show(`<div class="screen">
      ${agent('One subfolder per product works best, or one photo per product.')}
      <h1 class="q">Choose your products folder</h1>
      <p class="lead">A <code>catalog.json</code>, a folder per product (photos plus an optional description file), or just photos.</p>
      <input type="file" id="pick" webkitdirectory directory multiple hidden>
      <div class="picked" id="picked" ${answers.files ? '' : 'hidden'}></div>
      <div class="row"><button class="btn ${answers.files ? 'secondary' : 'primary'}" id="choose" data-focus>${answers.files ? 'Choose another folder' : 'Choose folder…'}</button>${answers.files ? '<button class="btn primary" id="next">Continue</button>' : ''}</div>
      <p class="hint">Only photos, catalog.json and text files are read. Nothing is uploaded until you continue.</p>
      <button class="btn quiet" id="back">Back</button>
    </div>`, 2, 'Question 2 of 3');
    const showPicked = () => {
      const imgs = answers.files.filter((f) => /\.(jpe?g|png|webp|gif)$/i.test(f.name)).length;
      $('#picked').hidden = false;
      $('#picked').innerHTML = `<b>${esc(answers.folderName)}</b> · ${imgs} photo${imgs === 1 ? '' : 's'}${answers.files.some((f) => /catalog\.json$/i.test(f.name)) ? ' · catalog.json found' : ''}`;
    };
    if (answers.files) showPicked();
    $('#choose').onclick = () => $('#pick').click();
    $('#pick').onchange = (e) => {
      const files = [...e.target.files].filter((f) => /\.(jpe?g|png|webp|gif|json|txt|md)$/i.test(f.name) && !f.webkitRelativePath.split('/').some((p) => p.startsWith('.')));
      if (!files.length) return;
      answers.files = files; answers.folderName = files[0].webkitRelativePath.split('/')[0];
      q2();
    };
    $('#next') && ($('#next').onclick = q3);
  }
  back(q1);
}

// ---------- 3 · where to sell ----------
function q3() {
  show(`<div class="screen">
    ${agent("I'll tailor each listing to the marketplace's rules.")}
    <h1 class="q">Where do you want to sell?</h1>
    <div class="tiles">
      <button class="tile" data-p="etsy" aria-pressed="true"><span class="icon">${I.etsy}</span><b>Etsy</b><small>Handmade, designed and vintage</small></button>
      <button class="tile" disabled aria-disabled="true"><span class="icon">${I.ebay}</span><b>eBay</b><span class="soon">Coming soon</span></button>
      <button class="tile" disabled aria-disabled="true"><span class="icon">${I.amazon}</span><b>Amazon</b><span class="soon">Coming soon</span></button>
    </div>
    <button class="btn primary" id="next">Continue</button>
    <button class="btn quiet" id="back">Back</button>
  </div>`, 3, 'Question 3 of 3');
  const etsyTile = $('[data-p="etsy"]');
  etsyTile.onclick = () => { const on = etsyTile.getAttribute('aria-pressed') !== 'true'; etsyTile.setAttribute('aria-pressed', on); $('#next').disabled = !on; };
  $('#next').onclick = etsySuccess;
  back(q2);
}

// ---------- 4 · what success on Etsy looks like (fashion) ----------
const ART = {
  photos: `<svg viewBox="0 0 150 96"><rect class="f" x="20" y="14" width="62" height="70" rx="6"/><path d="M36 32l8-6h14l8 6-5 9-5-3v30H46V38l-5 3z" class="a"/><rect class="f" x="70" y="22" width="56" height="56" rx="6"/><path d="M78 68l12-14 9 9 7-6 12 11" /><circle cx="110" cy="36" r="5" class="a"/><path d="M124 12l3 6 6 3-6 3-3 6-3-6-6-3 6-3z" class="fa"/></svg>`,
  search: `<svg viewBox="0 0 150 96"><rect class="f" x="14" y="16" width="122" height="24" rx="12"/><circle cx="30" cy="28" r="5"/><path d="M34 32l4 4"/><path d="M46 28h52" class="a"/><rect class="f" x="18" y="54" width="40" height="16" rx="8" class="a"/><rect class="f" x="64" y="54" width="32" height="16" rx="8"/><rect class="f" x="102" y="54" width="30" height="16" rx="8"/><path d="M26 62h24" class="a"/><path d="M72 62h16M110 62h14"/><rect class="f" x="40" y="76" width="44" height="12" rx="6"/><path d="M48 82h28"/></svg>`,
  details: `<svg viewBox="0 0 150 96"><path class="f" d="M30 24l14-10h20l14 10-8 15-8-4v48H46V35l-8 4z"/><rect class="f" x="88" y="18" width="46" height="62" rx="6"/><path d="M96 32l4 4 7-7" class="a"/><path d="M112 33h14"/><path d="M96 48l4 4 7-7" class="a"/><path d="M112 49h14"/><path d="M96 64l4 4 7-7" class="a"/><path d="M112 65h14"/><path d="M54 52h12M54 58h8" class="a"/></svg>`,
  delivery: `<svg viewBox="0 0 150 96"><path class="f" d="M24 34l30-14 30 14v34L54 82 24 68z"/><path d="M24 34l30 14 30-14M54 48v34"/><path d="M39 27l30 14" class="a"/><circle cx="112" cy="40" r="20" class="f"/><path d="M104 40h16M112 32v16" class="a"/><path d="M94 72h34M100 80h22" /></svg>`,
};
function etsySuccess() {
  const points = [
    ['photos', 'Great photos', ['5+ photos', 'Clean first photo', 'Size chart']],
    ['search', 'Easy to find', ['Buyer words first in title', 'All 13 tags']],
    ['details', 'Full details', ['Sizes and colours', 'Fabric and fit', 'Care instructions']],
    ['delivery', 'Right price, fast shipping', ['Price covers fees', 'Clear dispatch time']],
  ];
  const live = state.integrations?.etsyLive;
  const connected = state.connected?.mode === 'live';
  show(`<div class="screen" style="max-width:1120px">
    ${agent("I'll check every product for these.")}
    <h1 class="q">What sells on Etsy</h1>
    <div class="points">${points.map(([art, h, list]) => `<article class="point"><div class="art" aria-hidden="true">${spot(art, 140, ART[art])}</div><div class="txt"><h3>${esc(h)}</h3><ul class="todo">${list.map((x) => `<li><span class="tk">${I.tick}</span>${esc(x)}</li>`).join('')}</ul></div></article>`).join('')}</div>
    <div class="row">
      ${live && !connected ? '<a class="btn secondary" href="/auth/etsy">Connect my Etsy shop</a>' : ''}
      <button class="btn primary" id="next" data-focus>Check my products</button>
    </div>
    ${connected ? `<p class="hint">Connected to ${esc(state.connected.shopName)}.</p>` : live ? '<p class="hint">Connecting is optional now; you can do it before listing.</p>' : ''}
    ${errBox}
    <button class="btn quiet" id="back">Back</button>
  </div>`, 4);
  $('#next').onclick = work;
  back(q3);
}

// ---------- 5 · import + check ----------
async function uploadFolder() {
  const batch = `b${Date.now().toString(36)}`;
  let done = 0;
  const queue = [...answers.files];
  const worker = async () => {
    while (queue.length) {
      const f = queue.shift();
      const rel = f.webkitRelativePath.split('/').slice(1).map(encodeURIComponent).join('/');
      const res = await fetch(`/api/uploads/${batch}/${encodeURIComponent(answers.folderName)}/${rel}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: f });
      if (!res.ok) throw new Error(`Couldn't upload ${f.name}`);
      done++;
      say(`Reading your folder… ${done} of ${answers.files.length} files`);
      $('#pbar').style.width = `${Math.round((done / answers.files.length) * 40)}%`;
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return api(`/api/uploads/${batch}/import`, { root: answers.folderName });
}

async function work() {
  await tool('set_preferences', { sellOn: answers.sellOn }).catch(() => {});
  show(`<div class="screen">
    ${agent('Bringing your products in…', true)}
    <h1 class="q" id="phase">Checking your products</h1>
    <div class="counters">
      <div class="counter"><b id="c-in">0</b><span>products</span></div>
      <div class="counter"><b id="c-ok">0</b><span>checked</span></div>
      <div class="counter issues"><b id="c-iss">0</b><span>things to fix</span></div>
    </div>
    <div class="desk" id="desk">
      <div class="pile" id="todo"><small>To review</small></div>
      <div class="current" id="current"><div class="photo empty"></div><b id="cur-title">&nbsp;</b><span class="badge" id="cur-badge"></span></div>
      <div class="pile done" id="done"><small>Reviewed</small></div>
    </div>
    <div class="progress"><div class="bar accent"><i id="pbar" style="width:2%"></i></div><span class="now" id="now"></span></div>
    ${errBox}
  </div>`, 5);
  try {
    if (answers.source === 'folder') await uploadFolder();
    else if (answers.source === 'url') await tool('import_catalog', { source: 'url', ref: answers.ref });
    else { await api('/api/connect/demo', {}); await tool('import_catalog', { source: 'etsy' }); }
  } catch (e) {
    say("I couldn't read that. Want to try another source?");
    fail(e);
    $('#stage .screen').insertAdjacentHTML('beforeend', '<button class="btn secondary" id="retry">Choose another source</button>');
    $('#retry').onclick = q1;
    return;
  }
  let list = await tool('list_products', {});
  $('#c-in').textContent = list.length;
  say(`Got ${list.length} products. Checking each one against the Etsy standard…`);
  const img = (p) => p.image ? `<img src="${esc(p.image)}" alt="">` : '';
  const tilt = () => `${(Math.random() * 10 - 5).toFixed(1)}deg`;
  // "To review" stack: one card per product, slightly fanned
  $('#todo').insertAdjacentHTML('beforeend', list.map((p, i) => `<div class="card" data-id="${esc(p.id)}" style="--r:${tilt()};--i:${i}">${img(p)}</div>`).join(''));
  let reviewDone = false;
  tool('review_all', { onlyUnreviewed: false }).catch((e) => say(`Some checks failed: ${e.message}`)).finally(() => { reviewDone = true; });
  const t0 = Date.now();
  const seen = new Set();
  const queue = [];
  let issues = 0;
  let pending = list.slice();
  const showCurrent = (p) => {
    const cur = $('#current');
    cur.querySelector('.photo').outerHTML = `<div class="photo">${img(p)}</div>`;
    $('#cur-title').textContent = p.title;
    $('#cur-badge').textContent = 'Reviewing…'; $('#cur-badge').className = 'badge';
    $(`#todo .card[data-id="${CSS.escape(p.id)}"]`)?.remove();
  };
  if (pending[0]) showCurrent(pending[0]);
  const poll = async () => {
    while (seen.size < list.length && !(reviewDone && Date.now() - t0 > 3000) && Date.now() - t0 < 10 * 60 * 1000) {
      const now = await tool('list_products', {}).catch(() => list);
      for (const p of now.filter((x) => x.reviewed && !seen.has(x.id))) { seen.add(p.id); queue.push(p); }
      if (seen.size < list.length) await sleep(600);
    }
    for (const p of list) if (!seen.has(p.id)) { seen.add(p.id); queue.push(p); } // anything left: show it anyway
  };
  const polling = poll();
  // Animate one product at a time: current photo flies onto the "Reviewed" pile, next comes off the stack.
  let shown = 0;
  while (shown < list.length) {
    if (new URLSearchParams(location.search).get('freeze') == shown) await new Promise(() => {}); // screenshot hook
    const p = queue.shift();
    if (!p) { await sleep(150); continue; }
    if ($('#cur-title').textContent !== p.title) showCurrent(p);
    const badge = $('#cur-badge');
    badge.textContent = p.openFindings ? `${p.openFindings} to fix` : 'Looks good';
    badge.className = `badge ${p.openFindings ? 'warn' : 'ok'}`;
    await sleep(queue.length > 8 ? 260 : 450);
    shown++; issues += p.openFindings || 0;
    $('#c-ok').textContent = shown; $('#c-iss').textContent = issues;
    $('#now').textContent = `Checked "${p.title}"`;
    $('#pbar').style.width = `${Math.round((shown / list.length) * 100)}%`;
    $('#done').insertAdjacentHTML('beforeend', `<div class="card landed" style="--r:${tilt()};--i:${shown}">${img(p)}</div>`);
    pending = pending.filter((x) => x.id !== p.id);
    const next = queue[0] || pending.find((x) => !seen.has(x.id));
    if (next) showCurrent(next);
    else { $('#current .photo').outerHTML = '<div class="photo empty"></div>'; $('#cur-title').innerHTML = '&nbsp;'; badge.textContent = ''; badge.className = 'badge'; }
  }
  await polling;
  say(`Done. ${issues} things to fix across ${list.length} products.`);
  await sleep(700);
  fixList();
}

// ---------- 6 · fix list: one by one, or all ----------
async function loadItems() {
  const list = await tool('list_products', {});
  const full = await Promise.all(list.map((p) => (p.openFindings ? tool('get_product', { productId: p.id }) : null)));
  return list.map((p, i) => ({ ...p, findings: (full[i]?.findings || []).filter((f) => f.status === 'open' && (f.platform === 'all' || f.platform === 'etsy')) }));
}
const fixable = (f) => f.fix?.patch && !f.fix.partial;
async function fixList() {
  const items = await loadItems();
  const [score, ins] = await Promise.all([tool('store_score', {}), tool('catalog_insights', {})]);
  const nFix = items.reduce((n, p) => n + p.findings.filter(fixable).length, 0);
  const nInput = items.reduce((n, p) => n + p.findings.filter((f) => !fixable(f)).length, 0);
  const order = { blocked: 0, needs_work: 1, on_track: 2 };
  items.sort((a, b) => order[a.status] - order[b.status] || b.findings.length - a.findings.length);
  show(`<div class="screen" style="max-width:920px;gap:16px">
    <div class="listhead">
      <div><h1 class="q verdict">${esc(verdict(score.score))}</h1><p class="lead tight">${nFix} I can fix for you · ${nInput} need a quick yes from you</p></div>
      <button class="btn accent" id="fixall" ${nFix ? '' : 'disabled'}>Fix all (${nFix})</button>
    </div>
    ${insights(ins)}
    <h2 style="align-self:flex-start;margin:8px 0 -4px">Product by product</h2>
    <div id="pcard"></div>
    <div class="sticky"><span class="note" id="foot">${nFix ? `${nFix} fixes left that I can do for you.` : 'Everything I can fix is fixed.'}</span><button class="btn primary" id="next">Choose what to list</button></div>
  </div>`, 6);
  $('#fixall').onclick = async (e) => {
    e.target.disabled = true; e.target.textContent = 'Fixing…';
    try { const r = await tool('fix_all_products', {}); await fixList(); say?.(''); flash(`Fixed ${r.applied} issues across ${r.products} products.`); }
    catch (x) { e.target.disabled = false; e.target.textContent = 'Try again'; flash(x.message); }
  };
  deck = { items: items.filter((p) => p.findings.length), i: 0 };
  renderCard();
  $('#next').onclick = choose;
}
function verdict(n) {
  if (n >= 85) return 'Great shop. A few small fixes and you’re ready.';
  if (n >= 70) return 'Good, but it can become great.';
  if (n >= 50) return 'A solid start. These fixes will get you selling.';
  return 'Needs work before buyers will find it.';
}
function insights(ins) {
  if (!ins?.total) return '';
  const card = (r, good) => `<li><span class="mark ${good ? 'good' : 'bad'}">${good ? '✓' : '!'}</span><div><b>${esc(r.name)}</b><p>${esc(r.why)}</p><span class="count">${good ? `${r.passing} of ${r.total} products` : `${r.failing} of ${r.total} products need it`}</span></div></li>`;
  return `<section class="insights">
    <div><h2>What's working</h2><ul>${ins.strengths.map((r) => card(r, true)).join('') || '<li><p>Nothing stands out yet.</p></li>'}</ul></div>
    <div><h2>What's holding you back</h2><ul>${ins.weaknesses.map((r) => card(r, false)).join('') || '<li><p>Nothing major. Nice.</p></li>'}</ul></div>
  </section>`;
}
let deck = { items: [], i: 0 };
const short = (t) => String(t || '').split(/[;(]/)[0].replace(/[.\s]+$/, '');
const suggestionOf = (f) => (!fixable(f) && f.fix?.suggested ? f.fix.suggested : null);
const partialOf = (f) => (!fixable(f) && f.fix?.partial && f.fix?.patch ? f.fix : null);
const fieldLabel = { title: 'Title', tags: 'Tags', description: 'Description', colors: 'Colours', printMethod: 'Print method' };
function preview(k, v) {
  if (Array.isArray(v)) return k === 'tags' ? `${v.length} tags` : v.join(', ');
  const t = String(v).split('\n')[0];
  return k === 'description' ? 'a full description' : `“${t.length > 60 ? t.slice(0, 58) + '…' : t}”`;
}
function renderCard() {
  const el = $('#pcard'); if (!el) return;
  const { items, i } = deck;
  if (!items.length) { el.innerHTML = '<div class="itemcard"><p class="note">Every product looks good.</p></div>'; return; }
  const p = items[i];
  const fx = p.findings.filter(fixable);
  const sug = p.findings.filter((f) => suggestionOf(f) || partialOf(f));
  const ask = p.findings.filter((f) => !fixable(f) && !suggestionOf(f) && !partialOf(f));
  const img = p.image ? `<img src="${esc(p.image)}" alt="" onerror="this.outerHTML='<div class=&quot;noimg&quot;>No photo</div>'">` : '<div class="noimg">No photo</div>';
  const n = p.findings.length;
  const sugText = sug.map((f) => {
    const s = suggestionOf(f);
    if (!s) return short(f.fix.label);
    return Object.entries(s.values).map(([k, v]) => `${fieldLabel[k] || k}: ${preview(k, v)}`).join(' · ');
  }).join(' · ');
  const edits = sug.filter(suggestionOf).flatMap((f) => Object.entries(suggestionOf(f).values).map(([k, v]) => {
    const val = Array.isArray(v) ? v.join(', ') : String(v);
    const input = k === 'description' ? `<textarea rows="5" data-f="${esc(f.id)}" data-k="${esc(k)}">${esc(val)}</textarea>` : `<input data-f="${esc(f.id)}" data-k="${esc(k)}" value="${esc(val)}">`;
    return `<label><span>${esc(fieldLabel[k] || k)}</span>${input}</label>`;
  })).join('');
  const total = fx.length + sug.length;
  el.innerHTML = `<div class="itemcard">${img}
    <div class="pbody">
      <div class="pname">${esc(p.title)}</div>
      <div class="pcount">${n ? `${n} issue${n > 1 ? 's' : ''} with this item` : 'All fixed ✓'}</div>
      <p class="pline">${fx.length ? esc(fx.map((f) => short(f.fix.label)).join(' · ')) : '&nbsp;'}</p>
      <p class="pline sug">${sug.length ? '<b>I suggest</b> ' + esc(sugText) : ask.length ? '' : '&nbsp;'}${ask.length ? `<span class="ask">${sug.length ? ' · ' : ''}Needs you: ${esc(ask.map((f) => short(f.message)).join(' · '))}</span>` : ''}</p>
      <div class="pact">${total ? `<button class="btn primary" id="fixthis">Fix this item</button>` : ''}${edits ? '<button class="linkbtn" id="editsug">Edit suggestions</button>' : ''}${ask.length ? `<a class="needs" href="/#product/${encodeURIComponent(p.id)}">Add details</a>` : ''}</div>
    </div>
  </div>
  <div class="sugedit" id="sugedit" hidden>${edits}</div>
  <div class="pnav"><button class="btn secondary" id="prev" ${i ? '' : 'disabled'}>← Previous</button><span>${i + 1} of ${items.length}</span><button class="btn secondary" id="nxt" ${i < items.length - 1 ? '' : 'disabled'}>Next →</button></div>`;
  $('#prev').onclick = () => { deck.i--; renderCard(); };
  $('#nxt').onclick = () => { deck.i++; renderCard(); };
  if ($('#editsug')) $('#editsug').onclick = () => { const e = $('#sugedit'); e.hidden = !e.hidden; };
  if (new URLSearchParams(location.search).has('edit') && $('#sugedit')) $('#sugedit').hidden = false;
  if ($('#fixthis')) $('#fixthis').onclick = (e) => fixItem(e.target, p, sug);
}
async function refreshSummary() {
  const s = await tool('store_score', {});
  const left = deck.items.reduce((n, p) => n + p.findings.filter(fixable).length, 0);
  const ask = deck.items.reduce((n, p) => n + p.findings.filter((f) => !fixable(f)).length, 0);
  $('.verdict').textContent = verdict(s.score);
  $('.lead.tight').textContent = `${left} I can fix for you · ${ask} need a quick yes from you`;
  $('#fixall').textContent = `Fix all (${left})`; $('#fixall').disabled = !left;
  $('#foot').textContent = left ? `${left} fixes left that I can do for you.` : 'Everything I can fix is fixed.';
}
async function fixItem(b, p, sug) {
  b.disabled = true; b.textContent = 'Fixing…';
  try {
    if (p.findings.some(fixable)) await tool('apply_all_fixes', { productId: p.id });
    for (const f of sug) {
      const input = {};
      $$(`#sugedit [data-f="${CSS.escape(f.id)}"]`).forEach((x) => { input[x.dataset.k] = x.value; });
      await tool('apply_fix', { productId: p.id, findingId: f.id, input });
    }
    const done = new Set(sug.map((f) => f.id));
    p.findings = p.findings.filter((f) => !fixable(f) && !done.has(f.id));
    renderCard(); await refreshSummary();
    if (deck.i < deck.items.length - 1) setTimeout(() => { deck.i++; renderCard(); }, 700);
  } catch (e) { b.disabled = false; b.textContent = 'Try again'; flash(e.message); }
}
function flash(msg) {
  const el = $('#foot'); if (el) el.textContent = msg;
}

// ---------- 7 · choose what to list ----------
async function choose() {
  const items = await loadItems();
  const blockedOnEtsy = (p) => p.findings.some((f) => f.severity === 'blocker') || p.platforms?.etsy?.blocked;
  show(`<div class="screen" style="max-width:920px;gap:16px">
    <div class="listhead">
      <div><h1 class="q" style="font-size:30px">Choose what to list on Etsy</h1><p class="lead" style="margin:4px 0 0">Products with a blocker stay unticked until it's fixed.</p></div>
      <label class="check"><input type="checkbox" id="all"> Select all ready</label>
    </div>
    <div class="items">${items.map((p) => {
      const blocked = blockedOnEtsy(p);
      return `<label class="item" style="grid-template-columns:28px 64px 1fr;align-items:center;cursor:${blocked ? 'default' : 'pointer'}">
        <input type="checkbox" class="pick" value="${esc(p.id)}" ${blocked ? 'disabled' : 'checked'} style="width:18px;height:18px;accent-color:var(--accent)">
        ${p.image ? `<img src="${esc(p.image)}" alt="" loading="lazy">` : '<div class="noimg">No photo</div>'}
        <div><div class="name">${esc(p.title)}</div><span class="note">${blocked ? `Blocked: ${esc((p.findings.find((f) => f.severity === 'blocker') || {}).message || 'fix the blocker first')}` : `${p.price ? `€${esc(p.price)} · ` : ''}${p.findings.length ? `${p.findings.length} minor things left` : 'Ready'}`}</span></div>
      </label>`;
    }).join('')}</div>
    <div class="sticky"><button class="btn quiet" id="back">Back to fixes</button><span class="note" id="cnt"></span><button class="btn primary" id="list">List on Etsy</button></div>
  </div>`, 6);
  const count = () => { const n = $$('.pick:checked').length; $('#cnt').textContent = `${n} selected`; $('#list').disabled = !n; $('#list').textContent = `List ${n} on Etsy`; $('#all').checked = n && n === $$('.pick:not(:disabled)').length; };
  $$('.pick').forEach((c) => { c.onchange = count; });
  $('#all').onchange = (e) => { $$('.pick:not(:disabled)').forEach((c) => { c.checked = e.target.checked; }); count(); };
  count();
  back(fixList);
  $('#list').onclick = async (e) => {
    const ids = $$('.pick:checked').map((c) => c.value);
    e.target.disabled = true;
    let listed = 0;
    for (const id of ids) {
      e.target.textContent = `Listing ${listed + 1} of ${ids.length}…`;
      try { await tool('approve_draft', { productId: id, platform: 'etsy' }); await tool('publish_listing', { productId: id, platform: 'etsy' }); listed++; } catch { /* skipped: still has a blocker or no draft */ }
    }
    dashboard(listed);
  };
}

// ---------- 8 · done: grab a coffee ----------
const COFFEE = `<svg viewBox="0 0 200 170" aria-hidden="true"><path class="s" d="M78 46c-6-8 6-12 0-20"/><path class="s" d="M96 46c-6-8 6-12 0-20"/><path class="s" d="M114 46c-6-8 6-12 0-20"/>
  <path class="f" d="M52 60h96v34a40 40 0 0 1-40 40h-16a40 40 0 0 1-40-40z"/><path d="M148 70h10a16 16 0 0 1 0 32h-12"/><path class="a" d="M62 74h76"/>
  <path d="M30 150h140"/><path class="a" d="M86 98l10 10 18-20"/></svg>`;
async function dashboard(listed) {
  await tool('set_preferences', { onboarded: true }).catch(() => {});
  const [score, st] = await Promise.all([tool('store_score', {}), api('/api/state')]);
  const simulated = st.connected?.mode !== 'live';
  show(`<div class="screen" style="gap:16px">
    <div class="done-art">${spot('coffee', 190, COFFEE)}</div>
    <h1 class="q">Great, your products are live.</h1>
    <p class="lead">Grab a coffee. I'll keep an eye on your shop and tell you the moment something sells.</p>
    <div class="stats">
      <div class="stat"><b>${listed}</b><span>listed on Etsy</span></div>
      <div class="stat"><b>${score.score}</b><span>store score</span></div>
      <div class="stat"><b>${score.readyPerPlatform.etsy}</b><span>ready for Etsy</span></div>
    </div>
    <div class="row"><a class="btn primary" href="/#home">Open my store</a><a class="btn secondary" href="/#orders">Orders</a></div>
    ${simulated ? '<p class="hint">Demo mode: listings are simulated until your live Etsy shop is connected.</p>' : ''}
  </div>`);
  $('#steps').innerHTML = '';
  if (simulated) setTimeout(saleToast, calm ? 1500 : 6000);
}
async function saleToast() {
  startActivity({ firstDelay: 9000, every: 12000 });
  const orders = await tool('list_orders', { status: 'open' }).catch(() => []);
  const o = orders[0];
  if (!o) return;
  const item = o.items?.[0] || {};
  const prod = item.productId ? await tool('get_product', { productId: item.productId }).catch(() => null) : null;
  const img = prod?.images?.[0]?.src;
  const el = $('#sale');
  el.innerHTML = `${img ? `<img src="${esc(img)}" alt="">` : ''}<div><b>You made a sale!</b><small>${esc(item.title || prod?.title || 'An item')} sold on Etsy${o.total ? ` · €${esc(o.total)}` : ''}</small><small><a href="/#orders">How to ship it</a></small></div><button class="x" aria-label="Close">×</button>`;
  el.hidden = false;
  $('.x', el).onclick = () => { el.hidden = true; };
}

// ---------- start ----------
state = await api('/api/state').catch(() => ({}));
{
  const b = document.getElementById('startover');
  if (b && (state.counts?.products || state.onboarded)) {
    b.hidden = false;
    b.onclick = async () => {
      if (!window.confirm(`Start over?\n\nThis removes all ${state.counts?.products || 0} products and their orders from Prospr so you can onboard again.\nYour Etsy shop itself is not changed.`)) return;
      try { await api('/api/start-over', { confirm: 'start over' }); location.href = '/onboard.html'; } catch (e) { window.alert(`Couldn't start over: ${e.message}`); }
    };
  }
}
const qs = new URLSearchParams(location.search);
const go = { q1, q2, q3, etsy: etsySuccess, fix: fixList, choose, done: () => dashboard(qs.get('n') || 0) }[qs.get('screen')];
if (qs.get('src')) answers.source = qs.get('src');
if (qs.get('connected') === 'etsy') { state = await api('/api/state'); etsySuccess(); }
else if (qs.get('screen') === 'demo') { answers.source = 'demo'; work(); }
else if (state.onboarded && !qs.get('screen')) q1(); // already set up: "Add products" jumps straight to the source question
else (go || landing)();
