/* Interactive Photorealistic CGI Stadium + Stadium Food Corner Engine
   100% pure photorealistic CGI renders (s1..s5, C1..C7, v_seat, v_vip):
   - Zero synthetic SVG dots or procedural stand overlays
   - Stand (s1) -> Block (s2) -> Realistic 3D CGI chairs (s3) for every block
   - Exact unclamped zoom-to-seat camera centering across every row & chair
   - WebGL GPU-filtered equirectangular 360° seat & VIP panorama renderer (2D fallback)
   - Integrated Stadium Food Corner with 5 concourse kiosks & booking persistence */

const $ = id => document.getElementById(id);
const cv = $('cv'), cx = cv.getContext('2d', { willReadFrequently: true }), vd = $('vd');
const st = $('st'), stageCam = $('stageCam'), cvBg = $('cvBg');
const Q = new URLSearchParams(location.search);
const VAR = (Q.get('t') || 'B2').toUpperCase();
st.classList.add(VAR);

/* ---------- Catalogue & Pricing ---------- */
const ZN = {
  6: 'North Stand', 2: 'South Stand', 0: 'East Stand', 4: 'West Stand',
  7: 'North-East Corner', 1: 'South-East Corner', 3: 'South-West Corner', 5: 'North-West Corner',
};
const ZP = { 6: 1250, 2: 1250, 0: 650, 4: 650, 7: 850, 1: 850, 3: 850, 5: 850 };
const ZL = { 6: 48, 2: 212, 0: 340, 4: 0, 7: 96, 1: 130, 3: 75, 5: 12 };
const ZGATE = { 6: 'N3', 2: 'S1', 0: 'E2', 4: 'W2', 7: 'NE', 1: 'SE', 3: 'SW', 5: 'NW' };
const ZANGLE = { 0: 90, 1: 135, 2: 180, 3: 225, 4: 270, 5: 315, 6: 0, 7: 45 };
const TIER = { 0: ['Lower tier', 1450], 1: ['Middle tier', 1250], 2: ['Upper tier', 850] };
const CHOSEN_ZONE = 6, CHOSEN_BLOCK = 232;
const fmt = n => n.toLocaleString('en-US');
const avail = n => n <= 0 ? ['Sold out', 'no'] : n <= 20 ? [n + ' left', 'few'] : [n + ' left', 'ok'];
const money = n => 'AED ' + n.toLocaleString('en-US');
const BAR = '<div class="bars">' + '<i></i>'.repeat(30) + '</div>';

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/* ---------- Bookings (persisted locally per stand/block/seat) ---------- */
const BKEY = 'stadium.bookings.v2';
let BOOKINGS = [];
try { BOOKINGS = JSON.parse(localStorage.getItem(BKEY) || '[]'); } catch (e) { BOOKINGS = []; }
if (!Array.isArray(BOOKINGS)) BOOKINGS = [];
const saveBookings = () => { try { localStorage.setItem(BKEY, JSON.stringify(BOOKINGS)); } catch (e) {} };
const bookedEntry = k => BOOKINGS.find(b => b.key === k);
const seatKey = (zone, block, i) => `std:${zone}:${block}:${i + 1}`;
const vipKey = k => `vip:${k}`;

function isBlockSoldOut(block) {
  return block % 11 === 3;
}

function baseSeatFree(zone, block, i, pick) {
  if (isBlockSoldOut(block)) return false;
  if (zone === CHOSEN_ZONE && block === CHOSEN_BLOCK) return Boolean(pick || ((i * 73 + 11) % 9 === 0));
  const targetMod = 4 + (hashStr(`${zone}:${block}`) % 5); // ~35..70 free seats per open block
  return (hashStr(`s:${zone}:${block}:${i}`) % targetMod) === 0;
}

const isSeatFree = (zone, block, i, pick) =>
  !bookedEntry(seatKey(zone, block, i)) && baseSeatFree(zone, block, i, pick);

function blockSeatsFor() {
  return (META && META.seats) ? META.seats : [];
}

function blockFreeCount(zone, block) {
  if (isBlockSoldOut(block)) return 0;
  const list = blockSeatsFor();
  if (!list.length) return 48;
  let count = 0;
  for (let i = 0; i < list.length; i++) {
    if (isSeatFree(zone, block, i, list[i].pick)) count++;
  }
  return count;
}

/* ---------- Food Corner Catalogue ---------- */
const FOOD_KIOSKS = [
  {
    id: 'north', name: 'North Terrace Grill', gate: 'Gate N3', standIds: [6, 7, 5],
    x: 230, y: 48, queue: 'Quick pickup · 5 min', badge: 'Open', vip: false,
    blurb: 'Flame-grilled smash burgers, shawarma wraps & crispy loaded matchday fries.',
  },
  {
    id: 'east', name: 'East Touchline Smokehouse', gate: 'Gate E2', standIds: [0, 7, 1],
    x: 382, y: 150, queue: 'Moderate · 8 min', badge: 'Popular', vip: false,
    blurb: 'Slow-smoked brisket sliders, crispy chicken tenders & warm salted pretzels.',
  },
  {
    id: 'south', name: 'South End Drinks & Brews', gate: 'Gate S1', standIds: [2, 1, 3],
    x: 230, y: 252, queue: 'Fast lane · 3 min', badge: 'Fast', vip: false,
    blurb: 'Chilled stadium lemonades, iced Spanish latte, espresso & crisp soft drinks.',
  },
  {
    id: 'west', name: 'West Family Sweet Corner', gate: 'Gate W2', standIds: [4, 5, 3],
    x: 78, y: 150, queue: 'Quick pickup · 4 min', badge: 'Open', vip: false,
    blurb: 'Warm nachos with cheddar dip, caramelized stadium popcorn & fresh churros.',
  },
  {
    id: 'vip', name: 'Skybox Level 2 Pantry', gate: 'VIP Lift', standIds: [6],
    x: 230, y: 102, queue: 'Direct box delivery', badge: 'VIP Box', vip: true,
    blurb: 'Artisan Arabian mezze platter, saffron mocktails & specialty single-origin coffee.',
  },
];

const FOOD_MENU = [
  { id: 'fc1', cat: 'combos', kiosk: 'north', name: 'Matchday Kickoff Combo', desc: 'Double smash burger, seasoned fries & chilled cola', price: 68, prep: '5 min', icon: 'combo' },
  { id: 'fc2', cat: 'combos', kiosk: 'east', name: 'Touchline Share Box', desc: '4 brisket sliders, crispy tenders, cheddar dip & 2 drinks', price: 115, prep: '8 min', icon: 'combo' },
  { id: 'fc3', cat: 'mains', kiosk: 'north', name: 'Stadium Chicken Shawarma', desc: 'Chargrilled garlic wrap, pickles & warm flatbread', price: 42, prep: '5 min', icon: 'wrap' },
  { id: 'fc4', cat: 'mains', kiosk: 'east', name: 'Smoked Brisket Sliders', desc: 'Two brioche sliders with smoky BBQ glaze & slaw', price: 58, prep: '7 min', icon: 'burger' },
  { id: 'fc5', cat: 'mains', kiosk: 'north', name: 'Loaded Halftime Fries', desc: 'Crispy skin-on fries, spiced cheese sauce & jalapenos', price: 34, prep: '4 min', icon: 'fries' },
  { id: 'fc6', cat: 'snacks', kiosk: 'west', name: 'Stadium Nachos Bucket', desc: 'Tortilla chips with warm cheddar & fresh salsa', price: 32, prep: '3 min', icon: 'nachos' },
  { id: 'fc7', cat: 'snacks', kiosk: 'west', name: 'Caramel Match Popcorn', desc: 'Large souvenir stadium tub, freshly popped', price: 26, prep: '2 min', icon: 'popcorn' },
  { id: 'fc8', cat: 'snacks', kiosk: 'east', name: 'Warm Salted Pretzel', desc: 'Soft baked knot with mustard & cheese dip', price: 24, prep: '3 min', icon: 'snack' },
  { id: 'fc9', cat: 'drinks', kiosk: 'south', name: 'Mint & Citrus Cooler', desc: 'Crushed ice lemonade with fresh mint', price: 22, prep: '2 min', icon: 'drink' },
  { id: 'fc10', cat: 'drinks', kiosk: 'south', name: 'Iced Spanish Latte', desc: 'Double espresso over cold condensed milk', price: 28, prep: '3 min', icon: 'coffee' },
  { id: 'fc11', cat: 'drinks', kiosk: 'south', name: 'Chilled Still & Sparkling', desc: '2 × 500ml cold bottles for your row', price: 16, prep: '1 min', icon: 'drink' },
  { id: 'fc12', cat: 'vip', kiosk: 'vip', name: 'Skybox Mezze & Espresso', desc: 'Artisan mezze, dates, sparkling citrus & barista coffee', price: 165, prep: 'Box delivery', icon: 'vip' },
];

function foodIconSvg(kind) {
  const c = '#ff7a12', g = '#d8b27a', w = '#fbfaf7';
  if (kind === 'combo' || kind === 'burger') {
    return `<svg viewBox="0 0 36 36" fill="none"><path d="M7 15c0-5 5-8 11-8s11 3 11 8H7Z" fill="${c}"/><rect x="6" y="17" width="24" height="4" rx="2" fill="${g}"/><path d="M8 23h20v2.5a3.5 3.5 0 0 1-3.5 3.5h-13A3.5 3.5 0 0 1 8 25.5V23Z" fill="${w}" opacity=".9"/></svg>`;
  }
  if (kind === 'wrap' || kind === 'fries') {
    return `<svg viewBox="0 0 36 36" fill="none"><path d="M10 14h16l-2 15H12l-2-15Z" fill="${c}"/><path d="M13 8v6M18 6v8M23 9v5" stroke="${g}" stroke-width="2.6" stroke-linecap="round"/></svg>`;
  }
  if (kind === 'drink' || kind === 'coffee') {
    return `<svg viewBox="0 0 36 36" fill="none"><path d="M12 12h12l-1.5 17h-9L12 12Z" fill="${w}" opacity=".9"/><path d="M10 12h16" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><path d="M18 12l3-6h4" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/></svg>`;
  }
  if (kind === 'vip') {
    return `<svg viewBox="0 0 36 36" fill="none"><path d="M6 25l3-12 9 6 9-6 3 12H6Z" fill="${g}"/><circle cx="9" cy="11" r="2" fill="${c}"/><circle cx="18" cy="9" r="2" fill="${c}"/><circle cx="27" cy="11" r="2" fill="${c}"/></svg>`;
  }
  return `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="10" stroke="${c}" stroke-width="2.4" fill="rgba(255,122,18,.18)"/><path d="M13 19l5-7 5 7H13Z" fill="${g}"/></svg>`;
}

