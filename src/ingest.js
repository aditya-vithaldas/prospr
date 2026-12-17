import fs from 'node:fs';
import path from 'node:path';
import { slug } from './util.js';

/**
 * Bring products in from a folder, a web page or Etsy, and normalise them to one shape.
 * Images from a local folder are served through /media/<sourceId>/<file>.
 */
const IMG = /\.(jpe?g|png|webp|gif)$/i;
export const sourceRoots = new Map(); // sourceId -> absolute folder

export function registerRoot(sourceId, dir) { sourceRoots.set(sourceId, path.resolve(dir)); }

export function normalise(raw, source) {
  const p = { ...raw };
  delete p.imagePrompt;
  p._id = String(raw._id || raw.id || slug(raw.title) || Math.random().toString(36).slice(2, 9));
  p.productType = raw.productType || 't-shirt';
  p.tags = (raw.tags || []).map(String);
  p.images = (raw.images || []).map((im) => (typeof im === 'string' ? { src: im } : im));
  p.source = source;
  p.importedAt = new Date().toISOString();
  return p;
}

/** A folder holding catalog.json (array), or one subfolder per product with product.json and images. */
export function importFolder(dir) {
  const abs = path.resolve(dir.replace(/^~(?=$|\/)/, process.env.HOME || '~'));
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) throw new Error(`Folder not found: ${abs}`);
  const sourceId = `folder-${slug(path.basename(abs))}`;
  registerRoot(sourceId, abs);
  const media = (rel) => ({ src: `/media/${sourceId}/${rel.split(path.sep).map(encodeURIComponent).join('/')}` });
  const source = { type: 'folder', ref: abs, sourceId };

  const catalog = path.join(abs, 'catalog.json');
  if (fs.existsSync(catalog)) {
    const items = JSON.parse(fs.readFileSync(catalog, 'utf8'));
    return items.map((it) => normalise({ ...it, images: (it.images || []).map((im) => (/^https?:/.test(im) ? { src: im } : media(im))) }, source));
  }
  const products = [];
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const d = path.join(abs, entry.name);
    const files = fs.readdirSync(d);
    let meta = {};
    const json = files.find((f) => /^product\.json$/i.test(f));
    if (json) meta = JSON.parse(fs.readFileSync(path.join(d, json), 'utf8'));
    const txt = files.find((f) => /\.(txt|md)$/i.test(f));
    if (txt && !meta.description) meta.description = fs.readFileSync(path.join(d, txt), 'utf8').trim();
    meta.title ||= entry.name.replace(/[-_]+/g, ' ');
    meta.id ||= slug(entry.name);
    meta.images = files.filter((f) => IMG.test(f)).sort().map((f) => path.join(entry.name, f));
    products.push(normalise({ ...meta, images: meta.images.map(media) }, source));
  }
  if (!products.length) {
    // Flat folder of photos: one product per image.
    for (const f of fs.readdirSync(abs).filter((x) => IMG.test(x))) {
      products.push(normalise({ id: slug(f.replace(IMG, '')), title: f.replace(IMG, '').replace(/[-_]+/g, ' '), images: [media(f)] }, source));
    }
  }
  if (!products.length) throw new Error('No catalog.json, product folders or photos found there');
  return products;
}

