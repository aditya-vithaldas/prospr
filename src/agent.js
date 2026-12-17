import fs from 'node:fs';
import path from 'node:path';
import { claude, base, standards, claudeAvailable } from './claude.js';
import { PLATFORMS, PLATFORM_IDS, suggestPrice, netAfterFees } from './platforms.js';
import { sourceRoots } from './ingest.js';

/**
 * The onboarding agent. For one product it reads the text and photos, checks them
 * against PRINCIPLES.md and the platform files, records judgment findings (each with a
 * one-click fix where it can propose the new value) and writes a draft per platform.
 * It never changes the product itself: every change is a fix the seller applies.
 */
const PATCHABLE = ['title', 'description', 'tags', 'colors', 'sizes', 'material', 'weight', 'fit', 'department', 'care', 'printMethod', 'productType', 'brand', 'price'];

const TOOLS = [
  {
    name: 'add_finding',
    description: 'Record one problem with this product, tied to a principle ID from the standard (T1-T17, CAT, or a platform rule). Give a one-click fix whenever you can propose the corrected value. Do not repeat problems listed under "Already found by the rule checks".',
    input_schema: {
      type: 'object', additionalProperties: false,
      required: ['principle', 'platform', 'severity', 'message'],
      properties: {
        principle: { type: 'string', description: 'e.g. T11 or CAT' },
        platform: { type: 'string', enum: ['all', ...PLATFORM_IDS] },
        severity: { type: 'string', enum: ['blocker', 'major', 'minor'] },
        message: { type: 'string', description: 'What is wrong, in one plain sentence the seller understands' },
        fix_label: { type: 'string', description: 'Button text, e.g. "Use the new title"' },
        fix_field: { type: 'string', enum: PATCHABLE, description: 'Field the fix changes' },
        fix_value: { description: 'New value for fix_field (string, number or array of strings)' },
        needs_seller_input: { type: 'boolean', description: 'True when only the seller knows the answer (e.g. print method)' },
      },
    },
  },
  {
    name: 'write_draft',
    description: 'Write the listing for one platform, following that platform file exactly (limits, title order, category). Call once per platform, including platforms where the product is not eligible (set fit to "ineligible").',
    input_schema: {
      type: 'object', additionalProperties: false,
      required: ['platform', 'fit', 'fit_reason', 'category', 'title', 'description'],
      properties: {
        platform: { type: 'string', enum: PLATFORM_IDS },
        fit: { type: 'string', enum: ['great', 'good', 'weak', 'ineligible'] },
        fit_reason: { type: 'string' },
        category: { type: 'string', description: 'Full category path on that platform' },
        title: { type: 'string' },
        description: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' }, description: 'Etsy: exactly 13, each max 20 chars. Amazon: backend search terms. eBay: leave empty.' },
        bullets: { type: 'array', items: { type: 'string' }, description: 'Amazon: 5 bullet points' },
        item_specifics: { type: 'object', additionalProperties: { type: 'string' }, description: 'eBay item specifics / Amazon attributes' },
        price: { type: 'number' },
      },
    },
  },
];

function imageBlocks(product) {
  const blocks = [];
  for (const im of (product.images || []).slice(0, 4)) {
    const src = im.src || '';
    if (/^https?:/.test(src)) { blocks.push({ type: 'image', source: { type: 'url', url: src } }); continue; }
    const m = src.match(/^\/media\/([^/]+)\/(.+)$/);
    const root = m && sourceRoots.get(m[1]);
    if (!root) continue;
    const file = path.join(root, ...m[2].split('/').map(decodeURIComponent));
    if (!file.startsWith(root) || !fs.existsSync(file)) continue;
    const ext = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg');
    if (!['jpeg', 'png', 'webp', 'gif'].includes(ext)) continue;
    const data = fs.readFileSync(file);
    if (data.length > 4.5 * 1024 * 1024) continue;
    blocks.push({ type: 'image', source: { type: 'base64', media_type: `image/${ext}`, data: data.toString('base64') } });
  }
  return blocks;
}

const SYSTEM = () => `You are the onboarding agent of a store manager for small fashion sellers (t-shirts first, jeans second).
For the product you are given, you:
1. Judge it against the judgment principles in the standard below (T2, T3, T11, T12, T13, T14, T15, CAT and anything the rule checks can't see, such as photos that don't match the text or a wrong product type). Call add_finding for each real problem, with a concrete fix value whenever you can write it (a new title, a full description, 13 tags, a corrected product type). Be specific: say exactly what to change.
2. Call write_draft once for each platform (${PLATFORM_IDS.join(', ')}), following that platform's file exactly: character limits, tag counts, title order, category path, required attributes. Price: keep the seller's price unless it loses money after that platform's fees; then propose one and say so in fit_reason.
Rules: never invent facts the seller hasn't given (materials, licences, "organic", "handmade"); if a fact is missing, write the draft without it and record a finding with needs_seller_input. Keep messages short and plain. When finished, reply with one sentence summarising the product's state.

<standard>
${standards()}
</standard>`;

