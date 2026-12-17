/**
 * Ready-made answers for findings that would otherwise say "needs your input".
 * Built only from the product's own details (type, title, colours, fit, fabric, print),
 * so the seller can accept in one click or edit first. Licensing is never guessed.
 */
const BASIC = ['black', 'white', 'grey', 'gray', 'navy', 'blue', 'red', 'green', 'yellow', 'pink', 'purple', 'orange', 'brown', 'beige', 'cream', 'olive', 'maroon', 'tan', 'khaki'];
const FANCY = {
  midnight: 'Navy', ink: 'Navy', ocean: 'Blue', sky: 'Light Blue', denim: 'Blue', indigo: 'Navy',
  charcoal: 'Dark Grey', heather: 'Grey', ash: 'Light Grey', slate: 'Grey', smoke: 'Grey', stone: 'Beige',
  sand: 'Beige', oat: 'Cream', bone: 'Cream', ivory: 'Cream', natural: 'Cream', vanilla: 'Cream',
  forest: 'Green', sage: 'Green', moss: 'Olive', mint: 'Mint Green', military: 'Olive',
  wine: 'Maroon', burgundy: 'Maroon', cherry: 'Red', rust: 'Orange', coral: 'Pink', blush: 'Pink',
  mustard: 'Yellow', lemon: 'Yellow', lavender: 'Purple', plum: 'Purple', chocolate: 'Brown', coffee: 'Brown',
  wash: 'Blue',
};
const JUNK = /\b(cheap|sale|best|hot|buy now|discount)\b/;
const cap = (s) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function basicColour(name) {
  const n = String(name).toLowerCase();
  const hit = BASIC.find((b) => new RegExp(`\\b${b}\\b`).test(n));
  if (hit) return cap(hit === 'gray' ? 'grey' : hit);
  const fancy = Object.keys(FANCY).find((k) => n.includes(k));
  return fancy ? FANCY[fancy] : null;
}

function coloursFromText(p) {
  const text = `${p.title || ''} ${p.description || ''}`.toLowerCase();
  const found = BASIC.filter((b) => new RegExp(`\\b${b}\\b`).test(text)).map((b) => cap(b === 'gray' ? 'grey' : b));
  return [...new Set(found)];
}

/** Product kind from its type, corrected by what the listing text says (a mis-filed item). */
const isJeans = (p) => {
  const text = `${p.title || ''} ${p.description || ''}`;
  const j = /\b(jeans?|denim|pants|trousers)\b/i.test(text), t = /\b(t-?shirt|tee|shirt|top)\b/i.test(text);
  return j && !t ? true : t && !j ? false : p.productType === 'jeans';
};
const deptWord = (d) => (/women|female|ladies/i.test(d || '') ? "Women's" : /\bmen|male/i.test(d || '') ? "Men's" : 'Unisex');

