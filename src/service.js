import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { col, logActivity, getSetting, setSetting } from './db.js';
import { ruleChecks, score } from './checks.js';
import { reviewProduct as agentReview, templateReview } from './agent.js';
import { importFolder, importUrl, registerRoot } from './ingest.js';
import { PLATFORMS, PLATFORM_IDS, netAfterFees } from './platforms.js';
import * as etsy from './etsy.js';
import { claudeAvailable, askJson, standards } from './claude.js';
import { ROOT, addDays, pool, slug } from './util.js';

/**
 * Every operation the app offers. The REST API, the MCP server and the chat agent
 * all call these, so the UI and agents can always do the same things.
 */
export const events = new EventEmitter();
const SAMPLE_DIR = path.join(ROOT, 'sample-catalog');
const products = () => col('products');
const orders = () => col('orders');

// ---------- onboarding ----------

export async function onboardingState() {
  const list = await products().all();
  const conn = await etsy.connection();
  const reviewed = list.filter((p) => p.review?.at).length;
  return {
    connected: conn || (await getSetting('sources', [])).at(-1) || null,
    etsyLiveAvailable: etsy.etsyConfigured(),
    claude: claudeAvailable(),
    onboarded: !!(await getSetting('preferences', {})).onboardedAt,
    steps: {
      connect: !!conn || list.length > 0,
      import: list.length > 0,
      review: list.length > 0 && reviewed === list.length,
    },
    counts: { products: list.length, reviewed, orders: (await orders().all()).filter((o) => PLATFORM_IDS.includes(o.platform)).length },
  };
}

async function addSource(src) {
  const all = await getSetting('sources', []);
  await setSetting('sources', [...all.filter((s) => s.ref !== src.ref), src]);
}

/** Demo shop: the bundled sample catalog presented as an Etsy shop, plus sample orders. */
export async function connectDemoShop() {
  await setSetting('etsy', { mode: 'demo', shopName: 'Selerate Studio (demo)', shopUrl: null });
  await logActivity('connect', 'Connected the Etsy demo shop');
  return { shopName: 'Selerate Studio (demo)' };
}

export async function importCatalog({ source, ref } = {}) {
  let items;
  if (source === 'folder') { items = importFolder(ref); await addSource({ type: 'folder', ref }); }
  else if (source === 'url') { items = await importUrl(ref, { extractWithClaude: claudeAvailable() ? extractFromPage : null }); await addSource({ type: 'url', ref }); }
  else {
    const conn = await getSetting('etsy');
    if (!conn) throw new Error('Connect Etsy first (or use the demo shop)');
    if (conn.mode === 'live') items = await etsy.fetchListings();
    else {
      items = importFolder(SAMPLE_DIR).map((p, i) => ({ ...p, shopName: 'Selerate Studio', source: { type: 'etsy-demo', ref: 'demo' }, platforms: { etsy: { listingId: 4100000000 + i, state: 'active', url: null } } }));
      await seedDemoOrders(items);
    }
  }
  for (const p of items) {
    const prev = await products().get(p._id);
    await products().put(withChecks({ ...p, drafts: prev?.drafts, review: prev?.review, agentFindings: prev?.agentFindings, dismissed: prev?.dismissed }));
  }
  await logActivity('import', `Imported ${items.length} products from ${source === 'folder' ? ref : source === 'url' ? new URL(ref).hostname : 'Etsy'}`);
  events.emit('catalog.updated');
  return { imported: items.length, ids: items.map((p) => p._id) };
}

async function extractFromPage({ url, text, images }) {
  const out = await askJson({
    system: 'Extract the fashion products (t-shirts, jeans) offered on this web page. Only use facts on the page; leave unknown fields out.',
    content: `URL: ${url}\nImages on page: ${images.join(' ')}\n\nPage text:\n${text}`,
    schema: { type: 'object', additionalProperties: false, required: ['products'], properties: { products: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title'], properties: {
      title: { type: 'string' }, description: { type: 'string' }, price: { type: 'number' }, productType: { type: 'string', enum: ['t-shirt', 'jeans'] },
      sizes: { type: 'array', items: { type: 'string' } }, colors: { type: 'array', items: { type: 'string' } }, material: { type: 'string' }, brand: { type: 'string' }, images: { type: 'array', items: { type: 'string' } },
    } } } } },
    effort: 'low',
  });
  return out.products;
}

// ---------- catalog + checks ----------

function withChecks(p) {
  const dismissed = new Set(p.dismissed || []);
  const findings = [...ruleChecks(p), ...(p.agentFindings || []).filter((f) => f.status === 'open')]
    .map((f) => (dismissed.has(f.id) ? { ...f, status: 'dismissed' } : f));
  // A rule finding and an agent finding on the same principle+platform: keep both, rule first.
  return { ...p, findings, readiness: score(findings) };
}

const summary = (p) => ({
  id: p._id, title: p.title, productType: p.productType, image: p.images?.[0]?.src || null, price: p.price,
  score: p.readiness?.overall, status: p.readiness?.status, platforms: p.readiness?.platforms,
  openFindings: p.findings?.filter((f) => f.status === 'open').length || 0, reviewed: !!p.review?.at,
  source: p.source?.type, idea: !!p.idea,
});

