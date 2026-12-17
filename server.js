import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { initDb, dbMode, recentActivity } from './src/db.js';
import { loadPlugins, ui } from './src/plugins.js';
import { allTools, jsonSchemaFor, runTool } from './src/tools.js';
import { buildMcpServer } from './src/mcp.js';
import { chat } from './src/chat.js';
import { claudeAvailable, MODEL } from './src/claude.js';
import { sourceRoots, importFolder } from './src/ingest.js';
import * as etsy from './src/etsy.js';
import * as svc from './src/service.js';
import { ROOT } from './src/util.js';

const PORT = Number(process.env.PORT || 3220);
const app = express();
const jsonBody = express.json({ limit: '2mb' });
app.use((req, res, next) => (req.method === 'PUT' && req.path.startsWith('/api/uploads/') ? next() : jsonBody(req, res, next))); // uploads are raw bytes, even catalog.json
app.use(express.static(path.join(ROOT, 'public')));

await initDb();
await svc.recheckAll().catch((e) => console.error("Recheck failed:", e.message));
// Re-register folders imported before a restart so their photos still load.
try { importFolder(path.join(ROOT, 'sample-catalog')); } catch { /* no sample catalog */ }
for (const s of (await (await import('./src/db.js')).getSetting('sources', [])).filter((x) => x.type === 'folder')) { try { importFolder(s.ref); } catch { /* moved */ } }
await loadPlugins({ app });

const ok = (fn) => async (req, res) => {
  try { res.json(await fn(req, res)); } catch (e) { res.status(400).json({ error: e.message }); }
};

// ---- app state ----
app.get('/api/state', ok(async () => ({
  ...(await svc.onboardingState()),
  integrations: { claude: claudeAvailable(), model: MODEL, store: dbMode(), etsyLive: etsy.etsyConfigured() },
  ui, mcpUrl: `http://localhost:${PORT}/mcp`,
})));
app.get('/api/gaps', ok(() => svc.getGaps()));
app.get('/api/activity', ok(() => recentActivity(40)));
app.get('/api/tools', ok(() => allTools().map((t) => ({ name: t.name, description: t.description, approval: t.approval, input: jsonSchemaFor(t) }))));

// Every operation the UI performs goes through the same tools agents use over MCP.
const BACKGROUND = new Set(['review_all', 'refresh_gaps']);
app.post('/api/tools/:name', ok(async (req) => {
  if (BACKGROUND.has(req.params.name)) {
    runTool(req.params.name, req.body).catch((e) => console.error(e));
    return { started: true };
  }
  return runTool(req.params.name, req.body);
}));

// ---- folder picked in the browser: files are uploaded one by one, then imported as a folder ----
const UPLOADS = path.join(ROOT, 'data', 'uploads');
const OK_FILE = /\.(jpe?g|png|webp|gif|json|txt|md)$/i;
app.put('/api/uploads/:batch/*rest', express.raw({ type: '*/*', limit: '30mb' }), (req, res) => {
  const batch = String(req.params.batch).replace(/[^a-z0-9-]/gi, '');
  const rel = [].concat(req.params.rest).join('/');
  const parts = rel.split('/').filter((x) => x && x !== '.' && x !== '..' && !x.startsWith('.'));
  if (!batch || !parts.length || !OK_FILE.test(parts.at(-1))) return res.status(400).json({ error: 'Unsupported file' });
  const dest = path.join(UPLOADS, batch, ...parts);
  if (!dest.startsWith(path.join(UPLOADS, batch) + path.sep)) return res.status(400).json({ error: 'Bad path' });
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'Expected file bytes' });
  fs.writeFileSync(dest, req.body);
  res.json({ ok: true });
});
app.post('/api/uploads/:batch/import', ok(async (req) => {
  const batch = String(req.params.batch).replace(/[^a-z0-9-]/gi, '');
  const root = String(req.body.root || '').replace(/[\/\\]|^\./g, '');
  const dir = path.join(UPLOADS, batch, root);
  if (!fs.existsSync(dir)) throw new Error('Nothing was uploaded');
  return runTool('import_catalog', { source: 'folder', ref: dir });
}));