const FKEY = 'stadium.food.cart.v1';
let FOOD_CART = {};
try { FOOD_CART = JSON.parse(localStorage.getItem(FKEY) || '{}') || {}; } catch (e) { FOOD_CART = {}; }
const saveFoodCart = () => { try { localStorage.setItem(FKEY, JSON.stringify(FOOD_CART)); } catch (e) {} };
let activeKioskId = 'north';
let activeFoodCat = 'all';
let activeFoodTime = 'Pre-match · 18:30';

const foodQtyCount = () => Object.values(FOOD_CART).reduce((s, q) => s + (Number(q) || 0), 0);
const foodSubtotal = () => FOOD_MENU.reduce((s, item) => s + (FOOD_CART[item.id] || 0) * item.price, 0);
const foodItemsList = () => FOOD_MENU.filter(it => (FOOD_CART[it.id] || 0) > 0).map(it => ({ ...it, qty: FOOD_CART[it.id] }));

/* ---------- Asset Loading & Block Bounding Box Extraction ---------- */
const L = {}, V = {}, PV = {};
const BLOCK_BBOX = {};
let META, loaded = 0;
const TOTAL = 27;

function tick() {
  loaded++;
  $('pct').textContent = Math.min(99, Math.round(loaded / TOTAL * 100));
}
function img(src) {
  return new Promise((ok, ko) => {
    const i = new Image();
    i.onload = () => { tick(); ok(i); };
    i.onerror = () => ko(new Error('assets/' + src));
    i.src = 'assets/' + src;
  });
}
function pixels(i) {
  const c = document.createElement('canvas');
  c.width = 1920; c.height = 1080;
  const x = c.getContext('2d');
  x.drawImage(i, 0, 0);
  return x.getImageData(0, 0, 1920, 1080).data;
}
async function blob(src) {
  for (let n = 0; ; n++) {
    try {
      const r = await fetch('assets/' + src);
      if (!r.ok) throw new Error(r.status);
      return URL.createObjectURL(await r.blob());
    } catch (e) {
      if (n >= 4) throw new Error('assets/' + src);
      await new Promise(t => setTimeout(t, 300 * (n + 1)));
    }
  }
}
const getV = n => PV[n] || (PV[n] = blob(n + '.mp4').then(u => (V[n] = u)));

function computeBlockBBoxes() {
  const s2 = L.s2;
  META.blocks.forEach(b => {
    const list = s2.lists[b.id];
    if (!list || !list.length) return;
    let minX = 1920, maxX = -1, minY = 1080, maxY = -1;
    for (let q = 0; q < list.length; q++) {
      const p = list[q];
      const x = p % 1920;
      const y = (p / 1920) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const w = Math.max(1, maxX - minX);
    const h = Math.max(1, maxY - minY);
    const zoom = Math.min(3.6, Math.max(2.3, 560 / Math.max(w, h * 1.15)));
    BLOCK_BBOX[b.id] = { minX, maxX, minY, maxY, w, h, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, zoom };
  });
}

async function loadAll() {
  META = await (await fetch('assets/meta.json')).json();
  const names = ['s1', 's2', 's3', 's4', 's5'];
  await Promise.all(names.map(async n => {
    const [b, o, g, id, alf] = await Promise.all(
      [n + '.jpg', n + '_or.jpg', n + '_gr.jpg', n + '_id.png', n + '_al.png'].map(f => img(f))
    );
    const P = { base: pixels(b), or: pixels(o), gr: pixels(g) };
    const c = document.createElement('canvas');
    c.width = 1920; c.height = 1080;
    const x = c.getContext('2d');
    x.drawImage(id, 0, 0);
    const d = x.getImageData(0, 0, 1920, 1080).data;
    const da = pixels(alf);
    const N = d.length / 4;
    const ids = new Uint16Array(N), al = new Uint8Array(N);
    const lists = {};
    for (let p = 0; p < N; p++) {
      const v = d[p * 4] + d[p * 4 + 1] * 256;
      ids[p] = v;
      al[p] = da[p * 4];
      if (v && da[p * 4] > 0) (lists[v] = lists[v] || []).push(p);
    }
    for (const k in lists) lists[k] = Int32Array.from(lists[k]);
    P.ids = ids; P.al = al; P.lists = lists;
    L[n] = P;
  }));
  L.s3.pk = pixels(await img('s3_pk.jpg'));
  const bk = pixels(await img('s3_block.png'));
  const blkLen = bk.length / 4;
  L.s3.block = new Uint8Array(blkLen);
  const blkIdx = [];
  for (let p = 0; p < blkLen; p++) {
    const v = bk[p * 4];
    L.s3.block[p] = v;
    if (v > 0) blkIdx.push(p);
  }
  L.s3.blockList = Int32Array.from(blkIdx);
  computeBlockBBoxes();
}

/* ---------- Drawing: Photo + Orange / Grey Compositing ---------- */
let cur = 's1';
let W = {}, G = {}, BW = 0, raf = 0;
const out = cx.createImageData(1920, 1080);

function draw() {
  const P = L[cur];
  if (!P) return;
  const o = out.data;
  o.set(P.base);
  const blend = (list, src, a0) => {
    for (let q = 0; q < list.length; q++) {
      const p = list[q], a = P.al[p] * a0 / 255, i = p * 4;
      o[i] += (src[i] - o[i]) * a;
      o[i + 1] += (src[i + 1] - o[i + 1]) * a;
      o[i + 2] += (src[i + 2] - o[i + 2]) * a;
    }
  };
  if (cur === 's3' && BW > 0) {
    const b = P.block, l = P.blockList;
    for (let q = 0; q < l.length; q++) {
      const p = l[q], a = b[p] / 255 * BW * .92, i = p * 4;
      o[i] += (P.or[i] - o[i]) * a;
      o[i + 1] += (P.or[i + 1] - o[i + 1]) * a;
      o[i + 2] += (P.or[i + 2] - o[i + 2]) * a;
    }
  }
  for (const k in G) if (G[k] > 0.001 && P.lists[k]) blend(P.lists[k], P.gr, G[k] * .96);
  for (const k in W) if (W[k] > 0.001 && P.lists[k]) {
    const pk = cur === 's3' && SEATS[k - 1] && SEATS[k - 1].pick;
    blend(P.lists[k], pk ? P.pk : (SOLD(k) ? P.gr : P.or), W[k] * (pk ? 1 : .92));
  }
  cx.putImageData(out, 0, 0);
}

let TW = {}, TG = {}, TBW = 0;
function animate() {
  let moving = false;
  const step = (obj, tgt, sp) => {
    for (const k of new Set([...Object.keys(obj), ...Object.keys(tgt)])) {
      const a = obj[k] || 0, b = tgt[k] || 0;
      const n = a + (b - a) * sp;
      if (Math.abs(n - b) < .01) obj[k] = b; else { obj[k] = n; moving = true; }
    }
  };
  step(W, TW, .28);
  step(G, TG, .2);
  const nb = BW + (TBW - BW) * .15;
  if (Math.abs(nb - TBW) < .01) BW = TBW; else { BW = nb; moving = true; }
  draw();
  raf = moving ? requestAnimationFrame(animate) : 0;
}
const kick = () => { if (!raf) raf = requestAnimationFrame(animate); };

/* ---------- Application State ---------- */
let STEP = 0, busy = false, hover = 0, PICKED = {}, VIPSEAT = 0;
let SEATS = [], seatAnimTimers = [];

const SOLD = k => {
  if (cur === 's4') return k > 8 || !!bookedEntry(vipKey(k));
  if (cur === 's1') return ZL[k - 1] === 0;
  if (cur === 's2') {
    const b = META.blocks[k - 1];
    return b && blockFreeCount(PICKED.zone, b.n) === 0;
  }
  if (cur === 's3') { const s = SEATS[k - 1]; return s && !s.free; }
  return false;
};

function clearSeatTimers() {
  while (seatAnimTimers.length) clearTimeout(seatAnimTimers.pop());
}

function showStill(n) {
  clearSeatTimers();
  resetZoom(true);
  cur = n; W = {}; TW = {}; G = {}; TG = {};
  BW = 0; TBW = 0;
  cvBg.style.backgroundImage = `url(assets/${n}.jpg)`;
  draw();
  vd.classList.remove('on');
}

/* ---------- Responsive Stage Framing ---------- */
const CROP = { x: 0, y: 0 };
function crop() {
  const r = st.getBoundingClientRect();
  CROP.y = Math.max(0, (r.height - innerHeight) / 2) / r.width * 1920;
  CROP.x = Math.max(0, (r.width - innerWidth) / 2) / r.width * 1920;
  const cardW = typeof VAR !== 'undefined' && VAR === 'B1' ? 0.34 : 0.63;
  const cardH = typeof VAR !== 'undefined' && VAR === 'B1' ? 0.50 : 0.30;
  const fit = Math.min(1, (innerWidth * 0.92) / (r.width * cardW), (innerHeight * 0.68) / (r.width * cardH));
  st.style.setProperty('--fit', Math.max(0.32, fit).toFixed(4));
  st.style.setProperty('--cy', (CROP.y / 19.2).toFixed(3) + 'cqw');
}
addEventListener('resize', crop);
crop();

/* ---------- Camera Targeting (StageCam transforms cv + blkSeatSvg in lockstep!) ---------- */
function applyZoom(tx, ty, s, instant) {
  if (instant) stageCam.style.transition = 'none';
  stageCam.style.transformOrigin = '0 0';
  stageCam.style.transform = `translate(${(tx / 19.2).toFixed(3)}%,${(ty / 10.8).toFixed(3)}%) scale(${s})`;
  if (instant) requestAnimationFrame(() => { stageCam.style.transition = ''; });
}

function flyToRegion(cxPt, cyPt, s, ms, then) {
  busy = true; tkOff(); hint(0);
  cvBg.classList.add('on');
  const tx = 960 - s * cxPt;
  const ty = 540 - s * cyPt;
  applyZoom(tx, ty, s, false);
  setTimeout(() => { busy = false; then(); }, ms);
}

function zoomToSeat(sx, sy, s, rowLabel, seatLabel) {
  cvBg.classList.add('on');
  const targetY = innerWidth < 740 ? 290 : 265;
  // Unclamped exact centering so ANY row A..Q & ANY block zooms directly onto the selected chair
  const tx = 960 - s * sx;
  const ty = targetY - s * sy;
  applyZoom(tx, ty, s, false);

  const pinX = Math.min(1920 - CROP.x - 90, Math.max(CROP.x + 90, tx + s * sx));
  const pinY = Math.min(1080 - CROP.y - 40, Math.max(CROP.y + 78, ty + s * sy - 18));
  $('seatPinTxt').textContent = `Block ${PICKED.block} · Row ${rowLabel} · Seat ${seatLabel}`;
  const pin = $('seatPin');
  pin.style.left = (pinX / 19.2).toFixed(2) + '%';
  pin.style.top = (pinY / 10.8).toFixed(2) + '%';
  setTimeout(() => pin.classList.add('on'), 260);
}

function resetZoom(instant) {
  cvBg.classList.remove('on');
  $('seatPin').classList.remove('on');
  if (instant) {
    stageCam.style.transition = 'none';
    stageCam.style.transform = 'none';
    requestAnimationFrame(() => { stageCam.style.transition = ''; });
  } else {
    stageCam.style.transform = 'none';
  }
}

/* ---------- Row & Seat-Aware Ticket Preview Transform ---------- */
function seatViewStyle(p) {
  const rowIdx = p && p.row ? Math.max(0, Math.min(16, p.row.charCodeAt(0) - 65)) : 8;
  const seatNum = p && p.seat ? Math.max(1, Math.min(17, Number(p.seat))) : 9;
  const tier = p && p.tier ? (p.tier.startsWith('Lower') ? 0 : p.tier.startsWith('Upper') ? 2 : 1) : 1;
  const zoom = (1.38 - rowIdx * 0.018 - tier * 0.06).toFixed(2);
  const ox = (15 + ((seatNum - 1) / 16) * 70).toFixed(1) + '%';
  const oy = (66 - (rowIdx / 16) * 28 - tier * 5).toFixed(1) + '%';
  return `transform-origin:${ox} ${oy};transform:scale(${zoom})`;
}

function updateLocationChip() {
  const chip = $('locChip');
  const txt = $('locChipTxt');
  if (STEP === 1) {
    chip.classList.remove('on');
    return;
  }
  const parts = [];
  if (PICKED.stand) parts.push(PICKED.stand);
  if (STEP >= 3 && PICKED.block) parts.push('Block ' + PICKED.block);
  if (STEP === 3 && PICKED.row) parts.push(PICKED.seat ? `Row ${PICKED.row} · Seat ${PICKED.seat}` : `Row ${PICKED.row}`);
  if (STEP >= 4 && PICKED.row) parts.push(`Row ${PICKED.row} · Seat ${PICKED.seat}`);
  if (STEP >= 5 && VIPSEAT) parts.push(`Skybox 12 · Seat ${VIPSEAT}`);
  if (parts.length) {
    txt.textContent = parts.join(' · ');
    chip.classList.add('on');
  } else {
    chip.classList.remove('on');
  }
}

/* ---------- Hover Tooltip ---------- */
function tk(x, y, o) {
  const t = $('tk');
  $('t1').textContent = o.k;
  $('t2').textContent = o.b;
  $('t3').textContent = o.p;
  $('t5').textContent = o.pk || 'AED';
  const imgEl = $('tkImg');
  if (o.view) {
    imgEl.style.cssText = seatViewStyle({ ...PICKED, row: o.row, seat: o.seat });
  } else {
    imgEl.style.cssText = '';
  }
  const a = $('t4');
  a.textContent = o.av ? o.av[0] : '';
  a.className = 'av ' + (o.av ? o.av[1] : '');
  a.style.display = o.av ? '' : 'none';
  t.classList.toggle('sold', !!o.sold);
  t.classList.toggle('wv', !!o.view);
  x = Math.min(1920 - CROP.x - 165, Math.max(CROP.x + 165, x));
  y = Math.min(1080 - CROP.y - 30, Math.max(CROP.y + 130, y));
  t.style.left = (x / 19.2).toFixed(2) + '%';
  t.style.top = (y / 10.8).toFixed(2) + '%';
  t.classList.add('on');
}
const tkOff = () => $('tk').classList.remove('on');

/* ---------- Video Flights (Play C1_or/C2_or/C4/C5_or/C6 cleanly when matched!) ---------- */
function play(name, then) {
  busy = true; tkOff(); hint(0);
  const w = $('wait');
  if (!V[name]) w.classList.add('on');
  let finished = false;
  let guardTimer = 0;
  const done = () => {
    if (finished) return;
    finished = true;
    clearTimeout(guardTimer);
    vd.oncanplay = vd.onended = vd.onerror = null;
    w.classList.remove('on');
    busy = false;
    then();
  };
  guardTimer = setTimeout(done, 8000);
  getV(name).then(u => {
    if (finished) return;
    w.classList.remove('on');
    vd.src = u;
    vd.currentTime = 0;
    let started = false;
    const go = () => {
      if (started || finished) return;
      started = true;
      vd.classList.add('on');
      const p = vd.play();
      if (p && p.catch) p.catch(done);
    };
    vd.oncanplay = go;
    vd.onended = done;
    vd.onerror = done;
    if (vd.readyState >= 3) go();
  }).catch(done);
}

/* ---------- Coordinate Mapping (Inverts StageCam Zoom Automatically via cv Rect!) ---------- */
function pos(e) {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * 1920, (e.clientY - r.top) / r.height * 1080];
}

