# Design standard · Store Manager

**Simple and agent-first.** The agent does the work; the seller reviews, approves and
steers. Every screen answers three questions: *what's the state, what did the agent
find, what's the one click that fixes it.*

## Principles

1. **The agent proposes, the seller disposes.** Every change the agent wants is a
   *fix card* with a one-click **Apply**. Nothing is written to a marketplace without an
   explicit click (Publish / Push to Etsy). Local catalog edits are undoable.
2. **One next action.** Each product, platform and order shows a single primary
   button for the most valuable next step. Everything else is secondary text links.
3. **Show the why.** Every finding names its principle (T4, ELIG…) and links to the
   rule in `PRINCIPLES.md` or the platform file. No unexplained scores.
4. **Same verbs everywhere.** The UI, the REST API and the MCP server expose the same
   operations with the same names (`import_catalog`, `review_product`, `apply_fix`…).
   If you can click it, an agent can call it. Only sign-in and store connection are UI-only.
5. **Honest data.** Sample or estimated data (best sellers, null searches, fees) is
   always labelled *Sample data* or *Estimate*.
6. **Calm by default.** White space, one accent colour, status colour only where it
   carries meaning. No gradients, no emoji, no confetti.

## Layout

```
┌───────────┬───────────────────────────────────────┬──────────────────────┐
│ Nav       │ Work area                             │ Agent rail           │
│ Onboard   │ (Catalog grid / Platform analysis /   │ What the agent is    │
│ Catalog   │  Orders / Principles)                 │ doing now, its fix   │
│ Platforms │                                       │ cards, and a prompt  │
│ Orders    │                                       │ box ("Ask the agent")│
│ Principles│                                       │                      │
│ MCP       │                                       │                      │
└───────────┴───────────────────────────────────────┴──────────────────────┘
```
On narrow screens the agent rail drops below the work area; the nav becomes a top row.

## Screens

| Screen | Purpose | Primary action |
|---|---|---|
| **Onboard** | 3 steps: *Connect* (Etsy live / demo shop, web page, local folder) → *Import* → *Review*. Progress shown as a stepper. | Connect / Import / Review all |
| **Catalog** | Grid of products with readiness score, status chip and per-platform dots (Etsy, eBay, Amazon). Product detail shows findings grouped by severity, each with a fix button, and per-platform drafts. | Apply fix · Approve draft |
| **Platforms** | Per platform: rules summary, best sellers, null searches (*Sample data*), and the agent's gap recommendations, each with a one-click action. | Apply / Add idea to catalog |
| **Orders** | Open orders from every channel, sorted by ship-by date, each with a fulfilment plan (carrier, packing, platform steps). | Mark step done |
| **Principles** | The rendered `PRINCIPLES.md` and platform files: the standard the agent validates against. | Edit in repo |
| **MCP** | How to connect an MCP client and the list of tools. | Copy config |

## Components

- **Score ring**: 0–100, number in the centre. ≥80 *On track* (green), 50–79 *Needs work*
  (amber), blocked = any blocker on every platform (red).
- **Status chip**: text + colour, never colour alone.
- **Platform dots**: E / eB / A letters; filled = ready, outlined = needs work, struck = not eligible.
- **Finding row**: severity tag · principle ID · message · fix button (`Apply`, or
  `Enter value` when the agent needs info from the seller, or `Ask agent`).
- **Fix card** (agent rail): what changes, before → after, `Apply` / `Dismiss`.
- **Draft card**: per platform title (with character count vs limit), tags, category,
  price and net after fees. `Approve` marks it ready to publish.

## Tokens

| Token | Value |
|---|---|
| Ground | `#FFFFFF`, panels `#F6F7F9`, borders `#E3E6EB` |
| Ink | `#14161A`; secondary `#5B6270` |
| Accent | `#2952E3` (buttons, links, focus) |
| On track | `#1D7A49` on `#E7F5EE` |
| Needs work | `#9A5B00` on `#FDF3E2` |
| Blocked | `#B42318` on `#FDECEA` |
| Type | Inter (UI), Space Grotesk (headings, scores) |
| Radius | 10 px cards, 999 px chips; spacing on a 4 px grid |

Sizes: body 14 px, labels 12 px, headings 20/28 px. Touch targets ≥ 40 px.
Contrast ≥ 4.5:1 for all text, including secondary labels.

## Agent behaviour in the UI

- Long runs stream progress lines into the agent rail ("Reviewing Retro Sunset Tee…
  found 4 issues").
- The agent never silently changes data; each change arrives as a fix card or is the
  direct result of a click.
- When the agent needs facts only the seller has (print method, real colours), it asks
  with an inline input on the finding, not a chat question.
