import { PLATFORMS, PLATFORM_IDS, netAfterFees, suggestPrice } from './platforms.js';
import { suggestionFor } from './suggest.js';

/**
 * Exact (rule) checks from PRINCIPLES.md. Each finding can carry a one-click fix:
 * { label, patch } applies a field patch to the product, or { label, needsInput: [...] }
 * asks the seller for the value in the UI. Judgment checks are the agent's job.
 */
const SIZE_CHART_DEFAULT = {
  unit: 'in', source: 'Bella+Canvas 3001 published chart',
  rows: [
    { size: 'XS', chest: 16.5, length: 27 }, { size: 'S', chest: 18, length: 28 }, { size: 'M', chest: 20, length: 29 },
    { size: 'L', chest: 22, length: 30 }, { size: 'XL', chest: 24, length: 31 }, { size: '2XL', chest: 26, length: 32 },
    { size: '3XL', chest: 28, length: 33 },
  ],
};

export const finding = (principle, severity, message, fix = null, platform = 'all') =>
  ({ id: `${principle}-${platform}`, principle, platform, severity, message, fix, source: 'rule', status: 'open' });

const TYPE_WORDS = {
  't-shirt': /\b(t-?shirt|tee|shirt|top)\b/i,
  jeans: /\b(jeans?|denim|pants|trousers)\b/i,
};