export async function listProducts({ status } = {}) {
  const all = (await products().all()).map(summary);
  return status ? all.filter((p) => p.status === status) : all.sort((a, b) => a.score - b.score);
}

export async function getProduct(id) {
  const p = await products().get(id);
  if (!p) throw new Error(`No product ${id}`);
  return p;
}

export async function updateProduct(id, patch) {
  const p = await getProduct(id);
  const next = { ...p };
  for (const [k, v] of Object.entries(patch)) {
    if (k.includes('.')) { const [a, b] = k.split('.'); next[a] = { ...(next[a] || {}), [b]: v }; } else next[k] = v;
  }
  next.history = [...(p.history || []), { at: new Date().toISOString(), before: Object.fromEntries(Object.keys(patch).map((k) => [k, p[k]])) }].slice(-20);
  const saved = await products().put(withChecks(next));
  events.emit('product.updated', saved);
  return saved;
}

export async function undo(id) {
  const p = await getProduct(id);
  const last = p.history?.at(-1);
  if (!last) throw new Error('Nothing to undo');
  const saved = await products().put(withChecks({ ...p, ...last.before, history: p.history.slice(0, -1) }));
  await logActivity('undo', `Undid the last change to ${p.title}`, { productId: id });
  return saved;
}

/** One-click fix. `input` carries the seller's values for fixes that need them. */
export async function applyFix(productId, findingId, input = {}) {
  const p = await getProduct(productId);
  const f = p.findings.find((x) => x.id === findingId);
  if (!f) throw new Error(`No finding ${findingId} on ${productId}`);
  if (!f.fix) throw new Error('This finding has no automatic fix');
  let patch;
  if (f.fix.suggested && !(f.fix.patch && !f.fix.partial)) {
    patch = { ...f.fix.suggested.values };
    for (const [k, v] of Object.entries(input)) {
      if (v == null || v === '') continue;
      patch[k] = ['colors', 'sizes', 'tags'].includes(k) && typeof v === 'string' ? v.split(',').map((x) => x.trim()).filter(Boolean) : v;
    }
  } else if (f.fix.patch) patch = { ...f.fix.patch };
  else if (f.fix.needsInput) {
    patch = {};
    for (const k of f.fix.needsInput) {
      if (input[k] == null || input[k] === '') throw new Error(`Needs a value for "${k}"`);
      patch[k] = ['colors', 'sizes', 'tags'].includes(k) && typeof input[k] === 'string' ? input[k].split(',').map((s) => s.trim()).filter(Boolean) : input[k];
    }
    if (input.licenseNote) patch.licensed = true;
  } else if (f.fix.agent) {
    return reviewProduct(productId);
  }
  if (patch.addSizeChartImage) {
    delete patch.addSizeChartImage;
    patch.images = [...(p.images || []), { src: `/api/products/${encodeURIComponent(productId)}/size-chart.svg`, generated: true }];
  }
  const agentFindings = (p.agentFindings || []).map((x) => (x.id === findingId ? { ...x, status: 'fixed' } : x));
  const saved = await updateProduct(productId, { ...patch, agentFindings });
  await logActivity('fix', `${f.principle}: ${f.fix.label} on "${saved.title}"`, { productId });
  return { applied: patch, product: summary(saved) };
}

export async function dismissFinding(productId, findingId) {
  const p = await getProduct(productId);
  const saved = await products().put(withChecks({ ...p, dismissed: [...new Set([...(p.dismissed || []), findingId])] }));
  return summary(saved);
}

/** Apply every fix that needs no input from the seller. */
export async function applyAllFixes(productId) {
  let p = await getProduct(productId);
  const done = [];
  for (let i = 0; i < 30; i++) {
    const f = p.findings.find((x) => x.status === 'open' && x.fix?.patch && !x.fix.partial && !done.includes(x.id));
    if (!f) break;
    done.push(f.id);
    await applyFix(productId, f.id);
    p = await getProduct(productId);
  }
  return { applied: done.length, product: summary(p) };
}

// What each principle means on Etsy, for the catalog-wide summary.
const WHY = {
  T1: ['Clear product names', 'Etsy search reads the first words of a title first.'],
  T3: ['Original artwork', 'Brand or character art gets listings taken down.'],
  T4: ['Sizes and size charts', 'Fit is the top reason clothes get returned.'],
  T5: ['Plain colour names', 'Buyers filter by basic colours, not fancy names.'],
  T6: ['Fabric and weight', 'Material is a search filter on Etsy.'],
  T7: ['Fit and cut', 'Unisex or fitted decides the category buyers browse.'],
  T8: ['Care instructions', 'Missing care info makes a listing look unfinished.'],
  T9: ['Print method', 'DTG or screen print tells buyers how it will last.'],
  T10: ['Enough photos', '90% of Etsy buyers say photos drive their decision.'],
  T13: ['Descriptions that answer questions', 'Answer fit, fabric and care before they ask.'],
  T14: ['Search tags', '13 tags = 13 ways to be found. Empty ones are lost traffic.'],
  T16: ['Prices that make money', 'Etsy keeps about 10% + €0.20 a sale. Price for it.'],
  T17: ['Stock and production time', 'No stock or dispatch time means no sale.'],
  CAT: ['Right category', 'Wrong category means invisible in filters.'],
};
/** Catalog-wide strengths and weaknesses, judged against what works on Etsy. */
export async function catalogInsights() {
  const all = (await products().all()).filter((p) => !p.idea);
  const n = all.length;
  if (!n) return { total: 0, strengths: [], weaknesses: [] };
  const rows = Object.entries(WHY).map(([id, [name, why]]) => {
    const failing = all.filter((p) => (p.findings || []).some((f) => f.status === 'open' && f.principle === id && (f.platform === 'all' || f.platform === 'etsy')));
    return { principle: id, name, why, failing: failing.length, passing: n - failing.length, total: n, examples: failing.slice(0, 3).map((p) => p.title) };
  });
  const weaknesses = rows.filter((r) => r.failing).sort((a, b) => b.failing - a.failing).slice(0, 3);
  const strengths = rows.filter((r) => r.passing / n >= 0.8).sort((a, b) => b.passing - a.passing || a.principle.localeCompare(b.principle)).slice(0, 3);
  return { total: n, strengths, weaknesses };
}