function idAt(x, y, rad) {
  const P = L[cur];
  if (!P) return 0;
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= 1920 || yi >= 1080) return 0;
  const v = P.ids[yi * 1920 + xi];
  if (v || !rad) return v;
  let best = 0, bd = 1e9;
  for (let dy = -rad; dy <= rad; dy += 3) for (let dx = -rad; dx <= rad; dx += 3) {
    const X = xi + dx, Y = yi + dy;
    if (X < 0 || Y < 0 || X >= 1920 || Y >= 1080) continue;
    const w = P.ids[Y * 1920 + X];
    if (w && dx * dx + dy * dy < bd) { bd = dx * dx + dy * dy; best = w; }
  }
  return best;
}

/* ---------- Hover Previews ---------- */
function previewRegion(k) {
  if (STEP === 1) {
    if (k) {
      const z = k - 1, c = META.zones[z], dx = c[0] - 960, dy = c[1] - 540, dl = Math.hypot(dx, dy) || 1;
      tk(c[0] + dx / dl * 150, c[1] + dy / dl * 150 + (dy > 40 ? 150 : 0),
        { k: 'From', b: ZN[z], p: fmt(ZP[z]), av: avail(ZL[z]), sold: ZL[z] === 0 });
    } else tkOff();
  } else if (STEP === 2) {
    if (k) {
      const b = META.blocks[k - 1];
      const left = blockFreeCount(PICKED.zone, b.n);
      tk(b.c[0], b.c[1] - 80, { k: TIER[b.t][0], b: 'Block ' + b.n, p: fmt(TIER[b.t][1]), av: avail(left), sold: left === 0 });
    } else tkOff();
  } else if (STEP === 3) {
    if (k && SEATS[k - 1]) {
      const s = SEATS[k - 1];
      if (s.booked) tk(s.c[0], s.c[1] - 12, { k: 'Block ' + PICKED.block, b: 'Already booked', p: '—', pk: '', sold: true });
      else tk(s.c[0], s.c[1] - 12, s.free
        ? { k: 'Block ' + PICKED.block, b: 'Row ' + s.r + ' · Seat ' + s.s, p: fmt(PICKED.price), view: true, row: s.r, seat: s.s }
        : { k: 'Row ' + s.r + ' · Seat ' + s.s, b: 'Taken', p: '—', pk: '', sold: true });
    } else tkOff();
  } else if (STEP === 5) {
    if (k) {
      const c = META.chairs4[k - 1], sold = k > 8, booked = !!bookedEntry(vipKey(k));
      if (booked) tk(c[0], c[1] - 8, { k: 'VIP · Level 2', b: 'Already booked', p: '—', pk: '', sold: true });
      else tk(c[0], c[1] - 8, sold
        ? { k: 'VIP · Level 2', b: 'Skybox ' + (k === 9 ? 11 : 13), p: '3,750', av: ['Sold out', 'no'], sold: true }
        : { k: 'Skybox 12 · Front row', b: 'Seat ' + k, p: '3,750', av: ['Leather armchair', 'ok'] });
    } else tkOff();
  }
}

function setHover(k) {
  if (k === hover) return;
  hover = k;
  TW = {};
  if (k && (STEP !== 3 || (SEATS[k - 1] && SEATS[k - 1].free))) TW[k] = 1;
  kick();
  previewRegion(k);
}

function onMove(e) {
  if (busy) return;
  const [x, y] = pos(e);
  const rad = STEP === 1 ? 10 : STEP === 3 ? 8 : 8;
  setHover(idAt(x, y, rad));
}

