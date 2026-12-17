# Printify plugin (Lightweight Store Manager)

Create print-on-demand products (t-shirts, hoodies, totes) through Printify and digital downloads
(printable wall art, SVG cut files) through Etsy, from a prompt or from a gap found by platform analysis.

**Status: UI-first build with mock data.** Nothing is sent to Printify or Etsy until `PRINTIFY_MODE=live`.

## Try it now (standalone)

```bash
cd storemanager/plugins/printify
npm install
npm run dev        # http://localhost:4319
```

The dev harness stands in for the store manager: an "ask the agent" box, sample gaps, a product grid,
and the plugin's side panel on the right (380px iframe, same as the main app).

Flow: ask for a product -> panel shows mockups per colour, design, sizes, price, Etsy fees and profit,
title/tags/description and Etsy listing checks -> **Create in Printify** -> **Publish to Etsy** ->
edit anything -> **Update on Etsy**.

## Plugin contract (agreed with the core app)

`server.js` loads `storemanager/plugins/*/index.js` and calls `await register({ app, db, tools, ui, events })`.

- Routes: `/api/plugins/printify/*`; panel: `/plugins/printify/panel.html` (`?draftId=`, `?productId=`, `?gapId=`, `?prompt=`)
- Collections: `printify_drafts`; every product is mirrored into `products` with `source.type = 'printify'` so the checker reviews it
- Agent/MCP tools: `printify_create_product`, `printify_edit_draft`, `printify_list_products`,
  and with seller approval: `printify_create`, `printify_publish`, `printify_update`
- UI: panel "Create product", actions on gap cards and product cards
- Panel posts `{ source: 'printify', type, data }` to the parent on changes; the parent can post `{ target: 'printify', type: 'open' | 'prompt', ... }`

## Going live

1. In Printify, connect your Etsy shop (My stores -> Add new store -> Etsy).
2. Create a personal access token (My account -> Connections) with `shops.read catalog.read products.read products.write uploads.write`.
3. Copy `.env.example` to `.env`, set `PRINTIFY_MODE=live` and `PRINTIFY_API_TOKEN`.
4. Optional: `ANTHROPIC_API_KEY` so the agent writes the title, tags and description with Claude (otherwise rules).

Notes: Printify has no digital products, so digital downloads use Etsy's API directly (still mocked; it will reuse the
store manager's Etsy connection). Printify rate limits: 600 req/min, catalog 100/min, 200 publishes per 30 min.
