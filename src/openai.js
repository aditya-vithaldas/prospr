/**
 * OpenAI provider behind the same call shape the app uses for Claude
 * (`client.beta.messages.create({...})` in, Anthropic-style { content, stop_reason } out),
 * so the agent, chat and structured-output code paths run unchanged on either provider.
 * Uses the Chat Completions API over fetch. Model: OPENAI_MODEL, else the newest
 * nano (then mini) GPT model the key can use, the cheapest and fastest tier (looked up once from /v1/models).
 */
const API = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
let resolvedModel = process.env.OPENAI_MODEL || null;

async function call(pathname, body) {
  const r = await fetch(`${API}${pathname}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${j.error?.message || r.statusText}`);
  return j;
}

export async function openaiModel() {
  if (resolvedModel) return resolvedModel;
  const { data = [] } = await call('/models');
  // Default to the cheapest, fastest tier: newest "nano", else newest "mini", else newest full model.
  const ok = (m) => /^gpt-\d/.test(m.id) && !/(audio|realtime|search|transcribe|tts|image|codex|instruct|\d{4}-\d{2}-\d{2})/.test(m.id);
  const newest = (re) => data.filter((m) => ok(m) && re.test(m.id)).sort((a, b) => (b.created || 0) - (a.created || 0))[0]?.id;
  resolvedModel = newest(/nano/) || newest(/mini/) || newest(/./) || 'gpt-5-nano';
  console.log(`OpenAI model: ${resolvedModel}`);
  return resolvedModel;
}

const sysText = (system) => (Array.isArray(system) ? system.map((b) => b.text || '').join('\n\n') : system || '');

function toOpenAiMessages(system, messages) {
  const out = [];
  const sys = sysText(system);
  if (sys) out.push({ role: 'system', content: sys });
  for (const m of messages) {
    if (typeof m.content === 'string') { out.push({ role: m.role, content: m.content }); continue; }
    if (m.role === 'assistant') {
      const text = m.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      const calls = m.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } }));
      out.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
      continue;
    }
    // user turn: tool results become `tool` messages; text and images become one user message
    const parts = [];
    for (const b of m.content) {
      if (b.type === 'tool_result') {
        const c = typeof b.content === 'string' ? b.content : JSON.stringify(b.content);
        out.push({ role: 'tool', tool_call_id: b.tool_use_id, content: b.is_error ? `ERROR: ${c}` : c });
      } else if (b.type === 'text') parts.push({ type: 'text', text: b.text });
      else if (b.type === 'image') {
        const url = b.source.type === 'url' ? b.source.url : `data:${b.source.media_type};base64,${b.source.data}`;
        parts.push({ type: 'image_url', image_url: { url } });
      }
    }
    if (parts.length) out.push({ role: 'user', content: parts });
  }
  return out;
}

export async function openaiCreate(params) {
  const body = {
    model: await openaiModel(),
    messages: toOpenAiMessages(params.system, params.messages),
    max_completion_tokens: params.max_tokens || 16000,
  };
  if (params.tools?.length) body.tools = params.tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.input_schema } }));
  const fmt = params.output_config?.format;
  if (fmt?.type === 'json_schema') body.response_format = { type: 'json_schema', json_schema: { name: 'output', schema: fmt.schema, strict: false } };

  const j = await call('/chat/completions', body);
  const choice = j.choices?.[0] || {};
  const msg = choice.message || {};
  if (msg.refusal) return { content: [{ type: 'text', text: msg.refusal }], stop_reason: 'refusal' };
  const content = [];
  if (msg.content) content.push({ type: 'text', text: msg.content });
  for (const c of msg.tool_calls || []) {
    let input = {};
    try { input = JSON.parse(c.function.arguments || '{}'); } catch { input = {}; }
    content.push({ type: 'tool_use', id: c.id, name: c.function.name, input });
  }
  const stop = { tool_calls: 'tool_use', length: 'max_tokens', content_filter: 'refusal' }[choice.finish_reason] || 'end_turn';
  return { content, stop_reason: content.some((b) => b.type === 'tool_use') ? 'tool_use' : stop };
}
