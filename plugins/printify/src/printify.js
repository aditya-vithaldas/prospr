// Printify API client. Same interface for live and mock so the UI and agent never care which runs.
// Live docs: https://developers.printify.com/  (v1, Bearer personal access token, User-Agent required)
const BASE = 'https://api.printify.com/v1';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rid = () => Math.random().toString(16).slice(2, 14) + Date.now().toString(16);

export function createPrintifyClient(env = process.env) {
  const live = env.PRINTIFY_MODE === 'live' && !!env.PRINTIFY_API_TOKEN;
  return live ? liveClient(env) : mockClient();
}

function liveClient(env) {
  const token = env.PRINTIFY_API_TOKEN;
  async function call(method, path, body) {
    const res = await fetch(BASE + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'StoreManager-Printify-Plugin/0.1', 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) throw Object.assign(new Error(`Printify ${method} ${path} -> ${res.status}: ${data.message || data.error || text.slice(0, 200)}`), { status: res.status, data });
    return data;
  }
  return {
    mode: 'live',
    listShops: () => call('GET', '/shops.json'),
    getVariants: async (bp, pp) => (await call('GET', `/catalog/blueprints/${bp}/print_providers/${pp}/variants.json`)).variants,
    uploadImage: ({ fileName, base64, url }) => call('POST', '/uploads/images.json', url ? { file_name: fileName, url } : { file_name: fileName, contents: base64 }),
    createProduct: (shop, payload) => call('POST', `/shops/${shop}/products.json`, payload),
    updateProduct: (shop, id, payload) => call('PUT', `/shops/${shop}/products/${id}.json`, payload),
    getProduct: (shop, id) => call('GET', `/shops/${shop}/products/${id}.json`),
    publishProduct: (shop, id, flags) => call('POST', `/shops/${shop}/products/${id}/publish.json`, flags),
  };
}

function mockClient() {
  const products = new Map();
  const uploads = new Map();
  let variantSeq = 10000;
  const variantCache = new Map();
  return {
    mode: 'mock',
    async listShops() { await sleep(150); return [{ id: 900001, title: 'Demo Etsy shop (mock)', sales_channel: 'etsy' }]; },
    async getVariants(bp, pp, type) {
      const key = `${bp}:${pp}`;
      if (!variantCache.has(key)) {
        const v = [];
        for (const color of type.colors) for (const size of type.sizes) v.push({ id: variantSeq++, title: `${color} / ${size}`, options: { color, size } });
        variantCache.set(key, v);
      }
      await sleep(120);
      return variantCache.get(key);
    },
    async uploadImage({ fileName }) { await sleep(250); const id = rid(); uploads.set(id, fileName); return { id, file_name: fileName, preview_url: null }; },
    async createProduct(shop, payload) {
      await sleep(500);
      const id = rid();
      const p = { id, shop_id: shop, ...payload, visible: false, is_locked: false, external: null, created_at: new Date().toISOString() };
      products.set(id, p);
      return p;
    },
    async updateProduct(shop, id, payload) {
      await sleep(350);
      const p = products.get(id);
      if (!p) throw Object.assign(new Error('Product not found (mock)'), { status: 404 });
      Object.assign(p, payload, { updated_at: new Date().toISOString() });
      return p;
    },
    async getProduct(shop, id) { return products.get(id); },
    async publishProduct(shop, id) {
      await sleep(700);
      const p = products.get(id);
      if (!p) throw Object.assign(new Error('Product not found (mock)'), { status: 404 });
      const listingId = p.external?.id || String(4000000000 + Math.floor(Math.random() * 99999999));
      p.external = { id: listingId, handle: `mock-etsy-listing-${listingId}` };
      p.visible = true;
      return {};
    },
  };
}

// Etsy digital-download listings. Printify has no digital products, so this goes to Etsy directly
// (Etsy Open API v3: createDraftListing with type=download, then uploadListingFile, then activate).
// Mock only for now; live needs the Etsy OAuth connection the store manager already handles.
export function createEtsyDigitalClient() {
  const listings = new Map();
  return {
    mode: 'mock',
    async createDigitalListing(draft) {
      await sleep(600);
      const id = String(4100000000 + Math.floor(Math.random() * 99999999));
      listings.set(id, { id, ...draft, state: 'draft' });
      return { listing_id: id, state: 'draft' };
    },
    async updateDigitalListing(id, patch) {
      await sleep(400);
      const l = listings.get(id) || { id };
      Object.assign(l, patch);
      listings.set(id, l);
      return { listing_id: id, state: l.state };
    },
    async activate(id) { await sleep(300); const l = listings.get(id); if (l) l.state = 'active'; return { listing_id: id, state: 'active' }; },
  };
}
