import { claude, base, claudeAvailable, standards } from './claude.js';
import { allTools, jsonSchemaFor, getTool } from './tools.js';
import { logActivity } from './db.js';

/**
 * "Ask the agent": a conversation in which Claude can call every registered tool.
 * Tools marked approval (publishing to a marketplace) pause and come back to the
 * seller as an approval card; the agent continues once they answer.
 */
const sessions = new Map();

const SYSTEM = () => `You are the store manager's onboarding agent, helping a small fashion seller (t-shirts first) get their products listed well on Etsy (the only live marketplace; eBay and Amazon are coming soon, so never offer drafts, scores or orders for them).
Use the tools to look things up and do the work; don't ask the seller to do what a tool can do. Prefer one-click fixes (apply_fix, apply_all_fixes, apply_gap) over free-form edits. Never invent product facts. Keep replies short: what you did, and what needs the seller (with the product name).
Connecting a store and signing in happen in the UI only; if needed, tell the seller to use the Onboard screen.

<standard>
${standards()}
</standard>`;

function toolDefs() {
  return allTools().map((t) => ({ name: t.name, description: t.description, input_schema: jsonSchemaFor(t) }));
}

export async function chat(sessionId, message, approval) {
  if (!claudeAvailable()) {
    return { reply: 'The agent needs a model. Add OPENAI_API_KEY (or ANTHROPIC_API_KEY) to .env and restart. The buttons in the app still work without it.', steps: [] };
  }
  const s = sessions.get(sessionId) || { messages: [], pending: null };
  sessions.set(sessionId, s);
  const steps = [];

  if (approval && s.pending) {
    // The seller answered an approval card: run or refuse the held calls, then continue.
    const results = [];
    for (const c of s.pending.calls) {
      if (approval.approve) results.push(await execute(c, steps));
      else results.push({ type: 'tool_result', tool_use_id: c.id, content: 'The seller declined this action.', is_error: true });
    }
    results.push(...s.pending.done);
    s.pending = null;
    s.messages.push({ role: 'user', content: results });
  } else {
    s.messages.push({ role: 'user', content: message });
  }

  for (let turn = 0; turn < 12; turn++) {
    const res = await claude().beta.messages.create({
      ...base, max_tokens: 16000,
      system: [{ type: 'text', text: SYSTEM(), cache_control: { type: 'ephemeral' } }],
      output_config: { effort: 'medium' },
      tools: toolDefs(), messages: s.messages,
    });
    if (res.stop_reason === 'refusal') return { reply: 'I can\'t help with that one.', steps };
    s.messages.push({ role: 'assistant', content: res.content });
    const calls = res.content.filter((b) => b.type === 'tool_use');
    if (!calls.length) return { reply: res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim(), steps };

    const needApproval = calls.filter((c) => getTool(c.name)?.approval);
    const done = [];
    for (const c of calls.filter((x) => !getTool(x.name)?.approval)) done.push(await execute(c, steps));
    if (needApproval.length) {
      s.pending = { calls: needApproval, done };
      return { reply: res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim(), steps, approval: needApproval.map((c) => ({ id: c.id, tool: c.name, input: c.input })) };
    }
    s.messages.push({ role: 'user', content: done });
  }
  return { reply: 'I stopped after many steps; tell me how to continue.', steps };
}

async function execute(c, steps) {
  const t = getTool(c.name);
  try {
    const out = await t.handler(c.input || {});
    steps.push({ tool: c.name, input: c.input, ok: true });
    await logActivity('agent', `Agent ran ${c.name}`);
    const text = JSON.stringify(out);
    return { type: 'tool_result', tool_use_id: c.id, content: text.length > 20000 ? `${text.slice(0, 20000)}…(truncated)` : text };
  } catch (e) {
    steps.push({ tool: c.name, input: c.input, ok: false, error: e.message });
    return { type: 'tool_result', tool_use_id: c.id, content: e.message, is_error: true };
  }
}
