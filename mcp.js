#!/usr/bin/env node
// stdio MCP server: `node --env-file-if-exists=.env mcp.js`
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { initDb } from './src/db.js';
import { loadPlugins } from './src/plugins.js';
import { buildMcpServer } from './src/mcp.js';

console.log = (...a) => console.error(...a); // stdout belongs to the protocol
await initDb();
await loadPlugins({ app: null });
await buildMcpServer().connect(new StdioServerTransport());
