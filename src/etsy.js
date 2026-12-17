import crypto from 'node:crypto';
import { getSetting, setSetting } from './db.js';
import { fromEtsyListing } from './ingest.js';

/**
 * Etsy Open API v3. OAuth 2.0 with PKCE; the app's keystring (and shared secret)
 * come from ETSY_KEYSTRING / ETSY_SHARED_SECRET. Store connection is UI-only by design:
 * the MCP server never sees tokens.
 */
const API = 'https://api.etsy.com/v3/application';
const SCOPES = ['listings_r', 'listings_w', 'transactions_r', 'shops_r'];
const pending = new Map(); // state -> verifier

export const etsyConfigured = () => !!process.env.ETSY_KEYSTRING;
const apiKey = () => (process.env.ETSY_SHARED_SECRET ? `${process.env.ETSY_KEYSTRING}:${process.env.ETSY_SHARED_SECRET}` : process.env.ETSY_KEYSTRING);
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function authUrl(redirectUri) {
  const verifier = b64url(crypto.randomBytes(48));
  const state = b64url(crypto.randomBytes(16));
  pending.set(state, verifier);
  const params = new URLSearchParams({
    response_type: 'code', client_id: process.env.ETSY_KEYSTRING, redirect_uri: redirectUri,
    scope: SCOPES.join(' '), state,
    code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256',
  });
  return `https://www.etsy.com/oauth/connect?${params}`;
}

async function tokenRequest(body) {
  const res = await fetch('https://api.etsy.com/v3/public/oauth/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({ client_id: process.env.ETSY_KEYSTRING, ...body }),
  });
  if (!res.ok) throw new Error(`Etsy token exchange failed: ${res.status} ${await res.text()}`);
  const t = await res.json();
  return { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: Date.now() + t.expires_in * 1000 };
}

export async function handleCallback({ code, state }, redirectUri) {
  const verifier = pending.get(state);
  if (!verifier) throw new Error('Unknown or expired sign-in attempt; start again');
  pending.delete(state);
  const token = await tokenRequest({ grant_type: 'authorization_code', redirect_uri: redirectUri, code, code_verifier: verifier });
  // The access token is prefixed with the user id.
  const userId = token.access_token.split('.')[0];
  await setSetting('etsy', { mode: 'live', token, userId });
  const me = await call('/users/me');
  const shop = await call(`/shops/${me.shop_id}`);
  await setSetting('etsy', { mode: 'live', token, userId, shopId: me.shop_id, shopName: shop.shop_name, shopUrl: shop.url });
  return { shopName: shop.shop_name };
}