/** Apply every no-input fix on every product. */
export async function fixAllProducts() {
  let applied = 0, products_ = 0;
  for (const p of await products().all()) {
    if (!(p.findings || []).some((f) => f.status === 'open' && f.fix?.patch && !f.fix.partial)) continue;
    const r = await applyAllFixes(p._id);
    applied += r.applied; if (r.applied) products_++;
  }
  await logActivity('fix', `Fixed ${applied} issues across ${products_} products`);
  return { applied, products: products_ };
}

/** Catalog-wide view of what to fix: findings grouped by principle, with how many products a one-click fix covers. */
export async function topFixes(limit = 5) {
  const all = await products().all();
  const groups = new Map();
  for (const p of all) for (const f of p.findings || []) {
    if (f.status !== 'open') continue;
    const key = `${f.principle}|${f.fix?.label || f.message}`;
    const g = groups.get(key) || { principle: f.principle, severity: f.severity, label: f.fix?.patch && !f.fix.partial ? f.fix.label : null, example: f.message, products: [], fixable: 0 };
    g.products.push(p._id);
    if (f.fix?.patch && !f.fix.partial) g.fixable++;
    groups.set(key, g);
  }
  const rank = { blocker: 0, major: 1, minor: 2 };
  return [...groups.values()].sort((a, b) => rank[a.severity] - rank[b.severity] || b.products.length - a.products.length).slice(0, limit)
    .map((g) => ({ ...g, count: g.products.length }));
}

/** Apply the same one-click fix (by principle) on every product that has it open. */
export async function applyFixEverywhere(principle) {
  const all = await products().all();
  let n = 0;
  for (const p of all) {
    for (const f of (p.findings || []).filter((x) => x.status === 'open' && x.principle === principle && x.fix?.patch && !x.fix.partial)) {
      try { await applyFix(p._id, f.id); n++; } catch { /* changed meanwhile */ }
    }
  }
  await logActivity('fix', `Applied ${principle} fixes on ${n} products`);
  return { applied: n };
}

export async function setPreferences({ sellOn, onboarded } = {}) {
  const prefs = { ...(await getSetting('preferences', {})) };
  if (onboarded) prefs.onboardedAt = new Date().toISOString();
  if (sellOn) prefs.sellOn = sellOn.filter((x) => PLATFORM_IDS.includes(x));
  await setSetting('preferences', prefs);
  return prefs;
}
export const getPreferences = () => getSetting('preferences', {});

export async function storeScore() {
  const all = await products().all();
  if (!all.length) return null;
  const by = (s) => all.filter((p) => p.readiness?.status === s).length;
  const plat = Object.fromEntries(PLATFORM_IDS.map((pid) => [pid, all.filter((p) => !p.readiness?.platforms?.[pid]?.blocked).length]));
  return { score: Math.round(all.reduce((s, p) => s + (p.readiness?.overall || 0), 0) / all.length), total: all.length, on_track: by('on_track'), needs_work: by('needs_work'), blocked: by('blocked'), readyPerPlatform: plat };
}

// If the model provider fails with a quota/auth/limit error, stop calling it for a while.
let llmDownUntil = 0;
const llmUsable = () => claudeAvailable() && Date.now() > llmDownUntil;
function llmFailed() { llmDownUntil = Date.now() + 5 * 60 * 1000; } // any model error: use rule checks for 5 min

export async function reviewProduct(id, log) {
  const p = await getProduct(id);
  const rules = ruleChecks(p);
  await logActivity('agent', `Reviewing "${p.title}"`, { productId: id });
  const say = (m) => { log?.(m); logActivity('agent', m, { productId: id }); };
  let r;
  if (!llmUsable()) r = templateReview(p);
  else {
    // The model step is optional: on an error or a slow answer, fall back to the rule-based review so progress never stalls.
    try { r = await Promise.race([agentReview(p, rules, say), new Promise((_, rej) => setTimeout(() => rej(new Error('model timed out')), 60000))]); }
    catch (e) { llmFailed(e); say(`AI review unavailable (${e.message.slice(0, 120)}); used the rule checks`); r = templateReview(p); }
  }
  const saved = await products().put(withChecks({ ...p, agentFindings: r.findings, drafts: { ...(p.drafts || {}), ...r.drafts }, review: { at: new Date().toISOString(), by: r.by, summary: r.summary } }));
  events.emit('product.updated', saved);
  return { product: summary(saved), summary: r.summary, findings: r.findings.length, drafts: Object.keys(r.drafts) };
}

