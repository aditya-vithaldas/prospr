# T-shirt listing principles

The onboarding agent checks every product against these principles, on every platform.
Each principle has an ID, a check type and a fix. **rule** checks are run by code
(`src/checks.js`) so they are exact; **judgment** checks are made by Claude, which
reads the product's text and photos.

Edit this file to change what "good" means for your store. The agent reloads it on
every run. Keep the IDs stable: findings, fixes and history refer to them.

Severity: **blocker** (can't list), **major** (hurts sales a lot), **minor** (polish).

---

## Identity

### T1 · Clear product name (rule + judgment, major)
The title says what it is in the first few words: product type, the main design or
theme, and the cut. "Retro Sunset Graphic Tee, Unisex Heavyweight Cotton T-Shirt",
not "Summer Vibes 🌅🌅".
- Fix: lead with *design + "T-Shirt"/"Tee" + cut*, drop emoji and ALL CAPS.

### T2 · One product per listing (judgment, major)
A listing is one design. Colours and sizes are variations of it, not separate
listings, and different designs are separate listings.
- Fix: merge colour/size listings into variations; split multi-design listings.

### T3 · Original or licensed artwork (judgment, blocker)
No brand logos, characters, sports teams, band names or celebrity likenesses
unless the seller owns or licenses them. Marketplaces remove these and can
suspend the shop.
- Fix: replace the artwork or add proof of licence to the product notes.

## Must-have attributes

### T4 · Size range and size chart (rule, blocker)
Sizes offered are listed (e.g. XS–3XL) and a size chart exists with chest width
and body length per size, in inches and/or cm.
- Fix: add `sizes` and a `sizeChart`; if you use a blank (Bella+Canvas 3001,
  Gildan 5000, Comfort Colors 1717…) copy the blank's published chart.

### T5 · Colours named plainly (rule, major)
Every colour variant has a plain, searchable name ("Heather Navy", not "Midnight
Dream"). The first photo matches the default colour.
- Fix: add `colors` with standard names; keep a creative name in the description if you like.

### T6 · Fabric and weight (rule, major)
Material composition (e.g. "100% combed ring-spun cotton" or "52% cotton / 48%
polyester") and fabric weight (e.g. 4.2 oz / 142 gsm) are stated.
- Fix: add `material` and `weight`; take them from the blank's spec sheet.

### T7 · Fit and cut (rule, major)
Department/fit is stated: unisex, women's, men's, kids, and the cut (classic,
relaxed, oversized, fitted, cropped). Fit is the #1 reason for t-shirt returns.
- Fix: add `fit` and `department`, plus "model wears size M, is 5'10"" if you have it.

### T8 · Care instructions (rule, minor)
Wash and dry instructions, especially for printed shirts ("wash cold inside out,
tumble dry low, do not iron the print").
- Fix: add `care`.

### T9 · Print method (rule, minor)
How the design is applied: screen print, DTG, DTF, embroidery, vinyl. Buyers use
it to judge durability; some platforms ask for it.
- Fix: add `printMethod`.

## Photos

### T10 · Enough photos (rule, blocker with no photos, minor below 5)
At least 5 photos: front flat-lay or ghost mannequin, worn on a model, a close-up
of the print, the back (even if blank), and the size chart or colour swatches.
- Fix: add the missing shots; mockups are fine for print-on-demand but say so.

### T11 · Clean main photo (judgment, major)
First photo shows the whole shirt, well lit, in focus, not cropped, with no text
overlays or watermarks. For Amazon it must be on pure white.
- Fix: reshoot or re-export the hero image; keep lifestyle shots for photos 2+.

### T12 · Photos match the listing (judgment, blocker)
Photos show the same design and colours that are being sold.
- Fix: replace mismatched photos.

## Words that sell

### T13 · Description answers buyer questions (judgment, major)
The first two lines say what it is and who it's for. Then: fit, fabric, feel,
print, care, sizing advice, shipping/production time. No keyword stuffing.
- Fix: rewrite using the structure above.

### T14 · Search terms cover how buyers search (judgment, major)
Tags/keywords cover: the design theme, the occasion or gift angle (birthday,
teacher gift…), the audience, the style (vintage, minimalist), and the product type
synonyms (tee, t-shirt, shirt, top). No repeats, no competitor brand names.
- Fix: fill gaps per platform limits (see the platform files).

### T15 · Honest claims (judgment, blocker)
No "organic", "eco", "sustainable", "made in USA" or "handmade" claims the seller
can't back up. Handmade is an Etsy eligibility rule, not a marketing word.
- Fix: remove or support the claim in the product notes.

## Commercial

### T16 · Price set and sane (rule, major)
A price exists for each platform and, after that platform's estimated fees,
it is above the product's cost.
- Fix: set `price` and `cost`; the agent suggests a per-platform price.

### T17 · Inventory or production time (rule, minor)
Stock quantity for each variant, or a production time if made to order.
- Fix: add `stock` or `processingDays`.

---

## Category

### CAT · Right product type (rule + judgment, blocker)
The product type (t-shirt, jeans…) matches what the title, description and photos
show. A wrong type puts the listing in the wrong marketplace category, where buyers
never see it.
- Fix: move it to the right type; the agent then picks each platform's category.

## Jeans (second category, same structure)
Jeans follow T1–T17 with these differences: the title says "Jeans" plus the cut
(skinny, slim, straight, relaxed, wide-leg, bootcut) and the rise; the size chart gives
waist and inseam; the wash (light, mid, dark, black, raw) replaces print method;
stretch content (e.g. 98% cotton / 2% elastane) is stated.
