# Etsy · platform analysis for t-shirts

Limits and rules below are what the checks enforce. They were current when written
(Dec 2026); marketplaces change them, so re-check Etsy's Seller Handbook before relying on them.

## Who buys here
Gift buyers and people looking for something personal: custom names, niche hobbies,
funny or heartfelt slogans, teacher/nurse/dog-mom identities, matching family sets,
comfort-wash vintage looks. Search is long-tail and phrase-based.

## Eligibility (blocker)
- Items must be **made or designed by the seller** (print-on-demand of the seller's own
  designs is allowed if the production partner is disclosed), **vintage (20+ years)** or a
  **craft supply**. Reselling mass-market branded tees is not allowed.
- Production partners must be declared on the listing.

## Listing limits (rule)
| Field | Limit |
|---|---|
| Title | max 140 characters; the first ~40 show in search, put the key phrase first |
| Tags | up to 13, each max 20 characters, multi-word phrases allowed |
| Photos | up to 20; 5+ recommended; first is the thumbnail (4:3 crop) |
| Video | 1, 5–15 seconds, optional but boosts conversion |
| Materials | up to 13 |
| Variations | 2 (Size, Color); price can vary by size |

## Category
`Clothing > Gender-Neutral Adult Clothing > Tops & Tees > T-shirts`
(or `Women's Clothing > Tops & Tees > T-shirts`, `Men's Clothing > Shirts > T-shirts`,
`Girls'/Boys' Clothing > Tops & Tees > T-shirts`). Choose by department/fit (T7).

## Attributes Etsy asks for
Primary colour, secondary colour, sizing scale, neckline, sleeve length, occasion,
holiday, graphic, material, "who made it", "what is it", "when was it made".

## What works
- Title: *phrase buyers type* + *design* + *product* + *gift angle*.
  "Teacher Appreciation Shirt, Retro Rainbow Teach Love Inspire Tee, Gift for Teacher"
- Tags: use all 13, no repeats of the category name, mix theme / recipient / occasion / style.
- Free shipping on US orders over $35 gets a search boost.
- Personalisation option (name, date) lifts conversion on gift tees.

## Fees (estimate, edit in `src/platforms.js`)
$0.20 listing fee per listing (and per sale for multi-quantity), 6.5% transaction fee on
item + shipping, payment processing ~3% + $0.25 (US). Offsite Ads 12–15% when they apply.
