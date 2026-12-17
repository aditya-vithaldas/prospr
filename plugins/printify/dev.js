// Standalone harness: runs the plugin with the same { app, db, tools, ui, events } contract the
// store manager provides, so the UI can be tried before the main app's plugin loader exists.
//   npm install && npm run dev   ->  http://localhost:4319
import express from 'express';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import register from './index.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4319;

const store = new Map();
const db = {
  mongo: null,
  col(name) {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name);
    return {
      all: async (q = {}) => [...m.values()].filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)),
      get: async (id) => structuredClone(m.get(id) || null),
      put: async (doc) => { m.set(doc._id, structuredClone(doc)); return doc; },
      patch: async (id, set) => { const d = { ...(m.get(id) || { _id: id }), ...set }; m.set(id, d); return d; },
      remove: async (id) => m.delete(id),
    };
  },
};

const registry = new Map();
const tools = { register: (t) => registry.set(t.name, t) };
const panels = [], actions = [];
const ui = { panel: (p) => panels.push(p), action: (a) => actions.push(a) };

const SAMPLE_GAPS = [
  { id: 'gap_1', platform: 'etsy', kind: 'null_search', query: 'pickleball dad shirt', monthlySearches: 4400, results: 37, recommendation: 'Funny "Pickleball Dad" retro tee, neon colours, $27', sample: true },
  { id: 'gap_2', platform: 'etsy', kind: 'null_search', query: 'cottagecore mushroom hoodie', monthlySearches: 2900, results: 52, recommendation: 'Vintage badge hoodie "Mushroom Club" earth tones in sand and maroon', sample: true },
  { id: 'gap_3', platform: 'etsy', kind: 'best_seller', query: 'printable affirmation wall art', monthlySearches: 12100, results: 980, recommendation: 'Printable wall art "You Are Doing Great" minimal boho', sample: true },
];
const events = Object.assign(new EventEmitter(), { getGaps: async () => SAMPLE_GAPS });

const app = express();
app.use(express.json());
await register({ app, db, tools, ui, events });

app.get('/api/gaps', (req, res) => res.json(SAMPLE_GAPS));
app.get('/api/products', async (req, res) => res.json(await db.col('products').all()));
app.get('/api/ui', (req, res) => res.json({ panels, actions }));
app.get('/api/tools', (req, res) => res.json([...registry.values()].map(({ name, description, approval }) => ({ name, description, approval: !!approval }))));
app.post('/api/tools/:name', async (req, res) => {
  const t = registry.get(req.params.name);
  if (!t) return res.status(404).json({ error: 'No such tool' });
  try {
    const args = z.object(t.input).parse(req.body || {});
    if (t.approval && !req.query.approved) return res.status(409).json({ needsApproval: true, tool: t.name, args });
    res.json(await t.handler(args));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/', (req, res) => res.sendFile(path.join(DIR, 'dev.html')));
app.listen(PORT, () => console.log(`Printify plugin dev harness on http://localhost:${PORT}`));
