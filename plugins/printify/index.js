// Printify plugin for the Lightweight Store Manager.
// Contract (agreed with the core app): server.js calls `await register({ app, db, tools, ui, events })`.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createPrintifyClient, createEtsyDigitalClient } from './src/printify.js';
import { createService } from './src/service.js';
import { PRODUCT_TYPES, DIGITAL_TYPES, COLORS, PALETTES } from './src/catalog.js';
import { STYLES } from './src/design.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
export const id = 'printify';

export async function register({ app, db, tools, ui, events }) {
  const service = createService({ db, printify: createPrintifyClient(), etsyDigital: createEtsyDigitalClient(), events });
  const r = express.Router();
  r.use(express.json({ limit: '1mb' }));
  const wrap = (fn) => async (req, res) => {
    try { res.json(await fn(req)); } catch (e) { res.status(e.status && e.status < 600 ? e.status : 500).json({ error: e.message }); }
  };

  r.get('/config', wrap(async () => ({
    mode: service.mode(), colors: COLORS, palettes: PALETTES, styles: STYLES,
    types: Object.values(PRODUCT_TYPES).map(({ id, label, sizes, colors, blueprint, provider, defaultPrice }) => ({ id, kind: 'pod', label, sizes, colors, blueprint, provider, defaultPrice })),
    digitalTypes: Object.values(DIGITAL_TYPES).map(({ id, label, files, defaultPrice }) => ({ id, kind: 'digital', label, files, defaultPrice })),
  })));
  r.get('/drafts', wrap(() => service.list()));
  r.get('/drafts/:id', wrap((req) => service.get(req.params.id)));
  r.get('/by-product/:productId', wrap(async (req) => (await service.list()).find((d) => d.productId === req.params.productId) || null));
  r.post('/drafts', wrap((req) => service.draftFromPrompt(req.body || {})));
  r.patch('/drafts/:id', wrap((req) => service.update(req.params.id, req.body || {})));
  r.post('/drafts/:id/create', wrap((req) => service.createInPrintify(req.params.id)));
  r.post('/drafts/:id/publish', wrap((req) => service.publish(req.params.id)));
  r.get('/mockup/:id/:color.svg', async (req, res) => {
    const d = await service.rawDraft(req.params.id);
    const svg = service.mockupSvg(req.params.id, decodeURIComponent(req.params.color), d);
    if (!svg) return res.status(404).end();
    res.type('image/svg+xml').set('Cache-Control', 'no-store').send(svg);
  });

  app.use('/api/plugins/printify', r);
  app.use('/plugins/printify', express.static(path.join(DIR, 'public')));

  ui?.panel?.({ id: 'printify', title: 'Design with Printify', url: '/plugins/printify/panel.html', icon: 'shirt' });
  ui?.action?.({ id: 'printify-fill-gap', label: 'Create a product for this gap', where: 'gap', panel: 'printify' });
  ui?.action?.({ id: 'printify-edit', label: 'Edit print-on-demand product', where: 'product', panel: 'printify' });

  if (tools?.register) {
    tools.register({
      name: 'printify_create_product',
      description: 'Draft a new print-on-demand (t-shirt, hoodie, tote) or digital-download product from a description or a market gap. Shows a preview in the Create product panel. Creates nothing on Printify or Etsy.',
      input: { prompt: z.string().describe('What to make, e.g. "black retro tee that says Stay Weird, $28"'), gapId: z.string().optional() },
      handler: (a) => service.draftFromPrompt(a),
    });
    tools.register({
      name: 'printify_edit_draft',
      description: 'Change a draft product: title, description, tags, price, colors, sizes, or design {text, subtext, style, palette}.',
      input: { id: z.string(), title: z.string().optional(), description: z.string().optional(), tags: z.array(z.string()).optional(), price: z.number().optional(), colors: z.array(z.string()).optional(), sizes: z.array(z.string()).optional(), design: z.object({ text: z.string().optional(), subtext: z.string().optional(), style: z.string().optional(), palette: z.string().optional() }).optional() },
      handler: ({ id, ...patch }) => service.update(id, patch),
    });
    tools.register({
      name: 'printify_create',
      description: 'Create the drafted product in Printify (or an Etsy draft listing for digital products). Not yet visible to buyers.',
      input: { id: z.string() }, approval: true,
      handler: ({ id }) => service.createInPrintify(id),
    });
    tools.register({
      name: 'printify_publish',
      description: 'Publish a created product to Etsy, or push edits to an already-published listing.',
      input: { id: z.string() }, approval: true,
      handler: ({ id }) => service.publish(id),
    });
    tools.register({
      name: 'printify_update',
      description: 'Push the latest edits of a published product to its Etsy listing (same as publish on a changed product).',
      input: { id: z.string() }, approval: true,
      handler: ({ id }) => service.publish(id),
    });
    tools.register({
      name: 'printify_list_products',
      description: 'List products made with the Printify plugin and their status (draft, created, published, changed).',
      input: {}, handler: async () => (await service.list()).map(({ _id, title, kind, type, status, price, etsy }) => ({ id: _id, title, kind, type, status, price, etsy })),
    });
  }
  return { service };
}

export default register;