export async function reviewAll({ onlyUnreviewed = true } = {}) {
  const list = (await products().all()).filter((p) => !onlyUnreviewed || !p.review?.at);
  await logActivity('agent', `Reviewing ${list.length} products`);
  const res = await pool(list, claudeAvailable() ? 4 : 8, (p) => reviewProduct(p._id).catch((e) => ({ id: p._id, error: e.message })));
  return { reviewed: res.length, errors: res.filter((r) => r.error) };
}

export async function updateDraft(productId, platform, patch) {
  const p = await getProduct(productId);
  if (!p.drafts?.[platform]) throw new Error(`No ${platform} draft yet; review the product first`);
  return updateProduct(productId, { [`drafts.${platform}`]: { ...p.drafts[platform], ...patch } });
}

/** Approve = the seller has checked it. Publishing to a marketplace is a separate click. */
export async function approveDraft(productId, platform) {
  const p = await getProduct(productId);
  const d = p.drafts?.[platform];
  if (!d) throw new Error(`No ${platform} draft`);
  const blockers = p.findings.filter((f) => f.status === 'open' && f.severity === 'blocker' && (f.platform === 'all' || f.platform === platform));
  if (blockers.length) throw new Error(`Fix the blockers first: ${blockers.map((b) => b.principle).join(', ')}`);
  await updateProduct(productId, { [`drafts.${platform}`]: { ...d, status: 'approved', approvedAt: new Date().toISOString() } });
  await logActivity('approve', `Approved the ${PLATFORMS[platform].name} listing for "${p.title}"`, { productId });
  return { ok: true };
}

/** Publish an approved draft. Live Etsy listings are updated through the API; other channels are simulated here. */
export async function publishDraft(productId, platform) {
  const p = await getProduct(productId);
  const d = p.drafts?.[platform];
  if (d?.status !== 'approved') throw new Error('Approve the draft first');
  const conn = await getSetting('etsy');
  let result;
  if (platform === 'etsy' && conn?.mode === 'live' && p.platforms?.etsy?.listingId) {
    await etsy.pushListing(p.platforms.etsy.listingId, d);
    result = { mode: 'live', listingId: p.platforms.etsy.listingId };
  } else {
    result = { mode: 'simulated', listingId: `${platform}-${slug(p._id)}` };
  }
  await updateProduct(productId, { [`drafts.${platform}`]: { ...d, status: 'published', publishedAt: new Date().toISOString(), ...result }, [`platforms.${platform}`]: { ...(p.platforms?.[platform] || {}), listingId: result.listingId, state: 'active' } });
  await logActivity('publish', `${result.mode === 'live' ? 'Updated' : 'Published (simulated)'} "${d.title}" on ${PLATFORMS[platform].name}`, { productId });
  return result;
}

/** Save one product to the live Etsy shop as a DRAFT (not published, not visible to buyers). */
export async function createEtsySampleDraft(productId) {
  const all = await products().all();
  const p = productId ? await getProduct(productId) : all.filter((x) => !x.idea).sort((a, b) => (b.readiness?.overall || 0) - (a.readiness?.overall || 0))[0];
  if (!p) throw new Error('Import products first');
  const d = p.drafts?.etsy || {};
  const r = await etsy.createDraftListing({ title: d.title || p.title, description: d.description || p.description, tags: d.tags || p.tags || [], price: p.price, quantity: p.stock || 1, productType: p.productType });
  await updateProduct(p._id, { 'platforms.etsy': { ...(p.platforms?.etsy || {}), draftListingId: r.listingId, state: 'draft' } });
  await logActivity('publish', `Saved "${p.title}" to Etsy as a draft (not published)`, { productId: p._id });
  return { productId: p._id, title: p.title, ...r };
}

// ---------- platform analysis ----------

const market = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'market-sample.json'), 'utf8'));
const words = (s) => String(s || '').toLowerCase().match(/[a-z0-9]+/g) || [];
const STOP = new Set(['t', 'shirt', 'shirts', 'tee', 'tees', 'the', 'for', 'and', 'with', 'of', 'a', 'women', 'womens', 'mens', 'men']);

export async function getGaps({ platform } = {}) {
  const cached = await getSetting('gaps');
  const list = cached || (await computeGaps());
  return platform ? list.filter((g) => g.platform === platform) : list;
}