export function ruleChecks(p) {
  const out = [];
  const title = p.title || '';
  let type = p.productType || 't-shirt';
  let isTee = type === 't-shirt';

  // CAT: the product type must match what the title and description say it is.
  const text = `${title} ${p.description || ''}`;
  const looksLike = Object.entries(TYPE_WORDS).filter(([, re]) => re.test(text)).map(([t]) => t);
  if (looksLike.length === 1 && looksLike[0] !== type) {
    out.push(finding('CAT', 'blocker', `Filed as "${type}" but the listing describes ${looksLike[0] === 'jeans' ? 'jeans' : 'a t-shirt'}, so it would land in the wrong marketplace category.`, { label: `Move to ${looksLike[0]}`, patch: { productType: looksLike[0] } }));
    // Judge the rest as what it really is, so we don't suggest "T-Shirt" for jeans.
    type = looksLike[0]; isTee = type === 't-shirt';
  }

  // T1 clear name
  if (!title) out.push(finding('T1', 'blocker', 'No title.', { label: 'Ask the agent to write one', agent: true }));
  else {
    if (/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(title)) out.push(finding('T1', 'major', 'Title has emoji; marketplaces strip or penalise them.', { label: 'Remove emoji', patch: { title: title.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').replace(/\s+/g, ' ').trim() } }));
    const caps = title.split(/\s+/).filter((w) => w.length > 3 && w === w.toUpperCase() && /[A-Z]/.test(w));
    if (caps.length >= 2) out.push(finding('T1', 'minor', `Title shouts in caps (${caps.slice(0, 3).join(', ')}).`, { label: 'Fix capitalisation', patch: { title: title.replace(/\b([A-Z]{4,})\b/g, (w) => w[0] + w.slice(1).toLowerCase()) } }));
    const word = isTee ? 'T-Shirt' : 'Jeans';
    if (TYPE_WORDS[type] && !TYPE_WORDS[type].test(title)) out.push(finding('T1', 'major', `Title never says "${word}", so it misses the main search term.`, { label: `Add "${word}" to the title`, patch: { title: `${title.replace(/\s*[-|,]\s*$/, '')} ${word}` } }));
    if (title.trim().split(/\s+/).length < 4) out.push(finding('T1', 'major', 'Title is too short to carry the design, product and cut.', { label: 'Ask the agent to write one', agent: true }));
  }

  // T4 sizes + chart
  if (!p.sizes?.length) out.push(finding('T4', 'blocker', 'No sizes listed.', { label: 'Use standard XS–3XL', patch: { sizes: ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'] } }));
  if (!p.sizeChart) out.push(finding('T4', 'blocker', isTee ? 'No size chart (chest width and length per size).' : 'No size chart (waist and inseam per size).', isTee ? { label: 'Add Bella+Canvas 3001 chart', patch: { sizeChart: SIZE_CHART_DEFAULT } } : { label: 'Enter waist and inseam', needsInput: ['sizeChart'] }));

  // T5 colours
  if (!p.colors?.length) out.push(finding('T5', 'major', 'No colours named.', { label: 'Enter colours', needsInput: ['colors'] }));
  else {
    const fancy = p.colors.filter((c) => c.trim().split(/\s+/).length >= 3 || !/(black|white|navy|blue|red|green|grey|gray|heather|pink|purple|yellow|orange|brown|tan|cream|natural|sand|olive|maroon|charcoal|beige|ivory|teal|mint|lavender|khaki|burgundy|gold|silver|sage|ash|indigo|stone|multi)/i.test(c));
    if (fancy.length) out.push(finding('T5', 'minor', `Colour names buyers won't search for: ${fancy.join(', ')}.`, { label: 'Rename colours', needsInput: ['colors'] }));
  }

  // T6 fabric + weight
  if (!p.material) out.push(finding('T6', 'major', 'Fabric composition missing.', { label: 'Set 100% combed ring-spun cotton', patch: { material: '100% combed and ring-spun cotton (heathers 52/48 cotton/poly)' } }));
  if (!p.weight) out.push(finding('T6', 'minor', 'Fabric weight missing (oz or gsm).', { label: 'Set 4.2 oz / 142 gsm', patch: { weight: '4.2 oz/yd² (142 g/m²)' } }));

  // T7 fit
  if (!p.fit || !p.department) out.push(finding('T7', 'major', 'Fit and department not stated, the top reason for t-shirt returns.', isTee ? { label: 'Set unisex classic fit', patch: { department: p.department || 'unisex', fit: p.fit || 'Unisex classic fit, true to size; size up for oversized' } } : { label: 'Set regular straight fit', patch: { department: p.department || 'unisex', fit: p.fit || 'Regular straight fit, true to waist size' } }));

  // T8 care, T9 print
  if (!p.care) out.push(finding('T8', 'minor', 'No care instructions.', { label: 'Add standard print care', patch: { care: 'Machine wash cold, inside out. Tumble dry low. Do not iron directly on the print.' } }));
  if (isTee && p.graphic !== false && !p.printMethod) out.push(finding('T9', 'minor', 'Print method not stated.', { label: 'Enter print method', needsInput: ['printMethod'] }));

  // T10 photos
  const n = p.images?.length || 0;
  if (n < 5) out.push(finding('T10', n === 0 ? 'blocker' : 'minor', `${n} photo${n === 1 ? '' : 's'}; aim for 5+ (front, on-model, print close-up, back, size chart).`, { label: 'Add size-chart image as a photo', patch: { addSizeChartImage: true }, partial: true }));

  // T14 tags
  const tags = p.tags || [];
  if (tags.length < 13) out.push(finding('T14', 'major', `${tags.length} of 13 Etsy tags used.`, { label: 'Ask the agent to fill tags', agent: true }, 'etsy'));
  const long = tags.filter((t) => t.length > 20);
  if (long.length) out.push(finding('T14', 'major', `Tags over 20 characters will be rejected: ${long.join(', ')}.`, { label: 'Trim long tags', patch: { tags: tags.map((t) => t.slice(0, 20).trim()) } }, 'etsy'));
  const dup = tags.filter((t, i) => tags.findIndex((x) => x.toLowerCase() === t.toLowerCase()) !== i);
  if (dup.length) out.push(finding('T14', 'minor', `Duplicate tags: ${dup.join(', ')}.`, { label: 'Remove duplicates', patch: { tags: [...new Map(tags.map((t) => [t.toLowerCase(), t])).values()] } }, 'etsy'));

  // T16 price
  if (!p.price) out.push(finding('T16', 'blocker', 'No price.', { label: `Set $${suggestPrice('etsy', p.cost)}`, patch: { price: suggestPrice('etsy', p.cost) } }));
  else if (p.cost) {
    for (const pid of PLATFORM_IDS) {
      const net = netAfterFees(pid, p.price);
      if (net < p.cost) out.push(finding('T16', 'major', `On ${PLATFORMS[pid].name} you'd net $${net} after fees on a $${p.cost} cost: a loss.`, { label: `Price $${suggestPrice(pid, p.cost, p.price)} on ${PLATFORMS[pid].name}`, patch: { [`platformPrices.${pid}`]: suggestPrice(pid, p.cost, p.price) } }, pid));
    }
  }

  // T17 stock
  if (p.stock === 0) out.push(finding('T17', 'major', 'Out of stock: the listing will show as sold out or be hidden.', { label: 'Switch to made to order (3 days)', patch: { stock: null, processingDays: 3 } }));
  if (p.licensed === false) out.push(finding('T3', 'blocker', 'Artwork uses someone else\'s brand or character; marketplaces remove these and can suspend the shop.', { label: 'Mark as licensed (I have proof)', needsInput: ['licenseNote'] }));
  if ((p.description || '').trim().split(/\s+/).length < 6) out.push(finding('T13', 'major', 'Description is too thin to answer fit, fabric and care questions.', { label: 'Ask the agent to write one', agent: true }));
  if (p.stock == null && !p.processingDays) out.push(finding('T17', 'minor', 'No stock count or production time.', { label: 'Made to order, 3 days', patch: { processingDays: 3 } }));

  // Platform-specific rules
  for (const pid of PLATFORM_IDS) {
    const rules = PLATFORMS[pid];
    const pt = p.drafts?.[pid]?.title || title;
    if (pt.length > rules.titleMax) out.push(finding('T1', 'blocker', `Title is ${pt.length} characters; ${rules.name} allows ${rules.titleMax}.`, { label: `Ask the agent for a ${rules.name} title`, agent: true }, pid));
    const elig = rules.eligibility(p);
    if (elig) out.push(finding('ELIG', 'blocker', elig, null, pid));
    for (const field of rules.requires) {
      const v = p[field];
      if (v == null || (Array.isArray(v) && !v.length)) {
        if (!out.some((f) => f.message.toLowerCase().includes(field))) {
          out.push(finding(`REQ-${field}`, 'major', `${rules.name} requires "${field}".`, field === 'brand' ? { label: 'Use your shop name as brand', patch: { brand: p.shopName || 'Unbranded' } } : { label: `Enter ${field}`, needsInput: [field] }, pid));
        }
      }
    }
  }
  for (const f of out) {
    if (!f.fix || (f.fix.patch && !f.fix.partial)) continue;
    const sg = suggestionFor(p, f, f.platform !== 'all' ? PLATFORMS[f.platform]?.titleMax : null);
    if (sg) f.fix.suggested = sg;
  }
  return out;
}

const WEIGHT = { blocker: 25, major: 10, minor: 3 };

/** 0-100 readiness score per platform and overall. */
export function score(findings) {
  const open = findings.filter((f) => f.status === 'open');
  const per = {};
  for (const pid of PLATFORM_IDS) {
    const fs = open.filter((f) => f.platform === 'all' || f.platform === pid);
    const blocked = fs.some((f) => f.severity === 'blocker');
    per[pid] = { score: Math.max(0, 100 - fs.reduce((s, f) => s + WEIGHT[f.severity], 0)), blocked };
  }
  const overall = Math.round(Object.values(per).reduce((s, x) => s + x.score, 0) / PLATFORM_IDS.length);
  const general = open.filter((f) => f.platform === 'all');
  const status = general.some((f) => f.severity === 'blocker') || Object.values(per).every((x) => x.blocked) ? 'blocked'
    : overall >= 80 && !open.some((f) => f.severity !== 'minor') ? 'on_track' : 'needs_work';
  return { overall, status, platforms: per };
}