function selectRegion(k) {
  if (busy || !k) return;
  if (STEP === 1) {
    const z = k - 1;
    if (ZL[z] === 0) { shake(); return; }
    PICKED = { zone: z, stand: ZN[z], gate: ZGATE[z] };
    syncDefaultKiosk();
    STEP = -1;
    if (z === CHOSEN_ZONE) {
      play('C1_or', () => enter2());
    } else {
      W = { [k]: 1 }; TW = { [k]: 1 }; kick();
      const pt = META.zones[z];
      flyToRegion(pt[0], pt[1], 1.85, 680, () => enter2());
    }
  } else if (STEP === 2) {
    const b = META.blocks[k - 1];
    if (!b || blockFreeCount(PICKED.zone, b.n) === 0) { shake(); return; }
    Object.assign(PICKED, { blockId: b.id, block: b.n, tierIdx: b.t, tier: TIER[b.t][0], price: TIER[b.t][1] });
    STEP = -1;
    if (PICKED.zone === CHOSEN_ZONE && b.n === CHOSEN_BLOCK) {
      play('C2_or', () => enter3());
    } else {
      // Highlight that exact clicked block in orange & fly camera straight into it before entering s3 3D CGI chairs
      W = { [k]: 1 }; TW = { [k]: 1 }; kick();
      const bbox = BLOCK_BBOX[b.id] || { cx: b.c[0], cy: b.c[1], zoom: 2.8 };
      flyToRegion(bbox.cx, bbox.cy, Math.min(3.4, bbox.zoom), 680, () => enter3());
    }
  } else if (STEP === 3) {
    const s = SEATS[k - 1];
    if (!s || !s.free || s.booked) { shake(); return; }
    Object.assign(PICKED, { row: s.r, seat: s.s, seatId: k, seatX: s.c[0], seatY: s.c[1] });
    busy = true; hover = 0;
    tkOff(); hint(0);
    clearSeatTimers();
    W = { [PICKED.seatId]: 1 }; TW = { [PICKED.seatId]: 1 };
    G[PICKED.seatId] = 0; TG[PICKED.seatId] = 0;
    kick();
    busy = false;
    openSeat3D('seat', s.r, s.s);
  } else if (STEP === 5) {
    if (k > 8 || bookedEntry(vipKey(k))) { shake(); return; }
    VIPSEAT = k;
    STEP = -1;
    play('C5_or_' + k, () => enter6());
  }
}

function onClick(e) {
  if (busy) return;
  const [x, y] = pos(e);
  const rad = STEP === 1 ? 10 : 8;
  const k = idAt(x, y, rad);
  if (k) {
    if (k !== hover) setHover(k);
    selectRegion(k);
  }
}

function shake() {
  $('tk').animate([
    { transform: 'translate(-50%,-100%) translateX(0)' },
    { transform: 'translate(-50%,-100%) translateX(-.8cqw)' },
    { transform: 'translate(-50%,-100%) translateX(.8cqw)' },
    { transform: 'translate(-50%,-100%) translateX(0)' },
  ], { duration: 280 });
}

let TOUCH = false;
stageCam.addEventListener('pointerdown', e => { TOUCH = e.pointerType !== 'mouse'; }, true);
stageCam.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') TOUCH = false; });
stageCam.addEventListener('mousemove', e => { if (!TOUCH) { onMove(e); if (hover) hint(0); } });
stageCam.addEventListener('click', e => {
  if (TOUCH && !busy && [1, 2, 3, 5].includes(STEP)) {
    const prev = hover;
    onMove(e);
    if (!hover || hover !== prev) {
      if (hover) hint(TXT.again[STEP]);
      return;
    }
  }
  onClick(e);
});

const TXT = {
  first: { 1: 'Move over the stadium and click a stand', 2: 'Now pick a block', 3: 'Pick a free seat', 5: 'Pick your VIP armchair' },
  tap: { 1: 'Tap a stand to see the price', 2: 'Tap a block', 3: 'Tap a free seat', 5: 'Tap your VIP armchair' },
  again: { 1: 'Tap it again to fly in', 2: 'Tap it again to zoom into this block', 3: 'Tap it again to take the seat', 5: 'Tap it again to sit there' },
};
function hint(t) {
  const el = $('hint');
  if (t) { el.textContent = t; el.classList.add('on'); }
  else el.classList.remove('on');
}
function hintStep() {
  const prefix = STEP === 2 && PICKED.stand ? `${PICKED.stand} · ` : STEP === 3 && PICKED.block ? `Block ${PICKED.block} · ` : '';
  hint(prefix + (PHONE ? TXT.tap : TXT.first)[STEP]);
}

/* ---------- Keyboard Accessibility ---------- */
function availableKeysForStep() {
  if (STEP === 1) return META.zones.map((_, i) => i + 1).filter(k => ZL[k - 1] > 0);
  if (STEP === 2) return META.blocks.map((_, i) => i + 1).filter(k => blockFreeCount(PICKED.zone, META.blocks[k - 1].n) > 0);
  if (STEP === 3) return SEATS.map((s, i) => s.free ? i + 1 : 0).filter(Boolean);
  if (STEP === 5) return [1, 2, 3, 4, 5, 6, 7, 8].filter(k => !bookedEntry(vipKey(k)));
  return [];
}

cv.addEventListener('keydown', e => {
  if (busy || ![1, 2, 3, 5].includes(STEP)) return;
  if (e.key === 'Enter' || e.key === ' ') {
    if (hover) { e.preventDefault(); selectRegion(hover); }
    return;
  }
  if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const keys = availableKeysForStep();
  if (!keys.length) return;
  const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown';
  const idx = keys.indexOf(hover);
  const next = idx < 0 ? (fwd ? keys[0] : keys[keys.length - 1]) : keys[(idx + (fwd ? 1 : -1) + keys.length) % keys.length];
  setHover(next);
  hint(0);
  const ariaMsg = STEP === 1 ? `${ZN[next - 1]}, ${avail(ZL[next - 1])[0]}`
    : STEP === 2 ? `Block ${META.blocks[next - 1].n}, ${TIER[META.blocks[next - 1].t][0]}`
      : STEP === 3 ? `Row ${SEATS[next - 1].r}, Seat ${SEATS[next - 1].s}`
        : `Skybox 12, Seat ${next}`;
  cv.setAttribute('aria-label', `${ariaMsg}. Press Enter to select.`);
});

addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
    if (e.key === 'Escape') {
      if ($('book').classList.contains('on')) closeBook();
      else if ($('food').classList.contains('on')) closeFood();
    }
    return;
  }
  if (e.key === 'r' || e.key === 'R') restart();
  if (e.key === 'Escape') {
    if ($('food').classList.contains('on')) closeFood();
    else if (panoOn) closePano();
    else if ($('book').classList.contains('on')) closeBook();
    else goBack();
  }
});

/* ---------- Steps ---------- */
function enter1() {
  STEP = 1; hover = 0;
  showStill('s1');
  hintStep();
  setBack(1);
  updateLocationChip();
}
function enter2() {
  STEP = 2; hover = 0;
  showStill('s2');
  hintStep();
  setBack(2);
  updateLocationChip();
}

function enter3() {
  showStill('s3');
  tkOff();
  STEP = 3; hover = 0;
  $('rowsOpen').classList.add('on');
  hintStep();
  setBack(3);
  updateLocationChip();
  SEATS = META.seats.map((s, i) => {
    const booked = Boolean(bookedEntry(seatKey(PICKED.zone, PICKED.block, i)));
    const free = isSeatFree(PICKED.zone, PICKED.block, i, s.pick);
    return { ...s, free, booked };
  });
  TBW = 1; kick();
  const cxm = SEATS.reduce((a, s) => a + s.c[0], 0) / SEATS.length;
  const cym = SEATS.reduce((a, s) => a + s.c[1], 0) / SEATS.length;
  seatAnimTimers.push(setTimeout(() => {
    if (STEP !== 3 && STEP !== 4) return;
    TBW = 0;
    SEATS.forEach((s, i) => {
      if (!s.free) {
        const d = Math.hypot(s.c[0] - cxm, s.c[1] - cym);
        seatAnimTimers.push(setTimeout(() => {
          if (cur === 's3') { TG[i + 1] = 1; kick(); }
        }, d * .65));
      }
    });
    kick();
  }, 420));
}

function openSeat3D(mode = 'row', rowLabel = PICKED.row, seatNumber = mode === 'seat' ? PICKED.seat : 0) {
  if (STEP !== 3 || !window.Seat3D) return;
  const rows = [...new Set(SEATS.map(s => s.r))].map(r => ({
    label: r,
    seats: SEATS.filter(s => s.r === r).map(s => ({ number: Number(s.s), free: Boolean(s.free && !s.booked) })),
  }));
  window.Seat3D.open({
    rows, row: rowLabel || rows[0]?.label, seat: seatNumber || 0, mode,
    onPick: ({ row, seat }) => {
      PICKED.row = row;
      if (seat) {
        const chosen = SEATS.find(s => s.r === row && Number(s.s) === seat);
        if (!chosen || !chosen.free || chosen.booked) return;
        Object.assign(PICKED, { seat: Number(chosen.s), seatId: chosen.id, seatX: chosen.c[0], seatY: chosen.c[1] });
        W = { [chosen.id]: 1 }; TW = { [chosen.id]: 1 };
        G[chosen.id] = 0; TG[chosen.id] = 0;
      } else {
        delete PICKED.seat; delete PICKED.seatId; delete PICKED.seatX; delete PICKED.seatY;
      }
      kick(); updateLocationChip();
    },
    onContinue: () => { $('rowsOpen').classList.remove('on'); STEP = -1; enter4(); },
  });
}