// ---- store connection (UI only) ----
app.post('/api/connect/demo', ok(() => svc.connectDemoShop()));
// Start over (UI only, like store connection): needs an explicit confirm word.
app.post('/api/start-over', ok((req) => {
  if (req.body?.confirm !== 'start over') throw new Error('Confirm with {"confirm":"start over"}');
  return svc.startOver();
}));
const redirectUri = (req) => process.env.ETSY_REDIRECT_URI || `http://localhost:${PORT}/auth/etsy/callback`;
app.get('/auth/etsy', (req, res) => {
  if (!etsy.etsyConfigured()) return res.status(400).send('Set ETSY_KEYSTRING (and ETSY_SHARED_SECRET) in .env first.');
  res.redirect(etsy.authUrl(redirectUri(req)));
});
app.get('/auth/etsy/callback', async (req, res) => {
  try {
    if (req.query.error) throw new Error(String(req.query.error_description || req.query.error));
    await etsy.handleCallback(req.query, redirectUri(req));
    res.redirect('/onboard.html?connected=etsy');
  } catch (e) { res.status(400).send(`Etsy connection failed: ${e.message}`); }
});

// ---- media ----
app.get('/media/:sourceId/*rest', (req, res) => {
  const root = sourceRoots.get(req.params.sourceId);
  const rel = [].concat(req.params.rest).join('/');
  const file = root && path.resolve(root, rel);
  if (!file || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.status(404).end();
  res.sendFile(file);
});
app.get('/api/products/:id/size-chart.svg', async (req, res) => {
  try {
    const p = await svc.getProduct(req.params.id);
    const rows = p.sizeChart?.rows || [];
    const cols = rows[0] ? Object.keys(rows[0]) : ['size'];
    const h = 90 + rows.length * 44;
    const cell = (x, y, t, b) => `<text x="${x}" y="${y}" font-family="Inter,Arial" font-size="22" ${b ? 'font-weight="700"' : ''} fill="#14161A">${String(t).replace(/[<&]/g, '')}</text>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="${h}" viewBox="0 0 800 ${h}"><rect width="800" height="${h}" fill="#fff"/>${cell(40, 50, `Size chart (${p.sizeChart?.unit || 'in'})`, true)}${cols.map((c, i) => cell(40 + i * 180, 90, c[0].toUpperCase() + c.slice(1), true)).join('')}${rows.map((r, j) => cols.map((c, i) => cell(40 + i * 180, 134 + j * 44, r[c])).join('')).join('')}</svg>`;
    res.type('image/svg+xml').send(svg);
  } catch { res.status(404).end(); }
});

// ---- agent chat ----
app.post('/api/agent/chat', ok((req) => chat(String(req.body.sessionId || 'default'), String(req.body.message || ''), req.body.approval)));

// ---- MCP over HTTP (stateless) ----
app.post('/mcp', async (req, res) => {
  const server = buildMcpServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => { transport.close(); server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all('/mcp', (req, res) => res.status(405).json({ error: 'Use POST' }));

process.on('unhandledRejection', (e) => { console.error('\nStore Manager error (unhandled):', e?.stack || e); });
process.on('uncaughtException', (e) => { console.error('\nStore Manager crashed:', e?.stack || e); process.exit(1); });
process.on('exit', (code) => { if (code) console.error(`Store Manager stopped (exit code ${code}).`); });

const httpServer = app.listen(PORT, (err) => {
  if (err) {
    console.error(err.code === 'EADDRINUSE'
      ? `Port ${PORT} is already in use. Stop the other process (lsof -nP -iTCP:${PORT} -sTCP:LISTEN) or run PORT=3221 npm start.`
      : `Could not start on port ${PORT}: ${err.message}`);
    process.exit(1);
  }
  console.log(`Prospr on http://localhost:${PORT}  (MCP: http://localhost:${PORT}/mcp)`);
  console.log(`AI: ${claudeAvailable() ? MODEL : 'off (template mode)'} · storage: ${dbMode()} · Etsy live: ${etsy.etsyConfigured() ? 'yes' : 'no (demo shop)'}`);
});