/** A product page or shop page. Reads JSON-LD Product data, Shopify's .json, then Open Graph tags. */
export async function importUrl(url, { extractWithClaude } = {}) {
  const u = new URL(url);
  const res = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 StoreManager/0.1', accept: 'text/html,application/json' } });
  if (!res.ok) throw new Error(`${u.hostname} answered ${res.status}`);
  const html = await res.text();
  const source = { type: 'url', ref: u.href };

  // Shopify stores expose /products.json (whole shop) and <product>.json.
  if (/cdn\.shopify|Shopify\.theme/i.test(html)) {
    const tryJson = async (href) => { try { const r = await fetch(href); return r.ok ? r.json() : null; } catch { return null; } };
    const one = u.pathname.includes('/products/') ? await tryJson(`${u.origin}${u.pathname.replace(/\/$/, '')}.json`) : null;
    const many = one ? null : await tryJson(`${u.origin}/products.json?limit=50`);
    const list = one ? [one.product] : many?.products;
    if (list?.length) return list.map((sp) => fromShopify(sp, u.origin, source));
  }

  const products = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const nodes = [data].flat().flatMap((n) => n?.['@graph'] || n);
    for (const n of nodes) {
      const types = [n?.['@type']].flat();
      if (types.includes('Product')) products.push(fromJsonLd(n, source));
      if (types.includes('ItemList')) for (const it of n.itemListElement || []) if (it.item?.['@type'] === 'Product') products.push(fromJsonLd(it.item, source));
    }
  }
  if (products.length) return products;

  if (extractWithClaude) {
    const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 30000);
    const imgs = [...html.matchAll(/<img[^>]+src="([^"]+)"/gi)].map((m) => new URL(m[1], u).href).filter((s) => /\.(jpe?g|png|webp)/i.test(s)).slice(0, 12);
    const found = await extractWithClaude({ url: u.href, text, images: imgs });
    if (found?.length) return found.map((p) => normalise(p, source));
  }

  const og = (k) => html.match(new RegExp(`<meta[^>]+property=["']og:${k}["'][^>]+content=["']([^"']+)`, 'i'))?.[1];
  if (og('title')) return [normalise({ title: og('title'), description: og('description'), images: og('image') ? [og('image')] : [] }, source)];
  throw new Error('No product data found on that page');
}

function fromJsonLd(n, source) {
  const offer = [n.offers].flat()[0] || {};
  const price = Number(offer.price || offer.lowPrice || [offer.offers].flat()[0]?.price) || undefined;
  return normalise({
    id: n.sku || n.productID || slug(n.name),
    title: n.name, description: stripHtml(n.description || ''),
    images: [n.image].flat().filter(Boolean).map((im) => (typeof im === 'string' ? im : im.url)),
    price, currency: offer.priceCurrency, brand: typeof n.brand === 'string' ? n.brand : n.brand?.name,
    colors: n.color ? [n.color] : undefined, material: n.material, sizes: n.size ? [n.size].flat() : undefined,
  }, source);
}

function fromShopify(sp, origin, source) {
  const opt = (name) => sp.options?.find((o) => new RegExp(name, 'i').test(o.name))?.values;
  return normalise({
    id: `shopify-${sp.id}`, title: sp.title, description: stripHtml(sp.body_html || ''),
    tags: Array.isArray(sp.tags) ? sp.tags : String(sp.tags || '').split(',').map((t) => t.trim()).filter(Boolean),
    images: (sp.images || []).map((i) => i.src), price: Number(sp.variants?.[0]?.price) || undefined,
    sizes: opt('size'), colors: opt('colou?r'), brand: sp.vendor,
    productType: /jean|denim/i.test(`${sp.product_type} ${sp.title}`) ? 'jeans' : 't-shirt',
    url: `${origin}/products/${sp.handle}`,
  }, source);
}

const stripHtml = (s) => s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/[ \t]+/g, ' ').trim();

/** Etsy listing (API v3 shape, includes=Images) to our product. */
export function fromEtsyListing(l, shopName) {
  const price = l.price ? l.price.amount / l.price.divisor : undefined;
  return normalise({
    id: `etsy-${l.listing_id}`, title: l.title, description: l.description, tags: l.tags,
    images: (l.images || []).map((i) => i.url_fullxfull || i.url_570xN), price, currency: l.price?.currency_code,
    stock: l.quantity, materials: l.materials, material: l.materials?.join(', ') || undefined,
    madeBy: l.who_made === 'i_did' ? 'me' : l.who_made === 'someone_else' ? 'reseller' : 'production_partner',
    processingDays: l.processing_max || undefined, shopName,
    productType: /jean|denim/i.test(l.title) ? 'jeans' : 't-shirt',
    platforms: { etsy: { listingId: l.listing_id, url: l.url, state: l.state } },
  }, { type: 'etsy', ref: l.url, listingId: l.listing_id });
}