function face1() {
  const p = PICKED;
  const v = `<img src="assets/v_seat.jpg" style="${seatViewStyle(p)}" alt="View from Row ${p.row} Seat ${p.seat}">`;
  const c = `<div class="chip"><i></i>Row ${p.row} · Seat ${p.seat} view</div>`;
  const keep = '<button class="btn ghost" data-a="keep">Back to seats</button>';
  if (VAR === 'B1') return `<div class="face f1"><div class="hd"><b>${p.stand}</b><span>${fmt(p.price)} AED</span></div><div class="view">${v}${c}<button class="view360" data-a="pano" data-vip="0">360°</button></div><div class="bd"><div class="row3"><div class="fld"><span class="k">Block</span><b>${p.block}</b></div><div class="fld"><span class="k">Row</span><b>${p.row}</b></div><div class="fld"><span class="k">Seat</span><b>${p.seat}</b></div></div><div class="row3"><div class="fld"><span class="k">Gate</span><b style="font-size:2cqw">${p.gate}</b></div><div class="fld"><span class="k">Tier</span><b style="font-size:2cqw">${p.tier.split(' ')[0]}</b></div></div></div><div class="ft">${BAR}<div class="btns"><button class="btn" data-a="buy" data-kind="std">Buy ticket · ${fmt(p.price)}</button><div class="buyrow"><button class="btn ghost" data-a="up">Upgrade</button>${keep}</div></div></div></div>`;
  if (VAR === 'B3') return `<div class="face f1"><div class="view">${v}${c}<button class="view360" data-a="pano" data-vip="0">360°</button><div class="ov"><div class="row3"><div class="fld"><span class="k">${p.stand}</span><b>Block ${p.block}</b></div><div class="fld"><span class="k">Row</span><b>${p.row}</b></div><div class="fld"><span class="k">Seat</span><b>${p.seat}</b></div></div><div class="btns"><button class="btn" data-a="buy" data-kind="std">Buy ticket · ${fmt(p.price)}</button><div class="buyrow"><button class="btn ghost" data-a="up">Upgrade</button>${keep}</div></div></div></div><div class="stub"><span class="k">Gate ${p.gate}</span>${BAR}<div><span class="k">AED</span><b>${fmt(p.price)}</b></div></div></div>`;
  return `<div class="face f1"><div class="view">${v}${c}<button class="view360" data-a="pano" data-vip="0">360°</button></div><div class="mid"><div class="t"><span class="k">${p.stand} · ${p.tier}</span><b>Block ${p.block}</b></div><div class="row3"><div class="fld"><span class="k">Row</span><b>${p.row}</b></div><div class="fld"><span class="k">Seat</span><b>${p.seat}</b></div><div class="fld"><span class="k">Gate</span><b>${p.gate}</b></div></div><div class="btns"><button class="btn" data-a="buy" data-kind="std">Buy ticket · ${fmt(p.price)} AED</button><div class="buyrow"><button class="btn ghost" data-a="up">Upgrade</button><button class="btn ghost" data-a="keep">Back to seats</button></div></div></div><div class="stub"><span class="k">AED</span>${BAR}<b>${fmt(p.price)}</b></div><div class="stamp" id="stamp">BOOKED</div></div>`;
}
function face2(seat) {
  const v = '<img src="assets/v_vip.jpg" alt="View from VIP Skybox 12">';
  const c = '<div class="chip"><i></i>Your view from the box</div>';
  const b = seat
    ? '<div class="ns"><span class="k">Not satisfied?</span><div class="buyrow"><button class="btn" data-a="buy" data-kind="vip">Buy ticket · 3,750</button><button class="btn ghost" data-a="view">Another view →</button></div></div>'
    : '<button class="btn" data-a="go">Choose your VIP seat →</button>';
  const f2 = seat
    ? `<div class="fld"><span class="k">Seat</span><b>${seat}</b></div>`
    : '<div class="fld"><span class="k">Seats</span><b>8</b></div>';
  if (VAR === 'B1') return `<div class="face f2"><div class="hd"><b>VIP Skybox 12</b><span>3,750 AED</span></div><div class="view">${v}${c}<button class="view360" data-a="pano" data-vip="1">360°</button></div><div class="bd"><div class="row3"><div class="fld"><span class="k">Box</span><b>12</b></div>${f2}<div class="fld"><span class="k">Level</span><b>2</b></div></div><div class="row3"><div class="fld"><span class="k">Entry</span><b style="font-size:2cqw">VIP lift</b></div><div class="fld"><span class="k">Upgrade</span><b style="font-size:2cqw">+2,500</b></div></div></div><div class="ft">${BAR}${b}</div></div>`;
  if (VAR === 'B3') return `<div class="face f2"><div class="view">${v}${c}<button class="view360" data-a="pano" data-vip="1">360°</button><div class="ov"><div class="row3"><div class="fld"><span class="k">VIP · Level 2</span><b>Skybox 12</b></div>${f2}</div>${b}</div></div><div class="stub"><span class="k">VIP lift</span>${BAR}<div><span class="k">AED</span><b>3,750</b></div></div></div>`;
  return `<div class="face f2"><div class="view">${v}${c}<button class="view360" data-a="pano" data-vip="1">360°</button></div><div class="mid"><div class="t"><span class="k">VIP · Level 2</span><b>Skybox 12</b></div><div class="row3">${f2}<div class="fld"><span class="k">Entry</span><b>VIP</b></div></div><div>${b}</div></div><div class="stub"><span class="k">AED</span>${BAR}<b>3,750</b></div></div>`;
}
function enter4() {
  STEP = 4;
  setBack(4);
  updateLocationChip();
  $('fin').innerHTML = face1() + face2();
  $('big').classList.remove('turn');
  $('dim').classList.add('on');
  setTimeout(() => $('big').classList.add('on'), 220);
}

$('big').addEventListener('click', e => {
  const a = e.target.closest('[data-a]');
  if (!a || busy) return;
  e.stopPropagation();
  if (a.dataset.a === 'up') {
    $('big').classList.add('turn');
    busy = true;
    setTimeout(() => { busy = false; }, 1050);
  }
  if (a.dataset.a === 'go') {
    $('big').classList.remove('on');
    $('dim').classList.remove('on');
    $('seatPin').classList.remove('on');
    busy = true;
    setTimeout(() => { busy = false; STEP = -1; play('C4', () => enter5()); }, 350);
  }
  if (a.dataset.a === 'buy') openBook(a.dataset.kind || 'std');
  if (a.dataset.a === 'pano') openPano(ticketLabel(), a.dataset.vip === '1');
  if (a.dataset.a === 'keep') {
    $('big').classList.remove('on', 'turn');
    $('dim').classList.remove('on');
    enter3();
    hint(`Seat ${PICKED.row} · ${PICKED.seat} is not booked yet — buy your ticket`);
  }
  if (a.dataset.a === 'view') {
    $('big').classList.remove('on');
    $('dim').classList.remove('on');
    busy = true;
    setTimeout(() => { busy = false; STEP = -1; play('C6', () => enter7()); }, 400);
  }
});

function enter5() {
  STEP = 5; hover = 0;
  showStill('s4');
  hintStep();
  setBack(5);
  updateLocationChip();
}
function enter6() {
  STEP = 6; hover = 0;
  showStill('s4');
  W = { [VIPSEAT]: 1 }; TW = { [VIPSEAT]: 1 };
  draw();
  vd.classList.remove('on');
  $('fin').innerHTML = face1() + face2(VIPSEAT);
  $('big').classList.add('turn');
  $('dim').classList.add('on');
  setBack(6);
  setTimeout(() => { $('big').classList.add('on'); STEP = 8; setBack(8); updateLocationChip(); }, 350);
}
function enter7() {
  STEP = 7;
  showStill('s5');
  $('acts').classList.add('on');
  tk(960, 330, { k: 'From Skybox 12 · Seat ' + VIPSEAT, b: 'Another view', p: '3,750', av: ['VIP · Level 2', 'ok'] });
  setBack(7);
}
$('acts').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || busy || STEP !== 7) return;
  if (b.dataset.b === 'ok') {
    $('t4').textContent = 'Booked · see you at the VIP lift';
    $('t4').className = 'av ok';
    W = { 1: 1, 2: 1 }; TW = { 1: 1, 2: 1 }; kick();
    openBook('vip');
  } else {
    $('acts').classList.remove('on');
    tkOff();
    STEP = -1;
    play('C7', () => {
      $('fin').innerHTML = face1() + face2(VIPSEAT);
      $('big').classList.add('turn');
      $('dim').classList.add('on');
      STEP = 8; setBack(8);
      setTimeout(() => $('big').classList.add('on'), 220);
    });
  }
});

function restart() {
  $('acts').classList.remove('on');
  tkOff(); hint(0);
  $('big').classList.remove('on', 'turn');
  $('dim').classList.remove('on');
  $('wait').classList.remove('on');
  vd.pause();
  closeBook(); closePano(); closeFood();
  busy = false; PICKED = {}; VIPSEAT = 0;
  enter1();
}

/* ---------- Back Navigation & Stage Pills ---------- */
function setBack(n) {
  $('backBtn').classList.toggle('on', [2, 3, 4, 5, 8].includes(n));
  $('panoOpen').classList.toggle('on', [3, 4, 5, 8].includes(n));
  const panoSmall = $('panoOpen').querySelector('small');
  if (panoSmall) panoSmall.textContent = n >= 5 ? 'VIP' : n === 3 ? 'block' : 'seat';
  $('foodOpen').classList.toggle('on', [1, 2, 3, 4, 5, 8].includes(n));
}
function goBack() {
  if (busy) return;
  if (STEP === 2) enter1();
  else if (STEP === 3) enter2();
  else if (STEP === 4) {
    $('big').classList.remove('on', 'turn');
    $('dim').classList.remove('on');
    enter3();
  } else if (STEP === 5) {
    if (PICKED.seatId) {
      showStill('s3');
      W = { [PICKED.seatId]: 1 }; TW = { [PICKED.seatId]: 1 }; kick();
      zoomToSeat(PICKED.seatX, PICKED.seatY, 2.2, PICKED.row, PICKED.seat);
      enter4();
    } else enter2();
  } else if (STEP === 8) {
    $('big').classList.remove('on', 'turn');
    $('dim').classList.remove('on');
    VIPSEAT = 0;
    enter5();
  }
}
$('backBtn').addEventListener('click', e => { e.stopPropagation(); goBack(); });

/* ---------- Booking Sheet (Ticket + Integrated Food Corner) ---------- */
let BK = null;
function ticketLabel() {
  if (VIPSEAT && (STEP === 6 || STEP === 8 || (BK && BK.kind === 'vip'))) {
    return 'Skybox 12 · Seat ' + VIPSEAT;
  }
  return PICKED.seat ? `Block ${PICKED.block} · Row ${PICKED.row} · Seat ${PICKED.seat}` : (PICKED.stand ? `${PICKED.stand} · Block ${PICKED.block || ''}` : 'North Stand · seat view');
}

