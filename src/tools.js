import { z } from 'zod';
import * as s from './service.js';
import { PLATFORM_IDS } from './platforms.js';

/**
 * The shared tool registry: every onboarding operation, described once, used by the
 * MCP server, the "Ask the agent" chat and plugins. Connecting a store and signing in
 * stay in the UI on purpose, so no tool here takes credentials.
 * approval: true marks tools that change a marketplace; the chat agent asks first.
 */
const platform = z.enum(PLATFORM_IDS);
const registry = new Map();

export function register(t) {
  if (registry.has(t.name)) throw new Error(`Tool ${t.name} already registered`);
  registry.set(t.name, { approval: false, ...t });
}
export const allTools = () => [...registry.values()];
export const getTool = (name) => registry.get(name);

register({ name: 'onboarding_status', description: 'Where onboarding stands: connected source, products imported and reviewed, whether Claude and live Etsy are available.', input: {}, handler: () => s.onboardingState() });
register({ name: 'import_catalog', description: 'Import products. source "etsy" uses the store connected in the UI (or the demo shop), "folder" reads a local folder (catalog.json or one subfolder per product), "url" reads a product or shop page.', input: { source: z.enum(['etsy', 'folder', 'url']), ref: z.string().optional().describe('Folder path or URL; not needed for etsy') }, handler: (a) => s.importCatalog(a) });
register({ name: 'list_products', description: 'List products with readiness score (0-100), status (on_track, needs_work, blocked) and open finding counts, worst first.', input: { status: z.enum(['on_track', 'needs_work', 'blocked']).optional() }, handler: (a) => s.listProducts(a) });
register({ name: 'get_product', description: 'Full product: fields, findings (each with principle, severity, message and fix), per-platform drafts and readiness.', input: { productId: z.string() }, handler: ({ productId }) => s.getProduct(productId) });
register({ name: 'review_product', description: 'Run the onboarding agent on one product: checks it against PRINCIPLES.md and the platform files and writes an Etsy, eBay and Amazon draft.', input: { productId: z.string() }, handler: ({ productId }) => s.reviewProduct(productId) });
register({ name: 'review_all', description: 'Run the onboarding agent on every product not reviewed yet (or all, with onlyUnreviewed false).', input: { onlyUnreviewed: z.boolean().optional() }, handler: (a) => s.reviewAll(a) });
register({ name: 'apply_fix', description: 'Apply the one-click fix of a finding. Pass input values for fixes that need the seller\'s facts (e.g. {"printMethod":"DTG"}).', input: { productId: z.string(), findingId: z.string(), input: z.record(z.string(), z.any()).optional() }, handler: (a) => s.applyFix(a.productId, a.findingId, a.input) });
register({ name: 'apply_all_fixes', description: 'Apply every fix on a product that needs no input from the seller.', input: { productId: z.string() }, handler: ({ productId }) => s.applyAllFixes(productId) });
register({ name: 'fix_all_products', description: 'Apply every one-click fix that needs no input from the seller, on every product.', input: {}, handler: () => s.fixAllProducts() });
register({ name: 'catalog_insights', description: 'Across all products: top strengths and weaknesses judged by what works on Etsy, with how many products each affects.', input: {}, handler: () => s.catalogInsights() });
register({ name: 'shop_activity', description: 'Recent shop activity (views, favourites, baskets, searches, sales), each with a proactive recommendation and an optional one-click action. Demo data until Etsy stats are connected.', input: { count: z.number().int().optional() }, handler: (a) => s.shopActivity(a) });
register({ name: 'recommendations', description: 'Two or three simple recommendations for the dashboard; the seller approves or dismisses each.', input: {}, handler: () => s.recommendations() });
register({ name: 'dismiss_recommendation', description: 'Hide one dashboard recommendation.', input: { id: z.string() }, handler: (a) => s.dismissRecommendation(a.id) });
register({ name: 'shop_stats', description: 'Daily views, favourites, orders and revenue for the last 30 days (sample data until Etsy shop stats are connected).', input: {}, handler: () => s.shopStats() });
register({ name: 'store_score', description: 'Whole-store readiness: average score, counts on track / needs work / blocked, products ready per platform.', input: {}, handler: () => s.storeScore() });
register({ name: 'top_fixes', description: 'The most common problems across the catalog, worst first, with how many products each affects and whether a one-click fix exists.', input: { limit: z.number().int().optional() }, handler: (a) => s.topFixes(a.limit) });
register({ name: 'apply_fix_everywhere', description: 'Apply the one-click fix for one principle (e.g. T8) on every product that has it open.', input: { principle: z.string() }, handler: ({ principle }) => s.applyFixEverywhere(principle) });
register({ name: 'set_preferences', description: 'Seller preferences from onboarding, e.g. which marketplaces to sell on (etsy, ebay, amazon).', input: { sellOn: z.array(z.enum(['etsy', 'ebay', 'amazon'])).optional(), onboarded: z.boolean().optional().describe('Mark first-run onboarding as finished') }, handler: (a) => s.setPreferences(a) });
register({ name: 'get_preferences', description: 'Seller preferences set during onboarding.', input: {}, handler: () => s.getPreferences() });
register({ name: 'etsy_create_sample_draft', approval: true, description: 'Save one product to the connected live Etsy shop as a draft listing. Drafts are not published or visible to buyers. Defaults to the best-scoring product.', input: { productId: z.string().optional() }, handler: (a) => s.createEtsySampleDraft(a.productId) });
register({ name: 'dismiss_finding', description: 'Dismiss a finding the seller disagrees with.', input: { productId: z.string(), findingId: z.string() }, handler: (a) => s.dismissFinding(a.productId, a.findingId) });
register({ name: 'update_product', description: 'Change product fields directly (title, description, tags, sizes, colors, material, weight, fit, department, care, printMethod, productType, brand, price, cost, stock).', input: { productId: z.string(), patch: z.record(z.string(), z.any()) }, handler: (a) => s.updateProduct(a.productId, a.patch).then((p) => ({ ok: true, readiness: p.readiness })) });
register({ name: 'undo_last_change', description: 'Undo the last change to a product.', input: { productId: z.string() }, handler: ({ productId }) => s.undo(productId).then((p) => ({ ok: true, title: p.title })) });
register({ name: 'update_draft', description: 'Edit a per-platform draft (title, description, tags, bullets, category, price).', input: { productId: z.string(), platform, patch: z.record(z.string(), z.any()) }, handler: (a) => s.updateDraft(a.productId, a.platform, a.patch).then(() => ({ ok: true })) });
register({ name: 'approve_draft', description: 'Mark a platform draft as checked by the seller. Refused while blockers are open.', input: { productId: z.string(), platform }, handler: (a) => s.approveDraft(a.productId, a.platform) });
register({ name: 'publish_listing', description: 'Publish an approved draft to the marketplace (live Etsy updates the listing; other channels are simulated in this demo).', input: { productId: z.string(), platform }, approval: true, handler: (a) => s.publishDraft(a.productId, a.platform) });
register({ name: 'platform_analysis', description: 'One marketplace: its rules, how many products are ready, best sellers, null searches (sample data) and gaps.', input: { platform }, handler: ({ platform: p }) => s.platformAnalysis(p).then(({ doc, ...rest }) => rest) });
register({ name: 'refresh_gaps', description: 'Recompute catalog gaps against best sellers and null searches on every platform.', input: {}, handler: () => s.computeGaps() });
register({ name: 'apply_gap', description: 'One-click action for a gap: add the search phrase to the closest product, or add a product idea to the catalog.', input: { gapId: z.string() }, handler: ({ gapId }) => s.applyGap(gapId) });
register({ name: 'sync_orders', description: 'Pull open sales orders from connected marketplaces.', input: {}, handler: () => s.syncOrders() });
register({ name: 'list_orders', description: 'Orders sorted by ship-by date, each with a fulfilment plan (carrier, packing, platform steps, urgency).', input: { status: z.enum(['open', 'shipped']).optional() }, handler: (a) => s.listOrders(a) });
register({ name: 'fulfilment_plan', description: 'How to fulfil one order.', input: { orderId: z.string() }, handler: ({ orderId }) => s.fulfilmentPlan(orderId) });
register({ name: 'mark_order_step', description: 'Tick a fulfilment step done.', input: { orderId: z.string(), stepId: z.string(), done: z.boolean().optional() }, handler: (a) => s.markOrderStep(a.orderId, a.stepId, a.done ?? true) });
register({ name: 'mark_shipped', description: 'Mark an order shipped with optional tracking number.', input: { orderId: z.string(), tracking: z.string().optional() }, handler: (a) => s.markShipped(a.orderId, a.tracking) });
register({ name: 'get_principles', description: 'The listing standard the agent validates against (PRINCIPLES.md plus the platform files).', input: {}, handler: () => s.principles() });

/** JSON Schema for the Messages API / UI. */
export function jsonSchemaFor(t) {
  const schema = z.toJSONSchema(z.object(t.input));
  delete schema.$schema;
  return schema;
}

export async function runTool(name, args = {}) {
  const t = registry.get(name);
  if (!t) throw new Error(`Unknown tool ${name}`);
  const parsed = z.object(t.input).parse(args);
  return t.handler(parsed);
}