/** Compare the catalog with what sells and what buyers search for but don't find. */
export async function computeGaps() {
  const cat = await products().all();
  const m = market();
  const docs = cat.map((p) => ({ id: p._id, title: p.title, w: new Set(words(`${p.title} ${(p.tags || []).join(' ')} ${p.fit || ''} ${p.productType}`)) }));
  const gaps = [];
  for (const pid of PLATFORM_IDS) {
    const mk = m[pid];
    for (const [kind, list] of [['null_search', mk.nullSearches], ['best_seller', mk.bestSellers]]) {
      for (const q of list) {
        const qw = words(q.query).filter((w) => !STOP.has(w));
        const ranked = docs.map((d) => ({ ...d, hit: qw.filter((w) => d.w.has(w)).length / (qw.length || 1) })).sort((a, b) => b.hit - a.hit);
        const best = ranked[0];
        const id = `${pid}-${slug(q.query)}`;
        if (best && best.hit >= 0.5) {
          let tag = '';
          for (const w of q.query.split(/\s+/)) { if ((tag ? `${tag} ${w}` : w).length > 20) break; tag = tag ? `${tag} ${w}` : w; }
          gaps.push({ id, platform: pid, kind, query: q.query, monthlySearches: q.monthlySearches, results: q.results, avgPrice: q.avgPrice, sample: true,
            match: { productId: best.id, title: best.title, coverage: Math.round(best.hit * 100) },
            recommendation: `"${best.title}" is close. Add "${q.query}" to its ${pid === 'etsy' ? 'tags and title' : 'title and search terms'} so it shows up for this search.${q.why ? ` What sells: ${q.why}.` : ''}`,
            action: { label: `Add "${tag}" to ${pid === 'etsy' ? 'tags' : 'keywords'}`, kind: 'tag', productId: best.id, tag } });
        } else {
          gaps.push({ id, platform: pid, kind, query: q.query, monthlySearches: q.monthlySearches, results: q.results, avgPrice: q.avgPrice, sample: true,
            recommendation: kind === 'null_search'
              ? `Nothing in your catalog matches. ${q.monthlySearches?.toLocaleString()} searches a month find only ${q.results} listings: a product for this search would face little competition.`
              : `A best-selling search on ${PLATFORMS[pid].name} you have nothing for.${q.why ? ` What sells: ${q.why}.` : ''}`,
            action: { label: 'Add as product idea', kind: 'idea', query: q.query } });
        }
      }
    }
    const have = new Set(docs.flatMap((d) => [...d.w]));
    for (const attr of mk.attributesBuyersFilterOn) {
      if (!words(attr).some((w) => have.has(w))) {
        gaps.push({ id: `${pid}-attr-${slug(attr)}`, platform: pid, kind: 'attribute', query: attr, sample: true,
          recommendation: `Buyers on ${PLATFORMS[pid].name} filter on "${attr}" and none of your listings mention it. If any of your products qualify, say so in the title or tags.`,
          action: null });
      }
    }
  }
  if (claudeAvailable() && cat.length) {
    try { await sharpenGaps(gaps, cat); } catch (e) { console.warn('gap analysis by Claude failed:', e.message); }
  }
  await setSetting('gaps', gaps);
  events.emit('gaps.updated', gaps);
  return gaps;
}

async function sharpenGaps(gaps, cat) {
  const catalog = cat.map((p) => `${p._id}: ${p.title} [${p.productType}] tags: ${(p.tags || []).join(', ')}`).join('\n');
  const out = await askJson({
    system: `You advise a small fashion seller. For each gap, write one or two concrete sentences: what exactly to make or change (design idea, blank, sizes, colours, price point) and why it would sell on that platform. Use the platform files.\n\n${standards()}`,
    content: `Catalog:\n${catalog}\n\nGaps (sample market data):\n${JSON.stringify(gaps.map(({ id, platform, kind, query, monthlySearches, results, avgPrice, match }) => ({ id, platform, kind, query, monthlySearches, results, avgPrice, match: match?.title })))}`,
    schema: { type: 'object', additionalProperties: false, required: ['gaps'], properties: { gaps: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['id', 'recommendation'], properties: { id: { type: 'string' }, recommendation: { type: 'string' } } } } } },
    effort: 'low',
  });
  for (const g of out.gaps) { const t = gaps.find((x) => x.id === g.id); if (t) { t.recommendation = g.recommendation; t.by = 'claude'; } }
}

export async function applyGap(gapId) {
  const g = (await getGaps()).find((x) => x.id === gapId);
  if (!g?.action) throw new Error('This gap has no one-click action');
  if (g.action.kind === 'tag') {
    const p = await getProduct(g.action.productId);
    if ((p.tags || []).some((t) => t.toLowerCase() === g.action.tag.toLowerCase())) return { ok: true, note: 'already there' };
    const tags = [...(p.tags || [])];
    if (tags.length >= 13) tags.pop();
    tags.unshift(g.action.tag);
    await updateProduct(p._id, { tags });
    await logActivity('gap', `Added "${g.action.tag}" to "${p.title}" for ${PLATFORMS[g.platform].name} search`, { productId: p._id });
  } else if (g.action.kind === 'idea') {
    const id = `idea-${slug(g.query)}`;
    const isJeans = /jean|denim|inseam/i.test(g.query);
    await products().put(withChecks({ _id: id, idea: true, title: g.query.replace(/\b\w/g, (c) => c.toUpperCase()), productType: isJeans ? 'jeans' : 't-shirt', description: `Product idea from ${PLATFORMS[g.platform].name} demand: ${g.recommendation}`, tags: [], images: [], source: { type: 'idea', ref: g.id }, importedAt: new Date().toISOString() }));
    await logActivity('gap', `Added product idea "${g.query}" from ${PLATFORMS[g.platform].name} demand`, { productId: id });
  }
  const all = (await getGaps()).map((x) => (x.id === gapId ? { ...x, done: true } : x));
  await setSetting('gaps', all);
  return { ok: true };
}

