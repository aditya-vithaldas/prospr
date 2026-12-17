// Generates print-ready artwork as SVG (typographic designs) and flat mockups for the preview.
// Real Printify mockups replace the flat mockups once a product is created in live mode.
import { COLORS, PALETTES } from './catalog.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const STYLES = ['retro-sunset', 'badge', 'minimal', 'stacked'];

function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export const isDark = (hex) => luminance(hex) < 0.35;

function fitSize(text, max, width) {
  const len = Math.max(1, String(text).length);
  return Math.min(max, Math.floor(width / (len * 0.62)));
}

// Artwork on a 1000x1000 transparent canvas. `ink` is the main text colour, chosen for the garment.
export function designSvg({ text = 'Your text', subtext = '', style = 'retro-sunset', palette = 'sunset' }, ink = '#1d1d1f') {
  const p = PALETTES[palette] || PALETTES.sunset;
  const t = esc(text.toUpperCase());
  const s = esc(subtext.toUpperCase());
  const big = fitSize(text, 150, 880);
  let body = '';
  if (style === 'retro-sunset') {
    const stripes = [0, 1, 2, 3, 4].map((i) => `<rect x="200" y="${430 + i * 34}" width="600" height="${18 - i * 2}" fill="${p[0]}" opacity="${1 - i * 0.12}"/>`).join('');
    body = `<defs><clipPath id="sun"><circle cx="500" cy="420" r="300"/></clipPath><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p[1]}"/><stop offset="1" stop-color="${p[2]}"/></linearGradient></defs>
      <g clip-path="url(#sun)"><rect x="200" y="120" width="600" height="300" fill="url(#g)"/>${stripes}</g>
      <text x="500" y="${720}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-weight="700" font-size="${big}" fill="${ink}">${t}</text>
      ${s ? `<text x="500" y="${800}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" letter-spacing="14" font-size="40" fill="${p[3]}">${s}</text>` : ''}`;
  } else if (style === 'badge') {
    body = `<circle cx="500" cy="480" r="360" fill="none" stroke="${ink}" stroke-width="16"/>
      <circle cx="500" cy="480" r="320" fill="none" stroke="${p[0]}" stroke-width="6"/>
      <path d="M260 560 L740 560" stroke="${p[1]}" stroke-width="10"/>
      <text x="500" y="${500}" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="${fitSize(text, 130, 560)}" fill="${ink}">${t}</text>
      ${s ? `<text x="500" y="640" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" letter-spacing="10" font-size="38" fill="${p[0]}">${s}</text>` : ''}
      <text x="500" y="230" text-anchor="middle" font-size="60" fill="${p[1]}">★ ★ ★</text>`;
  } else if (style === 'stacked') {
    const words = String(text).toUpperCase().split(/\s+/).slice(0, 4);
    body = words.map((w, i) => `<text x="500" y="${260 + i * 170}" text-anchor="middle" font-family="Impact, 'Arial Black', sans-serif" font-size="${fitSize(w, 190, 860)}" fill="${i % 2 ? p[i % p.length] : ink}">${esc(w)}</text>`).join('')
      + (s ? `<text x="500" y="${260 + words.length * 170}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" letter-spacing="12" font-size="36" fill="${ink}">${s}</text>` : '');
  } else {
    body = `<text x="500" y="500" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-weight="300" letter-spacing="8" font-size="${fitSize(text, 90, 860)}" fill="${ink}">${esc(text.toLowerCase())}</text>
      <rect x="420" y="540" width="160" height="6" fill="${p[0]}"/>
      ${s ? `<text x="500" y="610" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" letter-spacing="6" font-size="30" fill="${ink}" opacity=".7">${esc(subtext.toLowerCase())}</text>` : ''}`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">${body}</svg>`;
}

const SHAPES = {
  tee: 'M300 80 L390 60 Q450 110 500 110 Q550 110 610 60 L700 80 L860 200 L790 320 L720 280 L720 900 L280 900 L280 280 L210 320 L140 200 Z',
  hoodie: 'M300 110 L400 70 Q420 40 500 40 Q580 40 600 70 L700 110 L850 260 L800 900 L720 900 L720 330 L720 900 L280 900 L280 330 L280 900 L200 900 L150 260 Z',
  tote: 'M230 300 L770 300 L790 920 L210 920 Z M360 300 Q360 120 500 120 Q640 120 640 300 L610 300 Q610 160 500 160 Q390 160 390 300 Z',
};
const AREAS = { tee: [300, 190, 400, 440], hoodie: [320, 240, 360, 360], tote: [290, 400, 420, 420] };

const nest = (svg, x, y, w, h) => svg.replace('width="1000" height="1000"', `x="${x}" y="${y}" width="${w}" height="${h}"`);

export function mockupSvg(product, colorName) {
  const fill = COLORS[colorName] || '#ddd';
  const ink = isDark(fill) ? '#f7f7f5' : '#1d1d1f';
  const shape = SHAPES[product.shape] || SHAPES.tee;
  const [x, y, w, h] = AREAS[product.shape] || AREAS.tee;
  const art = nest(designSvg(product.design, ink), x, y, w, h);
  const hood = product.shape === 'hoodie' ? `<path d="M410 75 Q500 200 590 75" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="6"/><rect x="380" y="640" width="240" height="120" rx="20" fill="rgba(0,0,0,.08)"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#eef0f2"/>
    <path d="${shape}" fill="${fill}" fill-rule="evenodd" stroke="rgba(0,0,0,.18)" stroke-width="4"/>${hood}${art}</svg>`;
}

export function digitalPreviewSvg(product) {
  const p = PALETTES[product.design.palette] || PALETTES.sunset;
  const art = nest(designSvg(product.design, '#1d1d1f'), 250, 190, 500, 560);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#e9e4dc"/>
    <rect x="200" y="120" width="600" height="760" fill="#3b2f2a"/><rect x="225" y="145" width="550" height="710" fill="#fffdf8"/>
    <rect x="225" y="145" width="550" height="710" fill="${p[1]}" opacity=".06"/>${art}
    <text x="500" y="950" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="28" fill="#6b5f57">INSTANT DOWNLOAD · ${esc((product.digital?.files || []).join(' · '))}</text></svg>`;
}

export const svgDataUrl = (svg) => 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
