import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { col, dbMode } from './db.js';
import * as tools from './tools.js';
import { events, getGaps } from './service.js';
import { ROOT } from './util.js';

/**
 * Plugins live in plugins/<id>/index.js and export register({ app, db, tools, ui, events }).
 * - app: Express app (null when running as the stdio MCP server). Mount under /api/plugins/<id>.
 * - db: { col(name), mongo } — col() works with MongoDB and the JSON-file fallback.
 * - tools: tools.register({ name, description, input (zod shape), handler, approval })
 * - ui: ui.panel({ id, title, url, icon }) side panel; ui.action({ id, label, where: 'product'|'gap', panel })
 * - events: EventEmitter ('product.updated', 'gaps.updated', 'catalog.updated'); events.getGaps()
 */
export const ui = { panels: [], actions: [] };
export const loaded = [];

export async function loadPlugins({ app }) {
  const dir = path.join(ROOT, 'plugins');
  if (!fs.existsSync(dir)) return loaded;
  events.getGaps = getGaps;
  for (const id of fs.readdirSync(dir)) {
    const entry = path.join(dir, id, 'index.js');
    if (!fs.existsSync(entry)) continue;
    try {
      const mod = await import(pathToFileURL(entry).href);
      const reg = mod.register || mod.default;
      if (typeof reg !== 'function') throw new Error('no register() export');
      await reg({
        app,
        db: { col, mongo: dbMode() === 'mongodb' ? (await import('./db.js')).mongoDb?.() : null },
        tools: { register: tools.register, run: tools.runTool, list: tools.allTools },
        ui: {
          panel: (p) => ui.panels.push({ plugin: id, ...p }),
          action: (a) => ui.actions.push({ plugin: id, ...a }),
        },
        events,
      });
      loaded.push(id);
      console.error(`Plugin loaded: ${id}`);
    } catch (e) {
      console.error(`Plugin ${id} failed to load: ${e.message}`);
    }
  }
  return loaded;
}
