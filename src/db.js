import fs from 'node:fs';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { ROOT } from './util.js';

/**
 * Tiny document store. MongoDB when MONGODB_URI is set, otherwise a JSON file
 * (data/db.json) so the demo keeps its state across restarts.
 * Collections: products, orders, findings live on products; settings; activity.
 */
const COLLECTIONS = ['products', 'orders', 'settings', 'activity', 'analyses'];
let mode = 'file';
let mdb, client;
const FILE = path.join(ROOT, 'data', 'db.json');
let mem = Object.fromEntries(COLLECTIONS.map((c) => [c, {}]));
let saveTimer = null;

export async function initDb() {
  const uri = process.env.MONGODB_URI;
  if (uri) {
    try {
      client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000, appName: 'storemanager' });
      await client.connect();
      mdb = client.db(process.env.MONGODB_DB || 'storemanager');
      await mdb.collection('activity').createIndex({ at: -1 });
      await mdb.collection('orders').createIndex({ createdAt: -1 });
      mode = 'mongodb';
      return mode;
    } catch (e) {
      // MONGODB_URI is set, so MongoDB is the store: fail loudly instead of quietly using a file.
      if (process.env.ALLOW_FILE_FALLBACK !== '1') throw new Error(`Could not connect to MongoDB: ${e.message}. Check MONGODB_URI in .env and that your IP is allowed in Atlas (Network Access).`);
      console.warn(`MongoDB unavailable (${e.message}); using data/db.json because ALLOW_FILE_FALLBACK=1`);
    }
  }
  try {
    const raw = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const c of COLLECTIONS) mem[c] = raw[c] || {};
  } catch { /* first run */ }
  mode = 'file';
  return mode;
}

export const dbMode = () => mode;
export const mongoDb = () => mdb || null;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fs.mkdirSync(path.dirname(FILE), { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(mem, null, 1));
  }, 150);
}

const clone = (x) => (x == null ? x : structuredClone(x));

export function col(name) {
  if (mode === 'mongodb') {
    const c = mdb.collection(name);
    return {
      all: (q = {}, sort = { _id: 1 }) => c.find(q).sort(sort).toArray(),
      get: (id) => c.findOne({ _id: id }),
      put: async (doc) => { await c.replaceOne({ _id: doc._id }, doc, { upsert: true }); return doc; },
      patch: async (id, set) => { await c.updateOne({ _id: id }, { $set: set }); return c.findOne({ _id: id }); },
      remove: (id) => c.deleteOne({ _id: id }),
      clear: () => c.deleteMany({}),
    };
  }
  const m = mem[name];
  return {
    all: async (q = {}) => Object.values(m).filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)).map(clone),
    get: async (id) => clone(m[id] || null),
    put: async (doc) => { m[doc._id] = clone(doc); persist(); return doc; },
    patch: async (id, set) => {
      if (!m[id]) return null;
      for (const [k, v] of Object.entries(set)) setPath(m[id], k, clone(v));
      persist();
      return clone(m[id]);
    },
    remove: async (id) => { delete m[id]; persist(); },
    clear: async () => { for (const k of Object.keys(m)) delete m[k]; persist(); },
  };
}

function setPath(obj, dotted, value) {
  const keys = dotted.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k] ??= {};
  o[keys.at(-1)] = value;
}

export async function logActivity(kind, msg, extra = {}) {
  const doc = { _id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at: new Date().toISOString(), kind, msg, ...extra };
  console.log(`[${kind}] ${msg}`);
  await col('activity').put(doc);
  return doc;
}

export async function recentActivity(limit = 40) {
  const all = await col('activity').all({}, { at: -1 });
  return all.sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, limit);
}

export async function getSetting(key, dflt = null) {
  return (await col('settings').get(key))?.value ?? dflt;
}
export async function setSetting(key, value) {
  return col('settings').put({ _id: key, value });
}