function refreshBookTotals() {
  if (!BK) return;
  const fSub = foodSubtotal();
  const fQty = foodQtyCount();
  const fee = BK.kind === 'vip' ? Math.max(188, Math.round((BK.price + fSub) * 0.05)) : Math.max(20, Math.round((BK.price + fSub) * 0.05));
  const total = BK.price + fSub + fee;
  BK.total = total;
  BK.fee = fee;
  const k = activeKiosk();
  if (fQty > 0) {
    $('bkFoodLine').hidden = false;
    $('bkFoodLabel').textContent = `${fQty} × Food corner (${k.gate})`;
    $('bkFoodPrice').textContent = money(fSub);
    $('bkFoodNote').textContent = `${fQty} Food corner item${fQty > 1 ? 's' : ''} · ${k.name}`;
    $('bkOpenFood').textContent = 'Edit food';
  } else {
    $('bkFoodLine').hidden = true;
    $('bkFoodNote').textContent = 'Add Stadium Food Corner pre-order for quick gate pickup';
    $('bkOpenFood').textContent = 'Browse kiosks';
  }
  $('bkFee').textContent = money(fee);
  $('bkTotal').textContent = money(total);
  $('bkPayTotal').textContent = money(total);
}

function openBook(kind) {
  BK = kind === 'vip'
    ? { kind, price: 3750, label: 'Skybox 12 · Seat ' + VIPSEAT, sub: 'VIP · Level 2 · Sat 12 Dec · 20:00', item: '1 × VIP ticket', key: vipKey(VIPSEAT), art: 'Your view from the box' }
    : { kind, price: PICKED.price, label: `Block ${PICKED.block} · Row ${PICKED.row} · Seat ${PICKED.seat}`, sub: `${PICKED.stand} · ${PICKED.tier} · Sat 12 Dec · 20:00`, item: '1 × Standard ticket', key: seatKey(PICKED.zone, PICKED.block, PICKED.seatId - 1), art: `View from Row ${PICKED.row} · Seat ${PICKED.seat}` };

  $('bkTitle').textContent = BK.label;
  $('bkSub').textContent = BK.sub;
  $('bkItem').textContent = BK.item;
  $('bkPrice').textContent = money(BK.price);
  $('bkArt').textContent = BK.art;
  const bkImg = $('bkImg');
  bkImg.src = kind === 'vip' ? 'assets/v_vip.jpg' : 'assets/v_seat.jpg';
  bkImg.style.cssText = kind === 'vip' ? '' : seatViewStyle(PICKED);
  refreshBookTotals();

  $('bookMain').hidden = false;
  $('bookPay').hidden = false;
  $('bookDone').hidden = true;
  $('book').classList.add('on');
  const inp = $('bookForm').querySelector('input');
  setTimeout(() => inp && inp.focus(), 60);
}
function closeBook() {
  $('book').classList.remove('on');
}
$('bkClose').addEventListener('click', closeBook);
$('bkScrim').addEventListener('click', closeBook);
$('bkOpenFood').addEventListener('click', () => {
  closeBook();
  openFood(true);
});

$('bookForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!BK) return;
  const fd = new FormData(e.target);
  const name = String(fd.get('name') || 'Guest').trim() || 'Guest';
  let ref = 'NA-' + Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X') + '-26';
  const seen = bookedEntry(BK.key);
  const fItems = foodItemsList();
  if (seen) ref = seen.ref;
  else {
    BOOKINGS.push({ key: BK.key, ref, kind: BK.kind, label: BK.label, price: BK.total, name, food: fItems, ts: Date.now() });
    saveBookings();
  }
  if (BK.kind === 'std' && PICKED.seatId) {
    const s = SEATS[PICKED.seatId - 1];
    if (s) { s.free = false; s.booked = true; }
    W = {}; TW = {};
    G[PICKED.seatId] = 1; TG[PICKED.seatId] = 1;
    kick();
  }
  $('doneRef').textContent = ref;
  $('doneSeat').textContent = BK.label;
  $('doneMeta').textContent = BK.sub;
  $('doneName').textContent = name;
  $('donePrice').textContent = money(BK.total);
  const df = $('doneFood');
  if (fItems.length) {
    const k = activeKiosk();
    df.textContent = `Food Corner: ${fItems.map(i => `${i.qty}× ${i.name}`).join(', ')} · ${k.name} (${activeFoodTime})`;
    df.hidden = false;
    FOOD_CART = {};
    saveFoodCart();
    syncFoodBadge();
  } else {
    df.hidden = true;
  }
  $('bookMain').hidden = true;
  $('bookPay').hidden = true;
  $('bookDone').hidden = false;
});
$('doneClose').addEventListener('click', () => {
  const kind = BK ? BK.kind : 'std';
  closeBook();
  $('big').classList.remove('on', 'turn');
  $('dim').classList.remove('on');
  if (kind === 'vip') {
    VIPSEAT = 0;
    enter5();
    hint('That box seat is booked — choose another');
  } else {
    enter3();
    hint('That seat is booked — choose another');
  }
});
$('donePano').addEventListener('click', () => { if (BK) openPano(BK.label, BK.kind === 'vip'); });
$('doneFoodBtn').addEventListener('click', () => { closeBook(); openFood(false); });

/* ---------- Stadium Concourse Food Corner Logic ---------- */
const activeKiosk = () => FOOD_KIOSKS.find(k => k.id === activeKioskId) || FOOD_KIOSKS[0];

function syncDefaultKiosk() {
  if (STEP === 5 || STEP === 6 || STEP === 8) {
    activeKioskId = 'vip';
    return;
  }
  if (typeof PICKED.zone === 'number') {
    const match = FOOD_KIOSKS.find(k => !k.vip && k.standIds[0] === PICKED.zone)
      || FOOD_KIOSKS.find(k => !k.vip && k.standIds.includes(PICKED.zone));
    if (match) activeKioskId = match.id;
  }
}

function syncFoodBadge() {
  const n = foodQtyCount();
  const b = $('foodBadge');
  b.textContent = n;
  b.hidden = n === 0;
}

function updateFoodSeatContext() {
  const ctx = $('foodSeatCtx');
  if (STEP >= 5 && VIPSEAT) {
    ctx.textContent = `VIP Skybox 12 · Seat ${VIPSEAT} · Level 2`;
  } else if (PICKED.seat) {
    ctx.textContent = `${PICKED.stand} · Block ${PICKED.block} · Row ${PICKED.row} · Seat ${PICKED.seat} · Gate ${PICKED.gate}`;
  } else if (PICKED.block) {
    ctx.textContent = `${PICKED.stand} · Block ${PICKED.block} · Gate ${PICKED.gate}`;
  } else if (PICKED.stand) {
    ctx.textContent = `${PICKED.stand} · Gate ${PICKED.gate}`;
  } else {
    ctx.textContent = 'All Stadium Kiosks · Concourse Level';
  }
}

function renderFoodMap() {
  const svg = $('foodMapSvg');
  const z = typeof PICKED.zone === 'number' ? PICKED.zone : CHOSEN_ZONE;
  let html = `
    <rect width="460" height="300" rx="12" fill="#090c11"/>
    <ellipse cx="230" cy="150" rx="196" ry="122" fill="#11161f" stroke="rgba(255,255,255,.12)" stroke-width="1.2"/>
    <ellipse cx="230" cy="150" rx="164" ry="96" fill="#1a1214" stroke="rgba(255,122,18,.22)" stroke-width="1.2"/>
    <ellipse cx="230" cy="150" rx="110" ry="62" fill="#0d1118" stroke="rgba(255,255,255,.16)" stroke-width="1"/>
    <rect x="174" y="114" width="112" height="72" rx="6" fill="#183f22" stroke="rgba(255,255,255,.28)" stroke-width="1"/>
    <line x1="230" y1="114" x2="230" y2="186" stroke="rgba(255,255,255,.28)" stroke-width="1"/>
    <circle cx="230" cy="150" r="14" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1"/>
    <text x="230" y="18" text-anchor="middle" fill="#8a8f99" font-size="9" font-weight="700" letter-spacing="1.8">NORTH CONCOURSE</text>
    <text x="230" y="290" text-anchor="middle" fill="#8a8f99" font-size="9" font-weight="700" letter-spacing="1.8">SOUTH CONCOURSE</text>
  `;

  const standAngles = { 0: 0, 1: 45, 2: 90, 3: 135, 4: 180, 5: 225, 6: 270, 7: 315 };
  const rad = (standAngles[z] * Math.PI) / 180;
  const sx = 230 + Math.cos(rad) * 134, sy = 150 + Math.sin(rad) * 78;
  const ak = activeKiosk();
  html += `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ak.x}" y2="${ak.y}" stroke="#ff7a12" stroke-width="1.6" stroke-dasharray="4 3" opacity=".75"/>`;
  html += `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="5" fill="#ff7a12"/><circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="10" fill="rgba(255,122,18,.25)"/>`;

  FOOD_KIOSKS.forEach(k => {
    const active = k.id === activeKioskId;
    const cls = `fk-pin${active ? ' active' : ''}${k.vip ? ' vip' : ''}`;
    const lx = k.vip ? k.x + 21 : k.x;
    const ly = k.vip ? k.y + 4 : k.id === 'north' ? k.y + 27 : k.id === 'south' ? k.y - 24 : k.y + 28;
    const anchor = k.vip ? 'start' : 'middle';
    html += `
      <g class="${cls}" data-kiosk="${k.id}" tabindex="0" role="button" aria-label="${k.name}, ${k.gate}, ${k.queue}" aria-pressed="${active}">
        <circle class="fk-ring" cx="${k.x}" cy="${k.y}" r="${active ? 16 : 13}"/>
        <circle cx="${k.x}" cy="${k.y}" r="5" fill="${k.vip ? '#d8b27a' : '#ff7a12'}"/>
        <text x="${lx}" y="${ly}" text-anchor="${anchor}" fill="${active ? '#ffffff' : '#aeb4be'}" font-size="10" font-weight="700">${k.gate}</text>
      </g>`;
  });
  svg.innerHTML = html;

  const isNear = ak.standIds.includes(z) || (ak.vip && (STEP === 5 || STEP === 6 || STEP === 8));
  const walkTxt = ak.vip ? 'Level 2 VIP Skybox delivery'
    : isNear ? `2 min walk from ${ZN[z]}${PICKED.block ? ' · Block ' + PICKED.block : ''}`
      : `5–7 min walk from ${ZN[z]}`;
  $('fkKioskInfo').innerHTML = `
    <div class="fk-kiosk-top">
      <strong>${ak.name} (${ak.gate})</strong>
      <span class="fk-kiosk-badge">${ak.badge} · ${ak.queue}</span>
    </div>
    <div class="fk-kiosk-meta">${walkTxt} — ${ak.blurb}</div>
  `;
}