export async function platformAnalysis(platform) {
  const r = PLATFORMS[platform];
  if (!r) throw new Error(`Unknown platform ${platform}`);
  if (!PLATFORM_IDS.includes(platform)) throw new Error(`${r.name} is coming soon`);
  const cat = await products().all();
  const fit = { great: 0, good: 0, weak: 0, ineligible: 0, notReviewed: 0 };
  for (const p of cat) fit[p.drafts?.[platform]?.fit || 'notReviewed']++;
  const m = market()[platform];
  return {
    platform, name: r.name, rules: { titleMax: r.titleMax, tagsMax: r.tagsMax, photosMin: r.photosMin, requires: r.requires },
    ready: cat.filter((p) => !p.readiness?.platforms?.[platform]?.blocked).length, total: cat.length, fit,
    bestSellers: m.bestSellers, nullSearches: m.nullSearches, filters: m.attributesBuyersFilterOn,
    gaps: await getGaps({ platform }), sample: true, doc: fs.readFileSync(path.join(ROOT, 'principles', 'platforms', `${platform}.md`), 'utf8'),
  };
}

// ---------- orders ----------

async function seedDemoOrders(items) {
  const now = Date.now();
  const pick = (i) => items[i % items.length];
  const demo = [
    { platform: 'etsy', buyer: 'Maya R.', i: 0, size: 'M', h: 30, ship: { city: 'Portland', state: 'OR', country: 'US' }, gift: true, note: 'It\'s a birthday gift, could you skip the receipt?' },
    { platform: 'etsy', buyer: 'Tom B.', i: 10, size: 'L', h: 52, ship: { city: 'Leeds', state: '', country: 'GB' } },
    { platform: 'etsy', buyer: 'denimhunter88', i: 19, size: '32x32', h: 20, ship: { city: 'Austin', state: 'TX', country: 'US' } },
    { platform: 'etsy', buyer: 'Marisol R.', i: 1, size: 'XL', h: 6, ship: { city: 'Columbus', state: 'OH', country: 'US' }, qty: 2 },
    { platform: 'etsy', buyer: 'kj_vintage', i: 14, size: 'S', h: 70, ship: { city: 'Toronto', state: 'ON', country: 'CA' } },
    { platform: 'etsy', buyer: 'Priya S.', i: 4, size: '2XL', h: 3, ship: { city: 'Raleigh', state: 'NC', country: 'US' } },
  ];
  for (const [k, o] of demo.entries()) {
    const p = pick(o.i);
    await orders().put({
      _id: `${o.platform}-demo-${k + 1}`, platform: o.platform, externalId: `${o.platform.toUpperCase()}-${10230 + k}`, buyer: o.buyer, shipTo: o.ship,
      items: [{ title: p.title, productId: p._id, qty: o.qty || 1, size: o.size, color: p.colors?.[0] }],
      total: +((p.price || 25) * (o.qty || 1)).toFixed(2), createdAt: new Date(now - o.h * 3600e3).toISOString(), status: 'open', gift: !!o.gift, note: o.note || '', demo: true,
    });
  }
}

export async function syncOrders() {
  const conn = await getSetting('etsy');
  if (conn?.mode === 'live') {
    const live = await etsy.fetchOrders();
    for (const o of live) { const prev = await orders().get(o._id); await orders().put({ ...o, steps: prev?.steps, status: prev?.status === 'shipped' ? 'shipped' : o.status }); }
    await logActivity('orders', `Pulled ${live.length} open orders from Etsy`);
  }
  return listOrders();
}

export async function listOrders({ status } = {}) {
  const all = await orders().all();
  const withPlans = await Promise.all(all.map(async (o) => ({ ...o, plan: await fulfilmentPlan(o) })));
  return withPlans.filter((o) => PLATFORM_IDS.includes(o.platform) && (!status || o.status === status)).sort((a, b) => (a.plan.shipBy < b.plan.shipBy ? -1 : 1));
}

/** How to fulfil one order: ship-by date, carrier, packing and the platform's steps. */
export async function fulfilmentPlan(orderOrId) {
  const o = typeof orderOrId === 'string' ? await orders().get(orderOrId) : orderOrId;
  if (!o) throw new Error('No such order');
  const r = PLATFORMS[o.platform];
  const prods = await Promise.all(o.items.map((it) => products().get(it.productId)));
  const handling = Math.max(r.shipping.handlingDefault, ...prods.map((p) => p?.processingDays || 0));
  const shipBy = o.items.find((i) => i.shipBy)?.shipBy || addDays(o.createdAt, handling);
  const daysLeft = Math.ceil((new Date(shipBy) - new Date(new Date().toISOString().slice(0, 10))) / 86400e3);
  const jeans = o.items.some((it, i) => prods[i]?.productType === 'jeans');
  const qty = o.items.reduce((s, it) => s + (it.qty || 1), 0);
  const oz = qty * (jeans ? 22 : 6) + 2;
  const intl = o.shipTo?.country && o.shipTo.country !== 'US';
  const carrier = intl
    ? (o.platform === 'ebay' ? 'eBay International Shipping (eBay handles customs from its US hub)' : o.platform === 'etsy' ? 'USPS First-Class Package International via Etsy labels; add a customs form (HS code 6109.10 for cotton tees, 6203.42 for jeans)' : 'Amazon Buy Shipping, international service')
    : oz <= 15.9 ? 'USPS Ground Advantage, under 1 lb (about $5)' : 'USPS Ground Advantage 1-2 lb, or Priority Mail Flat Rate padded envelope if it fits';
  const stockIssues = o.items.filter((it, i) => prods[i] && prods[i].stock === 0).map((it) => it.title);
  const steps = [
    ...(stockIssues.length ? [`Out of stock: ${stockIssues.join(', ')}. Make or reorder it now, or message the buyer with a new date`] : []),
    `Pick ${o.items.map((it) => `${it.qty || 1}× ${it.title}${it.size ? `, size ${it.size}` : ''}${it.color ? `, ${it.color}` : ''}`).join('; ')}`,
    `Check the size label against the order${jeans ? ' (waist and inseam)' : ''}, fold ${jeans ? 'in thirds' : 'print-side in'} and bag in a ${oz > 16 ? '12×15.5"' : '10×13"'} poly mailer`,
    ...(o.gift ? ['Gift order: leave out the packing slip with prices and add a gift note'] : []),
    ...(o.note ? [`Buyer note: "${o.note}"`] : []),
    `Ship with ${carrier}. Estimated weight ${Math.ceil(oz)} oz`,
    ...r.shipping.steps,
  ].map((text, i) => ({ id: `s${i}`, text, done: !!o.steps?.[`s${i}`] }));
  return { shipBy, daysLeft, urgency: daysLeft < 0 ? 'late' : daysLeft <= 1 ? 'today' : 'ok', carrier, weightOz: Math.ceil(oz), steps };
}

