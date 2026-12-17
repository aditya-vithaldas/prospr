// Turns a free-text request ("a black retro tee that says Stay Weird, $28") into a product spec.
// Uses Claude when ANTHROPIC_API_KEY is set, otherwise a rule-based parser so the demo always works.
import { PRODUCT_TYPES, DIGITAL_TYPES, COLORS, PALETTES } from './catalog.js';
import { STYLES } from './design.js';

const MODEL = 'claude-opus-5-5';

export async function specFromPrompt(prompt, gap) {
  const base = ruleSpec(prompt, gap);
  if (!process.env.ANTHROPIC_API_KEY) return { ...base, parsedBy: 'rules' };
  try {
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic();
    const msg = await client.messages.create({
      model: MODEL, max_tokens: 1200,
      system: 'You design print-on-demand and digital products for an Etsy fashion shop. Reply with one JSON object only, no prose.',
      messages: [{ role: 'user', content: `Request: ${prompt}\n${gap ? `Market gap to fill: ${JSON.stringify(gap)}\n` : ''}
Return JSON with keys: kind ("pod" or "digital"), type (one of ${[...Object.keys(PRODUCT_TYPES), ...Object.keys(DIGITAL_TYPES)].join(', ')}),
text (main design text, max 24 chars), subtext (max 30 chars, may be empty), style (one of ${STYLES.join(', ')}), palette (one of ${Object.keys(PALETTES).join(', ')}),
colors (subset of ${Object.keys(COLORS).join(', ')}), price (USD number), title (Etsy title, max 140 chars, keywords first),
description (3 short paragraphs, plain text), tags (exactly 13 Etsy tags, each max 20 chars, lowercase).
Start from this draft and improve it: ${JSON.stringify(base)}` }],
    });
    const text = msg.content.find((c) => c.type === 'text')?.text || '';
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    return sanitize({ ...base, ...json, parsedBy: 'claude' });
  } catch (e) {
    return { ...base, parsedBy: 'rules', note: `Claude unavailable (${e.message.slice(0, 80)}); used rules.` };
  }
}

function sanitize(s) {
  const types = { ...PRODUCT_TYPES, ...DIGITAL_TYPES };
  if (!types[s.type]) s.type = 'tee';
  s.kind = DIGITAL_TYPES[s.type] ? 'digital' : 'pod';
  if (!STYLES.includes(s.style)) s.style = 'retro-sunset';
  if (!PALETTES[s.palette]) s.palette = 'sunset';
  if (s.kind === 'pod') {
    const allowed = PRODUCT_TYPES[s.type].colors;
    s.colors = (s.colors || []).filter((c) => allowed.includes(c));
    if (!s.colors.length) s.colors = allowed.slice(0, 3);
  }
  s.tags = [...new Set((s.tags || []).map((t) => String(t).toLowerCase().slice(0, 20).trim()).filter(Boolean))].slice(0, 13);
  s.title = String(s.title || '').slice(0, 140);
  s.price = Number(s.price) || types[s.type].defaultPrice;
  return s;
}

