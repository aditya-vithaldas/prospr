import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { ROOT } from './util.js';
import { openaiCreate } from './openai.js';

const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-opus-5-5';
let client;

/** Which model provider runs the agent: LLM_PROVIDER=openai|claude, else OpenAI when OPENAI_API_KEY is set. */
export const PROVIDER = (process.env.LLM_PROVIDER || (process.env.OPENAI_API_KEY ? 'openai' : 'claude')).toLowerCase();
export const MODEL = PROVIDER === 'openai' ? `OpenAI ${process.env.OPENAI_MODEL || '(cheapest GPT nano)'}` : CLAUDE_MODEL;

export function claudeAvailable() {
  if (process.env.DISABLE_CLAUDE || process.env.DISABLE_LLM) return false;
  if (PROVIDER === 'openai') return !!process.env.OPENAI_API_KEY;
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE) return true;
  return fs.existsSync(path.join(process.env.HOME || '', '.config', 'anthropic')); // `ant auth login`
}

/** The model client. Both providers accept the same `beta.messages.create` call (see openai.js). */
export const claude = () => (client ||= PROVIDER === 'openai'
  ? { beta: { messages: { create: (p) => openaiCreate(p) } } }
  : new Anthropic());

/** Shared request settings: server-side refusal fallbacks on, adaptive thinking (default on this model). */
export const base = { model: CLAUDE_MODEL, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' };

/** The standard the agent validates against, loaded fresh each run so edits apply immediately. */
export function standards() {
  const dir = path.join(ROOT, 'principles');
  const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const platforms = fs.readdirSync(path.join(dir, 'platforms')).filter((f) => f.endsWith('.md')).sort();
  return [read('PRINCIPLES.md'), ...platforms.map((f) => read(path.join('platforms', f)))].join('\n\n---\n\n');
}

/** One structured-output call. Throws on refusal or bad JSON so callers can fall back. */
export async function askJson({ system, content, schema, effort = 'medium', maxTokens = 16000 }) {
  const res = await claude().beta.messages.create({
    ...base, max_tokens: maxTokens,
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    output_config: { effort, format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content }],
  });
  if (res.stop_reason === 'refusal') throw new Error('The model declined this request');
  const text = res.content.find((b) => b.type === 'text')?.text;
  return JSON.parse(text);
}