export async function markOrderStep(orderId, stepId, done = true) {
  const o = await orders().get(orderId);
  if (!o) throw new Error('No such order');
  const steps = { ...(o.steps || {}), [stepId]: done };
  await orders().patch(orderId, { steps });
  return fulfilmentPlan({ ...o, steps });
}

export async function markShipped(orderId, tracking = '') {
  const o = await orders().get(orderId);
  if (!o) throw new Error('No such order');
  await orders().patch(orderId, { status: 'shipped', tracking, shippedAt: new Date().toISOString() });
  await logActivity('orders', `Marked ${o.externalId} shipped${tracking ? ` (${tracking})` : ''}${o.platform === 'etsy' ? '' : ' here; confirm it on ' + PLATFORMS[o.platform].name}`);
  return { ok: true };
}

export function principles() {
  return standards();
}

export { netAfterFees };

/**
 * Shop activity feed with a proactive recommendation per event.
 * DEMO DATA: Etsy's API doesn't expose views, favourites or baskets per listing in real time,
 * so these events are simulated from the real catalog until stats are connected.
 */
export async function shopActivity({ count = 6 } = {}) {
  const all = (await products().all()).filter((p) => !p.idea);
  if (!all.length) return { demo: true, events: [] };
  const pick = () => { const p = all[Math.floor(Math.random() * all.length)]; return { ...p, title: String(p.title || 'An item').split(/,| \| | - /)[0].trim() }; };
  const n = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const kinds = [
    (p) => { const v = n(18, 60); return { type: 'viewed', icon: 'eye', headline: `${v} people viewed ${p.title}`, detail: 'today, but nobody favourited it yet',
      recommendation: 'Views without favourites usually means the first photo or price is putting people off. Try a cleaner first photo.',
      action: { label: 'Open product', href: `/#product/${p._id}` } }; },
    (p) => { const f = n(3, 9); const price = Number(p.price) || 0; const np = Math.max(1, Math.round(price * 0.9 * 100) / 100);
      return { type: 'wishlisted', icon: 'heart', headline: `${f} people favourited ${p.title}`, detail: 'this week',
        recommendation: price ? `They're interested but waiting. A 10% offer (€${price} to €${np}) often converts favourites into sales.` : 'Send them a small offer to turn favourites into sales.',
        action: price ? { label: `Lower to €${np}`, tool: 'update_product', args: { productId: p._id, patch: { price: np } } } : null }; },
    (p) => { const c = n(2, 4); return { type: 'basket', icon: 'cart', headline: `${p.title} is in ${c} baskets`, detail: 'not checked out yet',
      recommendation: 'Free shipping is the most common reason buyers finish checkout on Etsy. Consider building it into the price.',
      action: { label: 'Open product', href: `/#product/${p._id}` } }; },
    (p) => { const q = ['oversized vintage tee', 'organic cotton t-shirt', 'minimalist graphic tee', 'relaxed fit jeans', 'gift for him t-shirt'][n(0, 4)];
      const has = (p.tags || []).some((t) => t.toLowerCase() === q);
      return { type: 'searched', icon: 'search', headline: `Someone found ${p.title} by searching "${q}"`, detail: 'a search buyers use often',
        recommendation: has ? 'This search is already one of your tags. Nice.' : `Add "${q}" as a tag so it ranks higher for this search.`,
        action: has ? null : { label: 'Add tag', tool: 'update_product', args: { productId: p._id, patch: { tags: [...(p.tags || []), q].slice(0, 13) } } } }; },
    (p) => ({ type: 'sold', icon: 'bag', headline: `You sold ${p.title}`, detail: `€${p.price ?? ''} · ship by ${addDays(new Date().toISOString(), 3).slice(0, 10)}`,
      recommendation: (p.stock ?? 1) <= 2 ? `Only ${p.stock ?? 1} left. Restock before it sells out.` : 'Pack it today: fast dispatch helps your Etsy search ranking.',
      action: { label: 'How to ship it', href: '/#orders' } }),
  ];
  const events = Array.from({ length: count }, (_, i) => {
    const p = pick();
    return { id: `act-${Date.now()}-${i}`, at: new Date(Date.now() - i * n(2, 9) * 60000).toISOString(), productId: p._id, image: p.images?.[0]?.src || null, ...kinds[n(0, kinds.length - 1)](p) };
  });
  return { demo: true, events };
}