async function call(pathname, init = {}) {
  const conn = await getSetting('etsy');
  if (!conn?.token) throw new Error('Etsy is not connected');
  if (Date.now() > conn.token.expires_at - 60_000) {
    conn.token = await tokenRequest({ grant_type: 'refresh_token', refresh_token: conn.token.refresh_token });
    await setSetting('etsy', conn);
  }
  const res = await fetch(`${API}${pathname}`, {
    ...init, headers: { 'x-api-key': apiKey(), authorization: `Bearer ${conn.token.access_token}`, accept: 'application/json', ...init.headers },
  });
  if (!res.ok) throw new Error(`Etsy ${pathname}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

export async function connection() {
  const c = await getSetting('etsy');
  return c ? { mode: c.mode, shopName: c.shopName, shopUrl: c.shopUrl } : null;
}

export async function fetchListings() {
  const c = await getSetting('etsy');
  const out = [];
  for (let offset = 0; offset < 500; offset += 100) {
    const page = await call(`/shops/${c.shopId}/listings?state=active&limit=100&offset=${offset}&includes=Images`);
    out.push(...page.results.map((l) => fromEtsyListing(l, c.shopName)));
    if (page.results.length < 100) break;
  }
  return out;
}

/** Open (unshipped) receipts mapped to our order shape. */
export async function fetchOrders() {
  const c = await getSetting('etsy');
  const page = await call(`/shops/${c.shopId}/receipts?was_shipped=false&limit=50`);
  return page.results.map((r) => ({
    _id: `etsy-${r.receipt_id}`, platform: 'etsy', externalId: r.receipt_id, buyer: r.name,
    shipTo: { city: r.city, state: r.state, country: r.country_iso },
    items: (r.transactions || []).map((t) => ({
      title: t.title, qty: t.quantity, productId: `etsy-${t.listing_id}`,
      size: t.variations?.find((v) => /size/i.test(v.formatted_name))?.formatted_value,
      color: t.variations?.find((v) => /colou?r/i.test(v.formatted_name))?.formatted_value,
      shipBy: t.expected_ship_date ? new Date(t.expected_ship_date * 1000).toISOString().slice(0, 10) : null,
    })),
    total: r.grandtotal ? r.grandtotal.amount / r.grandtotal.divisor : null,
    createdAt: new Date(r.create_timestamp * 1000).toISOString(), status: 'open',
    gift: r.is_gift, note: r.message_from_buyer || '',
  }));
}

/** Push title, description and tags of one listing. Only called on an explicit click. */
export async function pushListing(listingId, { title, description, tags }) {
  const c = await getSetting('etsy');
  const body = new URLSearchParams();
  if (title) body.set('title', title);
  if (description) body.set('description', description);
  if (tags) body.set('tags', tags.join(','));
  return call(`/shops/${c.shopId}/listings/${listingId}`, { method: 'PATCH', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
}

// ---- sample draft listing (never published) ----
let tshirtTaxonomy = null;
async function findTaxonomyId(name = 't-shirts') {
  if (tshirtTaxonomy) return tshirtTaxonomy;
  const { results } = await call('/seller-taxonomy/nodes');
  const walk = (nodes) => { for (const n of nodes) { if (n.name.toLowerCase() === name) return n.id; const hit = walk(n.children || []); if (hit) return hit; } return null; };
  tshirtTaxonomy = walk(results);
  return tshirtTaxonomy;
}

/**
 * Create a listing on the connected shop in state "draft". Drafts are not visible
 * to buyers and cost nothing until the seller publishes them in Shop Manager.
 * This function never sets state=active.
 */
export async function createDraftListing({ title, description, tags = [], price, quantity = 1, productType }) {
  const c = await getSetting('etsy');
  if (c?.mode !== 'live') throw new Error('Connect your live Etsy shop first');
  const [taxonomyId, ship, returns] = await Promise.all([
    findTaxonomyId(productType === 'jeans' ? 'jeans' : 't-shirts'),
    call(`/shops/${c.shopId}/shipping-profiles`).catch(() => ({ results: [] })),
    call(`/shops/${c.shopId}/policies/return`).catch(() => ({ results: [] })),
  ]);
  if (!ship.results?.length) throw new Error('Your Etsy shop has no shipping profile yet. Add one in Shop Manager > Settings > Delivery, then try again.');
  const body = new URLSearchParams({
    quantity: String(quantity), title: String(title).slice(0, 140), description: String(description || title),
    price: String(price || 25), who_made: 'i_did', when_made: 'made_to_order', taxonomy_id: String(taxonomyId || 482),
    type: 'physical', shipping_profile_id: String(ship.results[0].shipping_profile_id), is_supply: 'false',
  });
  if (returns.results?.length) body.set('return_policy_id', String(returns.results[0].return_policy_id));
  const clean = [...new Set(tags.map((t) => String(t).replace(/[^\p{L}\p{N} '-]/gu, '').trim().slice(0, 20)).filter(Boolean))].slice(0, 13);
  if (clean.length) body.set('tags', clean.join(','));
  const l = await call(`/shops/${c.shopId}/listings`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
  return { listingId: l.listing_id, state: l.state, url: `https://www.etsy.com/your/shops/me/listing-editor/edit/${l.listing_id}` };
}