function renderFoodMenu() {
  const list = $('foodList');
  const items = FOOD_MENU
    .filter(it => activeFoodCat === 'all' || it.cat === activeFoodCat)
    .slice()
    .sort((a, b) => (a.kiosk === activeKioskId ? 0 : 1) - (b.kiosk === activeKioskId ? 0 : 1));

  list.innerHTML = items.map(it => {
    const q = FOOD_CART[it.id] || 0;
    const kioskObj = FOOD_KIOSKS.find(k => k.id === it.kiosk);
    const isHere = it.kiosk === activeKioskId;
    return `
      <div class="food-item${q ? ' in-cart' : ''}" data-fid="${it.id}">
        <div class="food-icon">${foodIconSvg(it.icon)}</div>
        <div class="food-info">
          <div class="food-info-top">
            <strong>${it.name}</strong>
            <span class="food-tag${it.cat === 'vip' ? ' vip' : ''}">${kioskObj.gate}${isHere ? ' · Here' : ''}</span>
            <span class="food-tag">${it.prep}</span>
          </div>
          <p>${it.desc}</p>
          <span class="food-price">${money(it.price)}</span>
        </div>
        <div class="food-qty">
          <button type="button" data-act="dec" aria-label="Remove one ${it.name}">−</button>
          <span>${q}</span>
          <button type="button" data-act="inc" aria-label="Add ${it.name}">+</button>
        </div>
      </div>`;
  }).join('');
  updateFoodSummary();
}

let foodReturnToBook = false;
function updateFoodSummary() {
  const n = foodQtyCount();
  const sub = foodSubtotal();
  const k = activeKiosk();
  $('foodSummary').textContent = `${n} item${n === 1 ? '' : 's'} · ${k.name} (${activeFoodTime})`;
  $('foodTotal').textContent = money(sub);
  $('foodClear').hidden = n === 0;
  const act = $('foodAction');
  act.disabled = n === 0;
  if (n === 0) act.textContent = 'Select items';
  else if (foodReturnToBook) act.textContent = `Add to ticket checkout · ${money(sub)}`;
  else act.textContent = `Reserve food pass · ${money(sub)}`;
}

function openFood(fromBook) {
  foodReturnToBook = Boolean(fromBook && BK);
  syncDefaultKiosk();
  updateFoodSeatContext();
  $('foodBody').hidden = false;
  $('foodDone').hidden = true;
  renderFoodMap();
  renderFoodMenu();
  $('food').classList.add('on');
}
function closeFood() {
  $('food').classList.remove('on');
  if (foodReturnToBook && BK) {
    refreshBookTotals();
    $('book').classList.add('on');
  }
  foodReturnToBook = false;
}
$('foodOpen').addEventListener('click', e => { e.stopPropagation(); openFood(false); });
$('foodClose').addEventListener('click', closeFood);
$('foodScrim').addEventListener('click', closeFood);
$('foodMapSvg').addEventListener('click', e => {
  const pin = e.target.closest('[data-kiosk]');
  if (!pin) return;
  activeKioskId = pin.dataset.kiosk;
  renderFoodMap();
  renderFoodMenu();
});
$('foodMapSvg').addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const pin = e.target.closest('[data-kiosk]');
  if (!pin) return;
  e.preventDefault();
  activeKioskId = pin.dataset.kiosk;
  renderFoodMap();
  renderFoodMenu();
});
$('fkTimePills').addEventListener('click', e => {
  const b = e.target.closest('.fk-pill');
  if (!b) return;
  activeFoodTime = b.dataset.time;
  $('fkTimePills').querySelectorAll('.fk-pill').forEach(p => p.classList.toggle('on', p === b));
  updateFoodSummary();
});
$('foodTabs').addEventListener('click', e => {
  const b = e.target.closest('.food-tab');
  if (!b) return;
  activeFoodCat = b.dataset.cat;
  $('foodTabs').querySelectorAll('.food-tab').forEach(t => t.classList.toggle('on', t === b));
  renderFoodMenu();
});
$('foodList').addEventListener('click', e => {
  const btn = e.target.closest('button[data-act]');
  const row = e.target.closest('.food-item[data-fid]');
  if (!btn || !row) return;
  const id = row.dataset.fid;
  const curQ = FOOD_CART[id] || 0;
  const nextQ = btn.dataset.act === 'inc' ? Math.min(9, curQ + 1) : Math.max(0, curQ - 1);
  if (nextQ === 0) delete FOOD_CART[id];
  else FOOD_CART[id] = nextQ;
  saveFoodCart();
  syncFoodBadge();
  renderFoodMenu();
});
$('foodClear').addEventListener('click', () => {
  FOOD_CART = {};
  saveFoodCart();
  syncFoodBadge();
  renderFoodMenu();
});
$('foodAction').addEventListener('click', () => {
  if (foodQtyCount() === 0) return;
  if (foodReturnToBook) { closeFood(); return; }
  const items = foodItemsList();
  const k = activeKiosk();
  const ref = 'FC-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  $('foodDoneRef').textContent = ref;
  $('foodDoneKiosk').textContent = `${k.name} · ${k.gate}`;
  const seatSummary = STEP >= 5 && VIPSEAT ? `Skybox 12 Seat ${VIPSEAT}`
    : PICKED.seat ? `${PICKED.stand} · Block ${PICKED.block} · Row ${PICKED.row} Seat ${PICKED.seat}`
      : (PICKED.stand || 'General Admission');
  $('foodDoneMeta').textContent = `${activeFoodTime} · ${seatSummary}`;
  $('foodDoneItems').innerHTML = items.map(i => `<div><span>${i.qty} × ${i.name}</span><b>${money(i.price * i.qty)}</b></div>`).join('');
  $('foodDoneTotal').textContent = money(foodSubtotal());
  $('foodBody').hidden = true;
  $('foodDone').hidden = false;
});
$('foodEditBtn').addEventListener('click', () => {
  $('foodBody').hidden = false;
  $('foodDone').hidden = true;
});
$('foodBackBtn').addEventListener('click', closeFood);

syncFoodBadge();

/* ---------- 360° HD Photorealistic CGI Panorama (WebGL GPU Equirectangular Shader + 2D Fallback) ---------- */
let panoOn = false, panoYaw = 180, panoPitch = -6, panoZoom = 1, panoVel = 0;
let panoDrag = false, panoLX = 0, panoLY = 0, panoFrame = 0, panoDirty = true, panoLast = 0;
let panoKind = 'std';
const PSRC_IMG = { std: null, vip: null };
const PSRC_DATA = { std: null, vip: null };
const pv = $('panoView'), pcv = $('panoCv');