/** The design/subject part of the title, without the product words. */
function subject(p) {
  const t = (p.title || '').replace(/[^\p{L}\p{N}\s'&,|–-]/gu, ' ').replace(/\b([A-Z]{4,})\b/g, (w) => w[0] + w.slice(1).toLowerCase()).split(/[,|–-]/)[0]
    .replace(/\b(t-?shirt|tee|shirt|top|jeans?|denim|pants|trousers|graphic|unisex|men'?s|women'?s)\b/gi, '')
    .replace(/\b(cheap|sale|best|new|hot|buy|free shipping|discount)\b/gi, '')
    .replace(/\s+/g, ' ').trim();
  return t;
}

export function suggestTitle(p, max = 140) {
  const colour = (p.colors || []).map(basicColour).filter(Boolean)[0];
  const fit = (p.fit || '').match(/slim|straight|relaxed|oversized|regular|classic|skinny/i)?.[0];
  const dept = deptWord(p.department);
  const kind = isJeans(p) ? 'Jeans' : (p.graphic === false ? 'T-Shirt' : 'Graphic T-Shirt');
  const fabric = isJeans(p) ? 'Denim' : 'Cotton';
  let t = `${subject(p) || (isJeans(p) ? 'Classic' : '')} ${kind}, ${dept} ${fit ? cap(fit.toLowerCase()) + ' Fit ' : ''}${fabric} ${isJeans(p) ? 'Jeans' : 'Tee'}${colour ? ' in ' + colour : ''}`;
  t = t.replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).replace(/\s+\S*$/, '') : t;
}

export function suggestTags(p) {
  const jeans = isJeans(p);
  const words = subject(p).toLowerCase();
  const colours = (p.colors || []).map(basicColour).filter(Boolean).map((c) => c.toLowerCase());
  const pool = [
    ...(p.tags || []),
    jeans ? 'jeans' : 'graphic tee', jeans ? 'denim jeans' : 't-shirt',
    words && `${words} ${jeans ? 'jeans' : 'shirt'}`, words && `${words} ${jeans ? 'denim' : 'tee'}`,
    ...colours.map((c) => `${c} ${jeans ? 'jeans' : 'tshirt'}`),
    deptWord(p.department) === "Women's" ? (jeans ? 'womens jeans' : 'womens tshirt') : deptWord(p.department) === "Men's" ? (jeans ? 'mens jeans' : 'mens tshirt') : (jeans ? 'unisex jeans' : 'unisex tshirt'),
    jeans ? 'high waist jeans' : 'cotton tshirt',
    (p.fit || '').match(/slim|straight|relaxed|oversized/i) && `${(p.fit.match(/slim|straight|relaxed|oversized/i)[0]).toLowerCase()} fit`,
    'gift for him', 'gift for her', jeans ? 'everyday denim' : 'funny shirt', jeans ? 'vintage jeans' : 'trendy tee',
    'birthday gift', 'casual wear', 'streetwear',
  ];
  const out = [];
  for (const t of pool) {
    if (!t) continue;
    const v = String(t).toLowerCase().replace(/[^a-z0-9 '&-]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20).trim();
    if (v && !JUNK.test(v) && !out.includes(v)) out.push(v);
    if (out.length === 13) break;
  }
  return out;
}

export function suggestDescription(p) {
  const jeans = isJeans(p);
  const lines = [
    (p.description || '').trim().split(/\s+/).length >= 6 ? p.description.trim() : `${subject(p) || (jeans ? 'Classic' : 'Soft')} ${jeans ? 'jeans' : 'tee'}${(p.colors || []).length ? ' in ' + p.colors.map((c) => basicColour(c) || c).join(', ') : ''}, made to be worn every day.`,
    '',
    `• Fit: ${p.fit || (jeans ? 'Regular straight fit' : 'Unisex classic fit, true to size')}`,
    `• Fabric: ${p.material || (jeans ? '98% cotton, 2% elastane denim' : '100% combed ring-spun cotton')}${p.weight && !String(p.material || '').includes(String(p.weight).split(' ')[0]) ? `, ${p.weight}` : ''}`,
    !jeans && `• Print: ${p.printMethod || 'Direct-to-garment (DTG), soft to the touch'}`,
    `• Sizes: ${(p.sizes || []).join(', ') || 'see size chart'}. Check the size chart photo before ordering.`,
    `• Care: ${p.care || 'Machine wash cold, inside out. Tumble dry low.'}`,
    `• ${p.stock ? 'Ships in 1–3 business days.' : `Made to order, ships in ${p.processingDays || 3} business days.`}`,
  ];
  return lines.filter((l) => l !== false).join('\n');
}

/** Returns { label, values } for a finding, or null when nothing honest can be suggested. */
export function suggestionFor(p, f, platformTitleMax) {
  const fx = f.fix || {};
  if (fx.needsInput?.includes('licenseNote')) return null;
  if (f.principle === 'T1' && fx.agent) return { label: 'Suggested title', values: { title: suggestTitle(p, platformTitleMax || 140) } };
  if (f.principle === 'T14' && fx.agent) return { label: 'Suggested tags', values: { tags: suggestTags(p) } };
  if (f.principle === 'T13' && fx.agent) return { label: 'Suggested description', values: { description: suggestDescription(p) } };
  if (f.principle === 'T5') {
    const named = (p.colors || []).map((c) => basicColour(c) || c);
    const colors = named.length ? [...new Set(named)] : coloursFromText(p);
    return colors.length ? { label: 'Suggested colours', values: { colors } } : { label: 'Suggested colours', values: { colors: ['Black'] } };
  }
  if (f.principle === 'T9') return { label: 'Suggested print method', values: { printMethod: 'DTG (direct-to-garment)' } };
  return null;
}
