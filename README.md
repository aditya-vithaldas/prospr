# Store Manager

A lightweight, agent-first store manager for small fashion sellers (t-shirts first,
jeans next). Bring your products in from **Etsy**, a **web page** or a **local folder**;
an onboarding agent checks every product against a written standard, tells you
exactly what to fix with **one-click fixes**, writes a tailored listing for **Etsy,
eBay and Amazon**, finds **gaps** in your catalog (best sellers, null searches), pulls
your **orders** and tells you how to fulfil each one. Every task is also an **MCP tool**.

```
Connect (Etsy live / demo shop · web page · folder)
  → Import          normalise to one product shape        src/ingest.js, src/etsy.js
  → Check           rule checks from PRINCIPLES.md        src/checks.js
  → Review          Claude agent: photos + copy, drafts   src/agent.js
  → Fix             one-click fixes, undo                 src/service.js
  → Approve/Publish per platform, seller clicks           src/service.js
  → Platforms       best sellers, null searches, gaps     src/service.js, data/market-sample.json
  → Orders          pull orders, fulfilment plan          src/service.js
  → MCP             same tools over stdio and HTTP        src/tools.js, src/mcp.js, mcp.js
```

## Partner experience

Open [Prospr’s quarterly plan](http://localhost:3220/partner.html) on the running
server. Send the prepared 25% growth goal, review overlapping opportunities and
approve a batch of Etsy edits or choose monitoring only. Return at mid-quarter
to explore the feed in any order. The catalogue, forecasts and actions are
illustrative. Replay clears all decisions. This page makes no marketplace calls.

## Seller story

Open [Prospr’s guided conversation](http://localhost:3220/story.html) on the
running server. Send the prepared weekly goal, inspect two missed searches,
edit the titles and approve the sample Etsy changes. Follow the size guide and
youth tee decision through the next two check-ins. Use Back to revisit a choice
or Replay to reset. All replies, prices, orders and search data are illustrative.
The preview checks words locally. No credentials, writes or real shop calls
are involved.

## Seller goal walkthrough

With the server running, open [Selerate Studio](http://localhost:3220/goals.html)
(or use your configured port). Set a weekly target and margin floor, inspect the
sample audit, approve or defer changes, and follow two daily check-ins. Use
**Back and undo** to revisit a decision. Reloading resets the walkthrough.

This is an isolated simulation with illustrative listings and fixed daily results.
It uses sample photos, never calls marketplace or MCP tools, and does not change
your connected shop or local catalog.

## Run

Needs Node 22+.

```bash
npm install
cp .env.example .env   # optional: Claude key, Etsy app, MongoDB
npm start              # http://localhost:3220
```

Open **Onboard**, press **Use the demo shop** (the 30-item sample catalog in
`sample-catalog/` with planted mistakes), **Import from Etsy**, then **Review all**.

## The standard

- [`principles/PRINCIPLES.md`](principles/PRINCIPLES.md): T1–T17 for t-shirt listings, plus
  category (CAT) and jeans. **rule** checks run in code, **judgment** checks are Claude's.
- [`principles/platforms/`](principles/platforms): Etsy, eBay and Amazon: limits,
  categories, required attributes, fees and what sells. The agent reads these on every run.
- [`DESIGN.md`](DESIGN.md): the UI standard (simple, agent-first).

## MCP

Every onboarding task is a tool (connecting a store and signing in stay in the UI):

```bash
# HTTP, while the app runs
claude mcp add --transport http store-manager http://localhost:3220/mcp
# stdio
node mcp.js
```

Tools: `onboarding_status`, `import_catalog`, `list_products`, `get_product`,
`review_product`, `review_all`, `apply_fix`, `apply_all_fixes`, `dismiss_finding`,
`update_product`, `undo_last_change`, `update_draft`, `approve_draft`,
`publish_listing` (asks first), `platform_analysis`, `refresh_gaps`, `apply_gap`,
`sync_orders`, `list_orders`, `fulfilment_plan`, `mark_order_step`, `mark_shipped`,
`get_principles`. The UI calls the same tools through `POST /api/tools/<name>`.

## Plugins

`plugins/<id>/index.js` exports `register({ app, db, tools, ui, events })`:
mount routes under `/api/plugins/<id>`, add tools with `tools.register(...)` (they appear
in MCP and in the agent), add a side panel with `ui.panel({ id, title, url })` and buttons
on product or gap cards with `ui.action({ id, label, where, panel })`. See `src/plugins.js`.

## Integrations

| Integration | Env | Without it |
|---|---|---|
| Claude (agent) | `ANTHROPIC_API_KEY`, or `ant auth login` | Rule checks + template drafts |
| Etsy | `ETSY_KEYSTRING`, `ETSY_SHARED_SECRET` | Demo shop |
| MongoDB | `MONGODB_URI` | `data/db.json` |

Claude calls use `claude-opus-5-5` with server-side refusal fallbacks on.
Best-seller and null-search data in `data/market-sample.json` is **sample data**:
marketplaces don't publish it through their APIs. Fees in `src/platforms.js` are estimates.
