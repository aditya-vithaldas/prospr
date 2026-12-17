/**
 * Machine-readable side of principles/platforms/*.md: limits, categories and fee
 * estimates the rule checks and price suggestions use. Fees are estimates; edit freely.
 */
export const PLATFORMS = {
  etsy: {
    name: 'Etsy',
    titleMax: 140, titleSweetSpot: 70, tagsMax: 13, tagLen: 20, photosMax: 20, photosMin: 5,
    requires: ['sizes', 'colors', 'material'],
    category: (p) => ({
      womens: "Clothing > Women's Clothing > Tops & Tees > T-shirts",
      mens: "Clothing > Men's Clothing > Shirts > T-shirts",
      kids: "Clothing > Girls' Clothing / Boys' Clothing > Tops & Tees > T-shirts",
    }[p.department] || 'Clothing > Gender-Neutral Adult Clothing > Tops & Tees > T-shirts'),
    fees: (price) => 0.2 + price * 0.065 + price * 0.03 + 0.25,
    eligibility: (p) => (p.madeBy === 'reseller' ? 'Etsy only allows items you made or designed, vintage or craft supplies.' : null),
    shipping: { handlingDefault: 3, steps: ['Buy a label in Shop Manager > Orders with Etsy Shipping Labels (discounted USPS rates)', 'Mark as shipped with tracking before the ship-by date to protect your star-seller rating', 'Add a thank-you note: repeat-buyer coupons lift Etsy reorders'] },
  },
  ebay: {
    name: 'eBay',
    titleMax: 80, titleSweetSpot: 75, tagsMax: 0, photosMax: 24, photosMin: 4,
    requires: ['brand', 'sizes', 'department', 'colors'],
    category: (p) => ({
      womens: "Clothing, Shoes & Accessories > Women > Women's Clothing > Tops > T-Shirts",
      kids: 'Clothing, Shoes & Accessories > Kids > Unisex Kids\' Clothing > Tops & T-Shirts',
    }[p.department] || "Clothing, Shoes & Accessories > Men > Men's Clothing > Shirts > T-Shirts"),
    fees: (price) => price * 0.136 + 0.4,
    eligibility: (p) => (p.licensed === false ? 'Unlicensed brand or character artwork is removed under eBay VeRO.' : null),
    shipping: { handlingDefault: 1, steps: ['Print a label from Seller Hub (eBay Standard Envelope does not cover tees; use USPS Ground Advantage)', 'Upload tracking within your stated handling time (1 business day earns Top Rated Plus)', 'Ship in a poly mailer; include measurements card to cut "not as described" returns'] },
  },
  amazon: {
    name: 'Amazon',
    titleMax: 200, titleSweetSpot: 80, tagsMax: 0, bullets: 5, photosMax: 9, photosMin: 6,
    requires: ['brand', 'sizes', 'colors', 'material', 'fit', 'department', 'care'],
    category: (p) => (p.graphic !== false
      ? `Clothing, Shoes & Jewelry > Novelty & More > Clothing > Novelty > ${p.department === 'womens' ? 'Women' : 'Men'} > Tops & Tees > T-Shirts`
      : `Clothing, Shoes & Jewelry > ${p.department === 'womens' ? 'Women' : 'Men'} > Clothing > Shirts > T-Shirts`),
    fees: (price) => Math.max(0.3, price * (price <= 15 ? 0.05 : price <= 20 ? 0.1 : 0.17)) + 4.0,
    eligibility: (p) => (!p.brand ? 'Amazon needs a brand name and a GTIN per variant (or a GTIN exemption).' : null),
    shipping: { handlingDefault: 2, steps: ['Merchant-fulfilled: confirm shipment in Seller Central with carrier + tracking before the ship-by date (late shipment rate must stay under 4%)', 'Use Buy Shipping for A-to-z claim protection', 'For volume, send inventory to FBA and let Amazon fulfil'] },
  },
};

/** Live marketplaces. eBay and Amazon rules stay above for later but are "coming soon": no checks, drafts, scores or orders. */
export const COMING_SOON = ['ebay', 'amazon'];
export const ALL_PLATFORM_IDS = Object.keys(PLATFORMS);
export const PLATFORM_IDS = ALL_PLATFORM_IDS.filter((id) => !COMING_SOON.includes(id));

export function netAfterFees(platform, price) {
  if (!price) return null;
  return +(price - PLATFORMS[platform].fees(price)).toFixed(2);
}

/** Suggest a price that keeps a target margin over cost after fees, rounded to .99/.00 style. */
export function suggestPrice(platform, cost, base) {
  const target = Math.max(base || 0, (cost || 8) * 2.2);
  let p = target;
  for (let i = 0; i < 40 && netAfterFees(platform, p) < (cost || 8) * 1.6; i++) p += 1;
  return Math.ceil(p) - 0.01;
}
