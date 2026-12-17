import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { allTools } from './tools.js';

/** MCP server exposing every onboarding tool. Used over stdio (mcp.js) and HTTP (/mcp). */
export function buildMcpServer() {
  const server = new McpServer({ name: 'prospr', version: '0.1.0' });
  for (const t of allTools()) {
    server.registerTool(t.name, {
      description: t.approval ? `${t.description} Changes a live marketplace: confirm with the seller before calling.` : t.description,
      inputSchema: t.input,
    }, async (args) => {
      try {
        const out = await t.handler(args);
        return { content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out, null, 1) }] };
      } catch (e) {
        return { isError: true, content: [{ type: 'text', text: e.message }] };
      }
    });
  }
  return server;
}