/** Run the agent on one product. Returns { findings, drafts, summary }. */
export async function reviewProduct(product, ruleFindings, log = () => {}) {
  if (!claudeAvailable()) return templateReview(product);

  const known = ruleFindings.map((f) => `- ${f.principle} (${f.platform}): ${f.message}`).join('\n') || '- none';
  const facts = { ...product };
  delete facts.images; delete facts.findings; delete facts.drafts; delete facts.review; delete facts.plantedFlaws; delete facts.source;
  const messages = [{
    role: 'user',
    content: [
      ...imageBlocks(product),
      { type: 'text', text: `Product (${product.images?.length || 0} photos; those attached above are the first ones):\n${JSON.stringify(facts, null, 1)}\n\nAlready found by the rule checks:\n${known}\n\nFee-aware price floor per platform: ${PLATFORM_IDS.map((p) => `${p} $${suggestPrice(p, product.cost, 0)}`).join(', ')}` },
    ],
  }];
  const findings = [];
  const drafts = {};
  let summary = '';

  for (let turn = 0; turn < 8; turn++) {
    const res = await claude().beta.messages.create({
      ...base, max_tokens: 16000,
      system: [{ type: 'text', text: SYSTEM(), cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'medium' },
      tools: TOOLS, messages,
    });
    if (res.stop_reason === 'refusal') throw new Error('Claude declined to review this product');
    messages.push({ role: 'assistant', content: res.content });
    const calls = res.content.filter((b) => b.type === 'tool_use');
    if (!calls.length) { summary = res.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim(); break; }
    const results = [];
    for (const c of calls) {
      const a = c.input || {};
      if (c.name === 'add_finding') {
        const fix = a.needs_seller_input && a.fix_field ? { label: a.fix_label || `Enter ${a.fix_field}`, needsInput: [a.fix_field] }
          : a.fix_field && a.fix_value !== undefined && PATCHABLE.includes(a.fix_field) ? { label: a.fix_label || `Apply new ${a.fix_field}`, patch: { [a.fix_field]: a.fix_value } }
          : null;
        findings.push({ id: `${a.principle}-${a.platform}-agent-${findings.length}`, principle: a.principle, platform: a.platform || 'all', severity: a.severity || 'major', message: a.message, fix, source: 'agent', status: 'open' });
        log(`${a.principle}: ${a.message}`);
        results.push({ type: 'tool_result', tool_use_id: c.id, content: 'recorded' });
      } else if (c.name === 'write_draft') {
        const issues = validateDraft(a.platform, a);
        drafts[a.platform] = { ...a, issues, net: netAfterFees(a.platform, a.price || product.price), status: 'draft', by: 'agent', at: new Date().toISOString() };
        log(`Drafted ${PLATFORMS[a.platform]?.name || a.platform} listing (${a.fit})`);
        results.push({ type: 'tool_result', tool_use_id: c.id, content: issues.length ? `saved, but fix: ${issues.join('; ')}` : 'saved' });
      } else {
        results.push({ type: 'tool_result', tool_use_id: c.id, content: 'unknown tool', is_error: true });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return { findings, drafts, summary, by: 'claude' };
}

/** Exact limits from the platform rules, applied to whatever the agent wrote. */
export function validateDraft(platform, d) {
  const r = PLATFORMS[platform];
  const issues = [];
  if (!r) return ['unknown platform'];
  if ((d.title || '').length > r.titleMax) issues.push(`title is ${d.title.length} chars, max ${r.titleMax}`);
  if (platform === 'etsy') {
    if ((d.tags || []).length > 13) issues.push('more than 13 tags');
    const long = (d.tags || []).filter((t) => t.length > 20);
    if (long.length) issues.push(`tags over 20 chars: ${long.join(', ')}`);
  }
  if (platform === 'amazon' && (d.bullets || []).length !== 5) issues.push('Amazon needs 5 bullets');
  return issues;
}

/** Without Claude: a plain template draft per platform, so the demo still flows. */
export function templateReview(p) {
  const drafts = {};
  const type = p.productType === 'jeans' ? 'Jeans' : 'T-Shirt';
  const core = (p.title || '').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').replace(/\s+/g, ' ').trim();
  const withType = new RegExp(type.replace('-', '-?'), 'i').test(core) ? core : `${core} ${type}`;
  for (const pid of PLATFORM_IDS) {
    const r = PLATFORMS[pid];
    let title = pid === 'ebay' ? [p.brand, withType, p.department, p.sizes?.length ? `Size ${p.sizes[0]}-${p.sizes.at(-1)}` : '', p.colors?.[0]].filter(Boolean).join(' ') : pid === 'amazon' ? [p.brand, p.department === 'womens' ? "Women's" : p.department === 'mens' ? "Men's" : 'Unisex', withType].filter(Boolean).join(' ') : withType;
    if (title.length > r.titleMax) title = title.slice(0, r.titleMax).replace(/\s+\S*$/, '');
    const price = netAfterFees(pid, p.price) < (p.cost || 0) ? suggestPrice(pid, p.cost, p.price) : p.price;
    const elig = r.eligibility(p);
    drafts[pid] = {
      platform: pid, fit: elig ? 'ineligible' : 'good', fit_reason: elig || 'Template draft (connect Claude for a tailored one).',
      category: r.category(p), title, description: [p.description, p.fit && `Fit: ${p.fit}.`, p.material && `Fabric: ${p.material}${p.weight ? `, ${p.weight}` : ''}.`, p.care && `Care: ${p.care}`].filter(Boolean).join('\n\n'),
      tags: pid === 'etsy' ? (p.tags || []).map((t) => t.slice(0, 20)).slice(0, 13) : [],
      bullets: pid === 'amazon' ? [p.fit, p.material, p.printMethod && `Printed with ${p.printMethod}`, p.care, 'Makes a great gift'].filter(Boolean).slice(0, 5) : [],
      item_specifics: pid === 'ebay' ? { Brand: p.brand || 'Unbranded', Department: p.department || 'Unisex', Type: type, Size: (p.sizes || []).join(', '), Color: (p.colors || []).join(', '), Material: p.material || '' } : {},
      price, net: netAfterFees(pid, price), status: 'draft', by: 'template', at: new Date().toISOString(),
    };
    drafts[pid].issues = validateDraft(pid, drafts[pid]);
  }
  return { findings: [], drafts, summary: 'Checked with the rule checks; connect Claude for photo and copy review.', by: 'template' };
}
