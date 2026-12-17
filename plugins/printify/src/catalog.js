// Product types the plugin offers. In mock mode these are the catalog; in live mode
// the blueprint/provider ids are looked up against the real Printify catalog and the
// variant ids come from GET /v1/catalog/blueprints/{id}/print_providers/{pid}/variants.json.
// Ids below match Printify's public catalog at the time of writing but are verified live before use.

export const COLORS = {
  Black: '#1d1d1f', White: '#f7f7f5', Navy: '#1f2a44', 'Heather Grey': '#b9bcc0',
  'Forest Green': '#2f4f3a', Maroon: '#5c1f2b', Sand: '#d8c8a8', 'Athletic Heather': '#cfd1d3',
};

export const PRODUCT_TYPES = {
  tee: {
    id: 'tee', label: 'Unisex jersey t-shirt', shape: 'tee',
    blueprint: { id: 12, title: 'Unisex Jersey Short Sleeve Tee', brand: 'Bella+Canvas 3001' },
    provider: { id: 29, title: 'Monster Digital', location: 'United States' },
    sizes: ['S', 'M', 'L', 'XL', '2XL'], colors: ['Black', 'White', 'Navy', 'Heather Grey', 'Forest Green', 'Maroon'],
    baseCost: 9.36, sizeUpcharge: { '2XL': 2.0 }, defaultPrice: 26,
    printArea: { position: 'front', widthIn: 12, heightIn: 16 }, material: '100% Airlume combed ring-spun cotton',
    department: 'Unisex adult', fit: 'Retail fit', printMethod: 'DTG', care: 'Machine wash cold, inside out; tumble dry low',
    etsyTaxonomy: 'Clothing > Unisex Adult Clothing > Tops & Tees > T-shirts',
  },
  hoodie: {
    id: 'hoodie', label: 'Heavy blend hoodie', shape: 'hoodie',
    blueprint: { id: 77, title: 'Unisex Heavy Blend Hooded Sweatshirt', brand: 'Gildan 18500' },
    provider: { id: 29, title: 'Monster Digital', location: 'United States' },
    sizes: ['S', 'M', 'L', 'XL', '2XL'], colors: ['Black', 'Navy', 'Heather Grey', 'Sand', 'Maroon'],
    baseCost: 21.5, sizeUpcharge: { '2XL': 3.0 }, defaultPrice: 48,
    printArea: { position: 'front', widthIn: 13, heightIn: 13 }, material: '50% cotton, 50% polyester',
    department: 'Unisex adult', fit: 'Classic fit', printMethod: 'DTG', care: 'Machine wash cold; tumble dry low',
    etsyTaxonomy: 'Clothing > Unisex Adult Clothing > Hoodies & Sweatshirts > Hoodies',
  },
  tote: {
    id: 'tote', label: 'Cotton tote bag', shape: 'tote',
    blueprint: { id: 553, title: 'Cotton Canvas Tote Bag', brand: 'Generic' },
    provider: { id: 99, title: 'Printify Choice', location: 'United States' },
    sizes: ['One size'], colors: ['Sand', 'Black'],
    baseCost: 11.2, sizeUpcharge: {}, defaultPrice: 24,
    printArea: { position: 'front', widthIn: 12, heightIn: 12 }, material: '100% cotton canvas',
    department: 'Accessories', fit: 'n/a', printMethod: 'DTG', care: 'Spot clean',
    etsyTaxonomy: 'Bags & Purses > Totes',
  },
};

export const DIGITAL_TYPES = {
  wallart: { id: 'wallart', label: 'Printable wall art (digital download)', files: ['8x10 PDF', '11x14 PDF', 'A4 PDF', '16x20 PNG'], defaultPrice: 6, etsyTaxonomy: 'Art & Collectibles > Prints > Digital Prints' },
  svg: { id: 'svg', label: 'SVG cut file / design pack (digital download)', files: ['SVG', 'PNG 4500px', 'DXF'], defaultPrice: 4, etsyTaxonomy: 'Craft Supplies & Tools > Patterns & How To > Craft Patterns' },
};

export const PALETTES = {
  sunset: ['#ff6b35', '#f7c548', '#d7263d', '#1b998b'],
  mono: ['#ffffff', '#cccccc', '#888888', '#222222'],
  ocean: ['#0b3954', '#087e8b', '#bfd7ea', '#ff5a5f'],
  forest: ['#2d6a4f', '#95d5b2', '#d8f3dc', '#b7472a'],
  neon: ['#f72585', '#7209b7', '#4cc9f0', '#f8f32b'],
  earth: ['#bc6c25', '#dda15e', '#fefae0', '#606c38'],
};

export function variantCost(type, size) {
  return +(type.baseCost + (type.sizeUpcharge[size] || 0)).toFixed(2);
}