// Setup WebGL shader once for smooth bilinear HD spherical projection of v_seat.jpg & v_vip.jpg
let pgl = null, pglProg = null, pglTex = { std: null, vip: null }, pglLoc = {};
try {
  pgl = pcv.getContext('webgl', { alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (pgl) {
    const vsSrc = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.0,1.0); }`;
    const fsSrc = `
      precision highp float;
      uniform sampler2D uTex;
      uniform vec2 uRes;
      uniform float uYaw;
      uniform float uPitch;
      uniform float uFov;
      void main() {
        vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / (0.5 * uRes.x);
        float asp = uRes.x / max(1.0, uRes.y);
        float f = 1.0 / tan(radians(uFov) * 0.5);
        float x = (gl_FragCoord.x - 0.5 * uRes.x) / (0.5 * uRes.x * f);
        float y = (0.5 * uRes.y - gl_FragCoord.y) / (0.5 * uRes.x * f);
        float yaw = radians(uYaw);
        float pitch = radians(uPitch);
        float a = mod((yaw + atan(x, 1.0)) / 6.28318530718, 1.0);
        if (a < 0.0) a += 1.0;
        float rXZ = sqrt(1.0 + x * x);
        float b = pitch + atan(y, rXZ);
        float v = clamp(0.5 + b / radians(170.0), 0.002, 0.998);
        gl_FragColor = texture2D(uTex, vec2(a, v));
      }
    `;
    const mkS = (type, src) => {
      const sh = pgl.createShader(type);
      pgl.shaderSource(sh, src);
      pgl.compileShader(sh);
      return sh;
    };
    pglProg = pgl.createProgram();
    pgl.attachShader(pglProg, mkS(pgl.VERTEX_SHADER, vsSrc));
    pgl.attachShader(pglProg, mkS(pgl.FRAGMENT_SHADER, fsSrc));
    pgl.linkProgram(pglProg);
    pgl.useProgram(pglProg);
    const buf = pgl.createBuffer();
    pgl.bindBuffer(pgl.ARRAY_BUFFER, buf);
    pgl.bufferData(pgl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), pgl.STATIC_DRAW);
    const locP = pgl.getAttribLocation(pglProg, 'p');
    pgl.enableVertexAttribArray(locP);
    pgl.vertexAttribPointer(locP, 2, pgl.FLOAT, false, 0, 0);
    pglLoc = {
      res: pgl.getUniformLocation(pglProg, 'uRes'),
      yaw: pgl.getUniformLocation(pglProg, 'uYaw'),
      pitch: pgl.getUniformLocation(pglProg, 'uPitch'),
      fov: pgl.getUniformLocation(pglProg, 'uFov'),
      tex: pgl.getUniformLocation(pglProg, 'uTex'),
    };
  }
} catch (e) {
  pgl = null;
}

const pctx2d = pgl ? null : pcv.getContext('2d');
let panoImgData2d = null;

function uploadGlSeamTexture(kind, im) {
  const w = im.naturalWidth, h = im.naturalHeight;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, w, h), p = d.data;
  const band = 48;
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < band; i++) {
      const a = 1 - i / band;
      const A = (y * w + i) * 4, B = (y * w + (w - band + i)) * 4;
      for (let k = 0; k < 3; k++) {
        const v = p[A + k] * (1 - a * .5) + p[B + k] * (a * .5);
        p[A + k] = v; p[B + k] = v;
      }
    }
  }
  if (pgl) {
    x.putImageData(d, 0, 0);
    const tex = pgl.createTexture();
    pgl.bindTexture(pgl.TEXTURE_2D, tex);
    pgl.pixelStorei(pgl.UNPACK_FLIP_Y_WEBGL, false);
    // WebGL 1 requires CLAMP_TO_EDGE on non-power-of-two textures (otherwise texture2D returns black);
    // seamless 48px edge blend + shader mod(a, 1.0) handles 360° horizontal wrap cleanly at native resolution.
    pgl.texParameteri(pgl.TEXTURE_2D, pgl.TEXTURE_WRAP_S, pgl.CLAMP_TO_EDGE);
    pgl.texParameteri(pgl.TEXTURE_2D, pgl.TEXTURE_WRAP_T, pgl.CLAMP_TO_EDGE);
    pgl.texParameteri(pgl.TEXTURE_2D, pgl.TEXTURE_MIN_FILTER, pgl.LINEAR);
    pgl.texParameteri(pgl.TEXTURE_2D, pgl.TEXTURE_MAG_FILTER, pgl.LINEAR);
    pgl.texImage2D(pgl.TEXTURE_2D, 0, pgl.RGBA, pgl.RGBA, pgl.UNSIGNED_BYTE, c);
    pglTex[kind] = tex;
  } else {
    PSRC_DATA[kind] = { w, h, data: p };
  }
}

function loadPanoSrc(kind) {
  if (PSRC_IMG[kind]) return;
  const srcFile = kind === 'vip' ? 'assets/v_vip.jpg' : 'assets/v_seat.jpg';
  const im = new Image();
  im.onload = () => {
    PSRC_IMG[kind] = im;
    uploadGlSeamTexture(kind, im);
    panoDirty = true;
    renderPano();
  };
  im.src = srcFile;
}

function sizePano() {
  const r = pv.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (pgl) {
    pcv.width = Math.max(480, Math.round(r.width * dpr));
    pcv.height = Math.max(300, Math.round(r.height * dpr));
    pgl.viewport(0, 0, pcv.width, pcv.height);
  } else {
    const s = Math.min(1, Math.sqrt(800000 / Math.max(1, r.width * r.height)));
    pcv.width = Math.max(480, Math.round(r.width * s));
    pcv.height = Math.max(300, Math.round(r.height * s));
    panoImgData2d = pctx2d.createImageData(pcv.width, pcv.height);
  }
  panoDirty = true;
}

const panoZoomFov = () => Math.max(48, Math.min(126, 102 / panoZoom));

function renderPano() {
  const W = pcv.width, H = pcv.height;
  if (pgl) {
    const tex = pglTex[panoKind];
    if (tex) {
      pgl.useProgram(pglProg);
      pgl.activeTexture(pgl.TEXTURE0);
      pgl.bindTexture(pgl.TEXTURE_2D, tex);
      pgl.uniform1i(pglLoc.tex, 0);
      pgl.uniform2f(pglLoc.res, W, H);
      pgl.uniform1f(pglLoc.yaw, panoYaw);
      pgl.uniform1f(pglLoc.pitch, panoPitch);
      pgl.uniform1f(pglLoc.fov, panoZoomFov());
      pgl.drawArrays(pgl.TRIANGLE_STRIP, 0, 4);
    } else {
      pgl.clearColor(0, 0, 0, 0);
      pgl.clear(pgl.COLOR_BUFFER_BIT);
    }
  } else {
    const srcObj = PSRC_DATA[panoKind];
    if (!srcObj || !panoImgData2d) return;
    const f = (W / 2) / Math.tan(panoZoomFov() * Math.PI / 360);
    const dst = panoImgData2d.data;
    const src = srcObj.data, SW = srcObj.w, SH = srcObj.h;
    const u = new Int32Array(W), v = new Int32Array(H);
    const yawR = panoYaw * Math.PI / 180;
    for (let x = 0; x < W; x++) {
      let a = (yawR + Math.atan((x - W / 2) / f)) / (2 * Math.PI) % 1;
      if (a < 0) a += 1;
      u[x] = Math.min(SW - 1, (a * SW) | 0);
    }
    const span = 170;
    const pitchR = panoPitch * Math.PI / 180;
    for (let y = 0; y < H; y++) {
      const b = pitchR + Math.atan((y - H / 2) / f);
      const t = .5 + b / (span * Math.PI / 180);
      v[y] = Math.max(0, Math.min(SH - 1, Math.round(t * (SH - 1))));
    }
    let di = 0;
    for (let y = 0; y < H; y++) {
      const row = v[y];
      for (let x = 0; x < W; x++) {
        const si = (row * SW + u[x]) * 4;
        dst[di++] = src[si]; dst[di++] = src[si + 1]; dst[di++] = src[si + 2]; dst[di++] = 255;
      }
    }
    pctx2d.putImageData(panoImgData2d, 0, 0);
  }
  const deg = ((-panoYaw % 360) + 360) % 360;
  const dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
  $('panoDir').textContent = dir + ' · ' + Math.round(deg) + '°';
}

function panoLoop() {
  if (!panoOn) return;
  if (!panoDrag) {
    if (Math.abs(panoVel) > .001) { panoYaw += panoVel; panoVel *= .93; panoDirty = true; }
    else { panoYaw += .045; panoDirty = true; }
  }
  const now = performance.now();
  if (panoDirty && (now - panoLast > (pgl ? 16 : 55))) { panoDirty = false; panoLast = now; renderPano(); }
  panoFrame = requestAnimationFrame(panoLoop);
}

function initialPanoPose(isVip) {
  if (isVip) return { yaw: 180, pitch: 4, zoom: 1.05 };
  const standYaw = typeof PICKED.zone === 'number' ? (ZANGLE[PICKED.zone] || 0) : 0;
  const seatOffset = PICKED.seat ? (Number(PICKED.seat) - 9) * 2.8 : 0;
  const rowIdx = PICKED.row ? Math.max(0, Math.min(16, PICKED.row.charCodeAt(0) - 65)) : 8;
  const tierIdx = typeof PICKED.tierIdx === 'number' ? PICKED.tierIdx : 1;
  return {
    yaw: 180 + standYaw * 0.25 + seatOffset,
    pitch: 2 + (rowIdx / 16) * 8 + tierIdx * 2.5,
    zoom: 1.24 - (rowIdx / 16) * 0.28 - tierIdx * 0.06,
  };
}

function openPano(label, isVip) {
  panoKind = isVip ? 'vip' : 'std';
  $('panoTag').textContent = isVip ? '360° VIP skybox view' : '360° seat view';
  $('panoBg').style.backgroundImage = `url(assets/${isVip ? 'v_vip.jpg' : 'v_seat.jpg'})`;
  $('panoSeat').textContent = label || ticketLabel();
  $('pano').classList.add('on');
  $('pano').setAttribute('aria-hidden', 'false');
  panoOn = true;
  const pose = initialPanoPose(isVip);
  panoYaw = pose.yaw; panoPitch = pose.pitch; panoZoom = pose.zoom; panoVel = 0;
  sizePano();
  loadPanoSrc(panoKind);
  renderPano();
  cancelAnimationFrame(panoFrame);
  panoFrame = requestAnimationFrame(panoLoop);
}
function closePano() {
  panoOn = false;
  cancelAnimationFrame(panoFrame);
  $('pano').classList.remove('on');
  $('pano').setAttribute('aria-hidden', 'true');
}
pv.addEventListener('pointerdown', e => {
  panoDrag = true; pv.setPointerCapture(e.pointerId);
  panoLX = e.clientX; panoLY = e.clientY; panoVel = 0;
});
pv.addEventListener('pointermove', e => {
  if (!panoDrag) return;
  const dx = e.clientX - panoLX, dy = e.clientY - panoLY;
  panoLX = e.clientX; panoLY = e.clientY;
  const f = (pv.clientWidth / 2) / Math.tan(panoZoomFov() * Math.PI / 360);
  panoYaw -= Math.atan(dx / f) * 180 / Math.PI;
  panoPitch = Math.max(-28, Math.min(28, panoPitch - Math.atan(dy / f) * 180 / Math.PI));
  panoVel = -Math.atan(dx / f) * 180 / Math.PI * .55;
  panoDirty = true;
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => pv.addEventListener(t, () => { panoDrag = false; }));
pv.addEventListener('wheel', e => {
  e.preventDefault();
  panoZoom = Math.max(.72, Math.min(2, panoZoom * (1 - e.deltaY * .0012)));
  panoDirty = true;
}, { passive: false });
pv.addEventListener('dblclick', () => {
  const pose = initialPanoPose(panoKind === 'vip');
  panoYaw = pose.yaw; panoPitch = pose.pitch; panoZoom = pose.zoom; panoVel = 0; panoDirty = true;
});
document.querySelectorAll('.pano-ctrl button').forEach(b => b.addEventListener('click', () => {
  const z = +b.dataset.z;
  if (z === 0) {
    const pose = initialPanoPose(panoKind === 'vip');
    panoYaw = pose.yaw; panoPitch = pose.pitch; panoZoom = pose.zoom; panoVel = 0;
  } else panoZoom = Math.max(.72, Math.min(2, panoZoom * (z > 0 ? 1.18 : .85)));
  panoDirty = true;
}));
addEventListener('resize', () => { if (panoOn) { sizePano(); renderPano(); } });
$('panoClose').addEventListener('click', closePano);
$('panoOpen').addEventListener('click', () => openPano(ticketLabel(), STEP >= 5 || (BK && BK.kind === 'vip')));

/* ---------- Boot ---------- */
const PHONE = matchMedia('(pointer: coarse)').matches;
loadAll().then(() => {
  $('pct').textContent = 100;
  setTimeout(() => {
    $('loader').classList.add('out');
    $('load').classList.add('off');
    enter1();
  }, 150);
});