/** Re-run the rule checks on every product (after the checks themselves change). */
export async function recheckAll() {
  let n = 0;
  for (const p of await products().all()) { await products().put(withChecks(p)); n++; }
  // Demo orders from before eBay/Amazon became "coming soon" move to Etsy; real ones are only hidden.
  for (const o of await orders().all()) {
    if (o.demo && !PLATFORM_IDS.includes(o.platform)) await orders().put({ ...o, platform: 'etsy', externalId: String(o.externalId).replace(/^[A-Z]+/, 'ETSY'), buyer: o.buyer === 'Amazon customer' ? 'Marisol R.' : o.buyer });
  }
  return n;
}

/**
 * Start over: delete this app's own products, orders, analyses and activity, and
 * forget onboarding, so it can run again. Never touches the Etsy shop itself, and keeps
 * a live Etsy connection (only the demo shop is forgotten). UI only, not an MCP tool.
 */
export async function startOver() {
  const counts = { products: (await products().all()).length, orders: (await orders().all()).length };
  for (const name of ['products', 'orders', 'analyses', 'activity']) await col(name).clear();
  for (const key of ['preferences', 'sources', 'gaps']) await col('settings').remove(key);
  const conn = await getSetting('etsy');
  if (conn && conn.mode !== 'live') await col('settings').remove('etsy');
  await logActivity('reset', `Started over: removed ${counts.products} products and ${counts.orders} orders`);
  return { ok: true, removed: counts, keptEtsyConnection: conn?.mode === 'live' };
}

/** Dashboard: 2-3 simple recommendations the seller approves or dismisses. */
export async function recommendations() {
  const dismissed = await getSetting('dismissedRecs', []);
  const seen = new Set();
  const groups = (await topFixes(30)).filter((g) => !dismissed.includes(`fix-${g.principle}`) && !dismissed.includes(`ask-${g.principle}`))
    .filter((g) => { const k = `${g.fixable > 0}-${g.principle}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const out = [];
  for (const g of groups.filter((x) => x.fixable > 0).slice(0, 2)) {
    out.push({ id: `fix-${g.principle}`, title: `${g.label} on ${g.fixable} product${g.fixable > 1 ? 's' : ''}`, why: WHY[g.principle]?.[1] || g.example,
      approve: { label: 'Do it', tool: 'apply_fix_everywhere', args: { principle: g.principle } } });
  }
  const ask = groups.find((x) => x.fixable === 0 && x.severity === 'blocker');
  if (ask) out.push({ id: `ask-${ask.principle}`, title: `Check ${ask.count} product${ask.count > 1 ? 's' : ''}: ${ask.example.split(/[;.]/)[0].toLowerCase()}`, why: WHY[ask.principle]?.[1] || 'Only you can confirm this.',
    approve: { label: 'Review', href: `/#product/${encodeURIComponent(ask.products[0])}` } });
  return out.slice(0, 3);
}
export async function dismissRecommendation(id) {
  const d = await getSetting('dismissedRecs', []);
  await setSetting('dismissedRecs', [...new Set([...d, id])]);
  return { ok: true };
}

/**
 * Shop stats for the dashboard: daily views, favourites, orders and revenue, last 30 days.
 * Etsy's API doesn't share listing views, so this is SAMPLE data (seeded, stable per day) until
 * shop stats are connected; the UI labels it.
 */
export async function shopStats() {
  const days = 30, out = [];
  const seed = (n) => { const x = Math.sin(n * 9301 + 49297) * 233280; return x - Math.floor(x); };
  const today = new Date(); today.setUTCHours(0, 0, 0, 0);
  const n = Math.max(1, (await products().all()).length);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 864e5);
    const k = Math.floor(d.getTime() / 864e5);
    const trend = 1 + (days - i) / days * 0.6;
    const weekend = [0, 6].includes(d.getUTCDay()) ? 1.25 : 1;
    const views = Math.round(n * 2.2 * trend * weekend * (0.75 + seed(k) * 0.5));
    const favorites = Math.round(views * (0.05 + seed(k + 1) * 0.04));
    const orders = Math.round(views * (0.012 + seed(k + 2) * 0.02));
    out.push({ date: d.toISOString().slice(0, 10), views, favorites, orders, revenue: Math.round(orders * (22 + seed(k + 3) * 12)) });
  }
  const sum = (a, f) => a.reduce((s, x) => s + x[f], 0);
  const last = out.slice(-7), prev = out.slice(-14, -7);
  const change = (f) => { const a = sum(last, f), b = sum(prev, f); return b ? Math.round((a - b) / b * 100) : 0; };
  return { sample: true, days: out, week: { views: sum(last, 'views'), favorites: sum(last, 'favorites'), orders: sum(last, 'orders'), revenue: sum(last, 'revenue') },
    change: { views: change('views'), favorites: change('favorites'), orders: change('orders'), revenue: change('revenue') } };
}