export function ruleSpec(prompt = '', gap) {
  const p = `${prompt} ${gap?.query || ''}`.trim();
  const lower = p.toLowerCase();
  let type = 'tee';
  if (/hood(ie|y)|sweatshirt/.test(lower)) type = 'hoodie';
  else if (/tote|bag/.test(lower)) type = 'tote';
  if (/\bsvg\b|cut file|cricut/.test(lower)) type = 'svg';
  else if (/digital|printable|download|wall art|poster print/.test(lower)) type = 'wallart';
  const kind = DIGITAL_TYPES[type] ? 'digital' : 'pod';

  const quoted = p.match(/["“'‘]([^"”'’]{2,40})["”'’]/);
  const says = p.match(/(?:says|saying|reads|with the (?:text|words?)|text)\s+([A-Za-z0-9 !?&'.-]{2,40})/i);
  const text = (quoted?.[1] || says?.[1] || gap?.query || 'Stay Curious').trim().replace(/[,.]$/, '');

  const style = /badge|vintage|college|varsity/.test(lower) ? 'badge' : /minimal|clean|simple/.test(lower) ? 'minimal'
    : /bold|stack|streetwear/.test(lower) ? 'stacked' : 'retro-sunset';
  const palette = /sunset|retro/.test(lower) ? 'sunset' : /ocean|sea|beach|surf|blue/.test(lower) ? 'ocean' : /forest|hike|outdoor|camp|mountain/.test(lower) ? 'forest'
    : /neon|rave|y2k/.test(lower) ? 'neon' : /earth|boho|desert/.test(lower) ? 'earth' : /mono|black and white/.test(lower) ? 'mono' : 'sunset';

  const colorHits = Object.keys(COLORS).filter((c) => lower.includes(c.toLowerCase()) || (c === 'Heather Grey' && /\bgr[ae]y\b/.test(lower)));
  const pt = PRODUCT_TYPES[type];
  const colors = pt ? (colorHits.filter((c) => pt.colors.includes(c)).length ? colorHits.filter((c) => pt.colors.includes(c)) : pt.colors.slice(0, 3)) : [];
  const priceMatch = p.match(/\$\s?(\d+(?:\.\d{1,2})?)/);
  const price = priceMatch ? Number(priceMatch[1]) : (pt || DIGITAL_TYPES[type]).defaultPrice;

  const label = (pt || DIGITAL_TYPES[type]).label.replace(/ \(digital download\)/, '');
  const styleWord = { 'retro-sunset': 'Retro Sunset', badge: 'Vintage Badge', minimal: 'Minimalist', stacked: 'Bold Typography' }[style];
  const podTitle = {
    tee: `${text} Shirt, ${styleWord} Graphic Tee, Unisex Cotton T-Shirt, Gift for Him or Her`,
    hoodie: `${text} Hoodie, ${styleWord} Graphic Sweatshirt, Unisex Hooded Pullover, Cozy Gift`,
    tote: `${text} Tote Bag, ${styleWord} Canvas Tote, Reusable Cotton Shopping Bag, Gift Idea`,
  };
  const title = kind === 'digital'
    ? `${text} Printable ${type === 'svg' ? 'SVG Cut File' : 'Wall Art'}, ${styleWord} Design, Instant Digital Download, ${type === 'svg' ? 'Cricut Silhouette PNG DXF' : 'Typography Print Home Decor'}`
    : podTitle[type];
  const words = text.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const tags = [
    text.toLowerCase().slice(0, 20), `${styleWord.toLowerCase()}`.slice(0, 20), kind === 'digital' ? 'digital download' : `graphic ${type}`,
    kind === 'digital' ? (type === 'svg' ? 'cricut svg' : 'printable wall art') : 'unisex gift', 'typography design', `${palette} colors`,
    'gift idea', kind === 'digital' ? 'instant download' : 'cotton', `${text.toLowerCase()} ${type === 'wallart' ? 'print' : type === 'tee' ? 'shirt' : type}`.slice(0, 20), ...words.map((w) => `${w} ${type === 'wallart' ? 'print' : type === 'tee' ? 'shirt' : type}`),
    'trendy', 'aesthetic', 'birthday gift', 'everyday wear',
  ];
  const desc = kind === 'digital'
    ? `"${text}" in a ${styleWord.toLowerCase()} style, ready to print at home or at a print shop.\n\nYou get: ${DIGITAL_TYPES[type].files.join(', ')}. No physical item will be shipped.\n\nFor personal use. Colours may vary slightly by screen and printer.`
    : `"${text}" ${styleWord.toLowerCase()} design printed on a ${pt.blueprint.brand} ${label.toLowerCase()}.\n\n${pt.material}. ${pt.fit}. Printed with ${pt.printMethod} and made to order.\n\nCare: ${pt.care}. Check the size chart before ordering.`;
  return sanitize({ kind, type, text, subtext: gap ? '' : '', style, palette, colors, price, title, description: desc, tags, sizes: pt?.sizes || [] });
}
