import { PRODUCT_TYPES, DIGITAL_TYPES, COLORS, variantCost } from './catalog.js';
import { designSvg, mockupSvg, digitalPreviewSvg, isDark } from './design.js';
import { specFromPrompt } from './agent.js';

const now = () => new Date().toISOString();
const newId = () => 'pf_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Etsy fees (US, approx.): $0.20 listing, 6.5% transaction, 3% + $0.25 payment processing.
export function etsyEconomics(price, cost) {
  const fees = 0.2 + price * 0.065 + price * 0.03 + 0.25;
  const profit = price - cost - fees;
  return { price, cost: +cost.toFixed(2), fees: +fees.toFixed(2), profit: +profit.toFixed(2), margin: price ? Math.round((profit / price) * 100) : 0 };
}

export function createService({ db, printify, etsyDigital, events }) {
  const drafts = db.col('printify_drafts');
  const products = db.col('products');

  const log = (d, action, detail) => { d.history = [...(d.history || []), { at: now(), action, detail }]; };
  const typeOf = (d) => PRODUCT_TYPES[d.type] || DIGITAL_TYPES[d.type];

  function view(d) {
    if (!d) return null;
    const t = typeOf(d);
    let economics;
    if (d.kind === 'pod') {
      const costs = d.sizes.map((s) => variantCost(t, s));
      economics = { low: etsyEconomics(d.price, Math.min(...costs)), high: etsyEconomics(d.price, Math.max(...costs)) };
    } else economics = { low: etsyEconomics(d.price, 0), high: etsyEconomics(d.price, 0) };
    return {
      ...d, typeInfo: t, economics,
      mockups: d.kind === 'pod' ? d.colors.map((c) => ({ color: c, hex: COLORS[c], url: `mockup/${d._id}/${encodeURIComponent(c)}.svg?v=${d.rev || 0}` }))
        : [{ color: 'Preview', url: `mockup/${d._id}/preview.svg?v=${d.rev || 0}` }],
      etsyChecks: etsyChecks(d),
    };
  }

  function etsyChecks(d) {
    const out = [];
    out.push({ ok: d.title.length <= 140 && d.title.length >= 40, label: `Title ${d.title.length}/140 chars`, hint: 'Etsy allows 140; 40+ with keywords first ranks better' });
    out.push({ ok: d.tags.length === 13, label: `${d.tags.length}/13 tags`, hint: 'Use all 13 tags' });
    out.push({ ok: d.tags.every((t) => t.length <= 20), label: 'Tags 20 chars max', hint: 'Etsy rejects longer tags' });
    out.push({ ok: d.description.length >= 160, label: 'Description has detail', hint: 'Materials, sizing and care help conversion' });
    if (d.kind === 'pod') out.push({ ok: d.colors.length > 0 && d.sizes.length > 0, label: `${d.colors.length * d.sizes.length} variants`, hint: 'Pick at least one colour and size' });
    if (d.kind === 'digital') out.push({ ok: /download|digital/i.test(d.title + d.description), label: 'Says it is a digital download', hint: 'Etsy requires digital items to be clearly labelled' });
    return out;
  }

  async function save(d) { d.updatedAt = now(); d.rev = (d.rev || 0) + 1; await drafts.put(d); await syncStoreProduct(d); events?.emit?.('printify.draft.updated', view(d)); return view(d); }

  async function syncStoreProduct(d) {
    const t = typeOf(d);
    const doc = {
      _id: d.productId || ('printify_' + d._id), title: d.title, description: d.description, tags: d.tags,
      images: d.mockupUrls || [], price: d.price, cost: d.kind === 'pod' ? variantCost(t, d.sizes[0] || t.sizes[0]) : 0,
      sizes: d.sizes || [], colors: d.colors || [], material: t.material || 'Digital file', fit: t.fit || 'n/a', department: t.department || 'Digital',
      care: t.care || 'n/a', printMethod: t.printMethod || 'digital', brand: t.blueprint?.brand || 'Own design',
      source: { type: 'printify', ref: d._id }, platforms: { etsy: d.etsy || null },
    };
    d.productId = doc._id;
    const existing = await products.get(doc._id);
    await products.put(existing ? { ...existing, ...doc } : doc);
    events?.emit?.('product.updated', doc);
  }

  return {
    mode: () => ({ printify: printify.mode, etsyDigital: etsyDigital.mode }),
    async list() { return (await drafts.all({})).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).map(view); },
    async get(id) { return view(await drafts.get(id)); },

    async draftFromPrompt({ prompt, gapId }) {
      const gap = gapId && events?.getGaps ? (await events.getGaps()).find((g) => g.id === gapId) : null;
      const spec = await specFromPrompt(prompt || '', gap);
      const t = PRODUCT_TYPES[spec.type] || DIGITAL_TYPES[spec.type];
      const d = {
        _id: newId(), prompt, gapId: gapId || null, kind: spec.kind, type: spec.type, shape: t.shape || null,
        design: { text: spec.text, subtext: spec.subtext || '', style: spec.style, palette: spec.palette },
        colors: spec.colors || [], sizes: spec.kind === 'pod' ? (spec.sizes?.length ? spec.sizes : t.sizes) : [],
        digital: spec.kind === 'digital' ? { files: t.files } : null,
        price: spec.price, title: spec.title, description: spec.description, tags: spec.tags,
        status: 'draft', printify: null, etsy: null, createdAt: now(), parsedBy: spec.parsedBy,
      };
      log(d, 'drafted', `From "${prompt || gap?.query}" (${spec.parsedBy})${spec.note ? ' - ' + spec.note : ''}`);
      return save(d);
    },

    async update(id, patch) {
      const d = await drafts.get(id);
      if (!d) throw Object.assign(new Error('Draft not found'), { status: 404 });
      const allowed = ['title', 'description', 'tags', 'price', 'colors', 'sizes'];
      for (const k of allowed) if (patch[k] !== undefined) d[k] = patch[k];
      if (patch.design) d.design = { ...d.design, ...patch.design };
      if (typeof d.tags === 'string') d.tags = d.tags.split(',');
      d.tags = (d.tags || []).map((t) => String(t).trim().toLowerCase()).filter(Boolean).slice(0, 13);
      d.price = Number(d.price) || d.price;
      if (d.status === 'published') d.status = 'changed';
      log(d, 'edited', Object.keys(patch).join(', '));
      return save(d);
    },

    async createInPrintify(id) {
      const d = await drafts.get(id);
      if (!d) throw Object.assign(new Error('Draft not found'), { status: 404 });
      if (d.kind === 'digital') {
        const r = await etsyDigital.createDigitalListing({ title: d.title, description: d.description, tags: d.tags, price: d.price, type: 'download', files: d.digital.files, taxonomy: DIGITAL_TYPES[d.type].etsyTaxonomy });
        d.etsy = { listingId: r.listing_id, state: r.state, url: null, mock: etsyDigital.mode === 'mock' };
        d.status = 'created';
        log(d, 'created', `Etsy draft digital listing ${r.listing_id}${etsyDigital.mode === 'mock' ? ' (mock)' : ''}`);
        return save(d);
      }
      const t = PRODUCT_TYPES[d.type];
      const shops = await printify.listShops();
      const shopId = Number(process.env.PRINTIFY_SHOP_ID) || shops.find((s) => s.sales_channel === 'etsy')?.id || shops[0]?.id;
      if (!shopId) throw new Error('No Printify shop found. Connect your Etsy store inside Printify first.');
      // One print file for dark garments (light ink) and one for light garments (dark ink).
      const darkColors = d.colors.filter((c) => isDark(COLORS[c]));
      const lightColors = d.colors.filter((c) => !isDark(COLORS[c]));
      const files = {};
      for (const [group, ink] of [['dark', '#f7f7f5'], ['light', '#1d1d1f']]) {
        if (!(group === 'dark' ? darkColors : lightColors).length) continue;
        // NOTE (live): if Printify rejects SVG for this blueprint, rasterise to a 4500px PNG first.
        const svg = designSvg(d.design, ink);
        files[group] = await printify.uploadImage({ fileName: `${d._id}-${group}.svg`, base64: Buffer.from(svg).toString('base64') });
      }
      const all = await printify.getVariants(t.blueprint.id, t.provider.id, t);
      const pick = (cs) => all.filter((v) => cs.includes(v.options.color) && d.sizes.includes(v.options.size));
      const variants = pick(d.colors);
      if (!variants.length) throw new Error('No matching variants for the chosen colours and sizes');
      const placeholder = (img) => [{ position: t.printArea.position, images: [{ id: img.id, x: 0.5, y: 0.42, scale: 0.9, angle: 0 }] }];
      const payload = {
        title: d.title, description: d.description, tags: d.tags,
        blueprint_id: t.blueprint.id, print_provider_id: t.provider.id,
        variants: variants.map((v) => ({ id: v.id, price: Math.round(d.price * 100), is_enabled: true })),
        print_areas: [
          files.dark && { variant_ids: pick(darkColors).map((v) => v.id), placeholders: placeholder(files.dark) },
          files.light && { variant_ids: pick(lightColors).map((v) => v.id), placeholders: placeholder(files.light) },
        ].filter(Boolean),
      };
      const p = await printify.createProduct(shopId, payload);
      d.printify = { shopId, productId: p.id, variantCount: variants.length, uploads: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.id])), mock: printify.mode === 'mock' };
      if (p.images?.length) d.mockupUrls = p.images.filter((i) => i.is_default || i.position === 'front').map((i) => i.src).slice(0, 6);
      d.status = 'created';
      log(d, 'created', `Printify product ${p.id} with ${variants.length} variants${printify.mode === 'mock' ? ' (mock)' : ''}`);
      return save(d);
    },

    async publish(id) {
      const d = await drafts.get(id);
      if (!d) throw Object.assign(new Error('Draft not found'), { status: 404 });
      if (d.status === 'draft') throw new Error('Create the product first');
      if (d.kind === 'digital') {
        if (d.status === 'changed') await etsyDigital.updateDigitalListing(d.etsy.listingId, { title: d.title, description: d.description, tags: d.tags, price: d.price });
        const r = await etsyDigital.activate(d.etsy.listingId);
        d.etsy = { ...d.etsy, state: r.state };
      } else {
        if (d.status === 'changed') {
          const t = PRODUCT_TYPES[d.type];
          const all = await printify.getVariants(t.blueprint.id, t.provider.id, t);
          await printify.updateProduct(d.printify.shopId, d.printify.productId, {
            title: d.title, description: d.description, tags: d.tags,
            variants: all.filter((v) => d.colors.includes(v.options.color) && d.sizes.includes(v.options.size)).map((v) => ({ id: v.id, price: Math.round(d.price * 100), is_enabled: true })),
          });
        }
        await printify.publishProduct(d.printify.shopId, d.printify.productId, { title: true, description: true, images: true, variants: true, tags: true, keyFeatures: true, shipping_template: true });
        const p = await printify.getProduct(d.printify.shopId, d.printify.productId);
        d.etsy = { listingId: p?.external?.id || null, url: p?.external?.id && printify.mode === 'live' ? `https://www.etsy.com/listing/${p.external.id}` : null, state: p?.external?.id ? 'active' : 'publishing', mock: printify.mode === 'mock' };
      }
      const wasUpdate = d.status === 'changed';
      d.status = 'published';
      log(d, wasUpdate ? 'updated on Etsy' : 'published to Etsy', d.etsy.listingId ? `Listing ${d.etsy.listingId}${d.etsy.mock ? ' (mock)' : ''}` : 'Waiting for Etsy to confirm');
      return save(d);
    },

    mockupSvg(id, color, d) {
      if (!d) return null;
      return d.kind === 'digital' ? digitalPreviewSvg(d) : mockupSvg(d, color);
    },
    rawDraft: (id) => drafts.get(id),
  };
}
