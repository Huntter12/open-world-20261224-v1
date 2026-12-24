// Sunfall Vale world data: one hand-placed valley, 3600 x 2600 paces.
// Port Lumen and its lighthouse in the south-west, Bramblewood pines in the
// north-west, snowcap peaks and Crystal Falls in the north, the red terraces
// of Mesa Roja in the north-east, Mirror Lake and its long bridge in the
// south-east, and the Lantern Festival grounds in the meadow between them.
// Terrain is pre-rendered once to an offscreen canvas; the road graph below
// drives the dotted route the courier follows.

export const WORLD_W = 3600;
export const WORLD_H = 2600;

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LANDMARKS = [
  { id: 'town', name: 'Port Lumen', x: 780, y: 1920, icon: 'house' },
  { id: 'lighthouse', name: 'Sunspire Lighthouse', x: 345, y: 2110, icon: 'lighthouse' },
  { id: 'harbor', name: 'Lumen Harbor', x: 700, y: 2260, icon: 'anchor' },
  { id: 'forest', name: 'Bramblewood', x: 720, y: 640, icon: 'pine' },
  { id: 'windmill', name: 'Old Windmill', x: 1640, y: 1120, icon: 'windmill' },
  { id: 'festival', name: 'Lantern Festival', x: 2080, y: 1760, icon: 'lantern' },
  { id: 'lake', name: 'Mirror Lake', x: 2900, y: 1980, icon: 'wave' },
  { id: 'shrine', name: 'Lake Shrine', x: 2900, y: 1860, icon: 'bell' },
  { id: 'mesa', name: 'Mesa Roja Lookout', x: 2980, y: 620, icon: 'mesa' },
  { id: 'falls', name: 'Crystal Falls', x: 1470, y: 560, icon: 'falls' },
  { id: 'peaks', name: 'Snowcap Peaks', x: 1960, y: 300, icon: 'peak' },
];

// Road graph nodes; edges are the roads and paths drawn on the terrain.
export const ROAD_NODES = [
  [780, 1920], [560, 2020], [380, 2090], [700, 2180], [980, 1830],
  [1260, 1680], [1560, 1560], [1860, 1680], [2080, 1760], [2330, 1860],
  [2560, 1900], [2900, 1900], [3260, 1900], [1640, 1240], [1640, 1120],
  [1330, 1060], [1030, 880], [760, 700], [720, 640], [1960, 1280],
  [2260, 1060], [2580, 840], [2860, 700], [2980, 640], [1470, 760],
  [1470, 600], [3260, 1500], [3260, 1120], [1100, 2050], [2080, 2050],
  [2560, 2260], [2900, 2400],
];
export const ROAD_EDGES = [
  [0, 1], [1, 2], [0, 3], [0, 4], [4, 5], [5, 6], [6, 7], [7, 8],
  [8, 9], [9, 10], [10, 11], [11, 12], [6, 13], [13, 14], [13, 15],
  [15, 16], [16, 17], [17, 18], [6, 19], [19, 20], [20, 21], [21, 22],
  [22, 23], [15, 24], [24, 25], [12, 26], [26, 27], [27, 22],
  [28, 29], [29, 8], [29, 30], [30, 31], [8, 29],
];

export function routeBetween(ax, ay, bx, by) {
  const nearest = (x, y) => {
    let best = 0, bd = Infinity;
    ROAD_NODES.forEach((n, i) => {
      const d = (n[0] - x) ** 2 + (n[1] - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  };
  const start = nearest(ax, ay), goal = nearest(bx, by);
  const dist = new Array(ROAD_NODES.length).fill(Infinity);
  const prev = new Array(ROAD_NODES.length).fill(-1);
  const done = new Set();
  dist[start] = 0;
  const adj = ROAD_NODES.map(() => []);
  for (const [u, v] of ROAD_EDGES) {
    const w = Math.hypot(ROAD_NODES[u][0] - ROAD_NODES[v][0], ROAD_NODES[u][1] - ROAD_NODES[v][1]);
    adj[u].push([v, w]); adj[v].push([u, w]);
  }
  while (done.size < ROAD_NODES.length) {
    let u = -1, bd = Infinity;
    for (let i = 0; i < dist.length; i++) if (!done.has(i) && dist[i] < bd) { bd = dist[i]; u = i; }
    if (u < 0) break;
    done.add(u);
    if (u === goal) break;
    for (const [v, w] of adj[u]) {
      if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
    }
  }
  const path = [];
  let cur = goal;
  while (cur >= 0) { path.unshift(ROAD_NODES[cur]); if (cur === start) break; cur = prev[cur]; }
  return [[ax, ay], ...path, [bx, by]];
}

export const HOUSES = [
  { x: 600, y: 1780, w: 150, h: 110, roof: '#c85a3a', wall: '#fdf3d8', sign: 'Bakery' },
  { x: 810, y: 1760, w: 140, h: 104, roof: '#2e8b8b', wall: '#fff7e0', sign: 'Market' },
  { x: 1010, y: 1790, w: 132, h: 100, roof: '#d9a441', wall: '#fdeed3', sign: 'Inn' },
  { x: 620, y: 1990, w: 138, h: 102, roof: '#2e8b8b', wall: '#fff3da', sign: 'Post' },
  { x: 960, y: 2000, w: 146, h: 108, roof: '#c85a3a', wall: '#fdf0d2', sign: 'Smith' },
  { x: 1120, y: 1920, w: 120, h: 94, roof: '#7a9e43', wall: '#fff7e0', sign: 'Herbs' },
  { x: 1960, y: 1560, w: 126, h: 96, roof: '#c85a3a', wall: '#fdf3d8', sign: 'Tea Stall' },
  { x: 2230, y: 1610, w: 118, h: 92, roof: '#d9a441', wall: '#fff7e0', sign: 'Kites' },
  { x: 3180, y: 2240, w: 128, h: 98, roof: '#2e8b8b', wall: '#fdeed3', sign: 'Ferry House' },
];

export const NPC_DEFS = [
  { id: 'mira', name: 'Mira the Postmistress', x: 880, y: 1900, home: [880, 1900], r: 130, coat: '#c85a3a', hat: '#f2c14e', skin: '#8a5a3b',
    lines: ['Morning, courier! The vale runs on lanterns and letters.', 'Port Lumen to Mesa Roja is a fine drive when the road is dry.', 'Mind the sunpetals in Bramblewood — they glow at noon.'] },
  { id: 'bram', name: 'Keeper Bram', x: 430, y: 2050, home: [430, 2050], r: 90, coat: '#2e6f8e', hat: '#fdf3d8', skin: '#c98d64',
    lines: ['Sunspire has burned every night for ninety years.', 'From the top you can see Mirror Lake flash like a coin.', 'Gulls steal my sandwiches. Every single day.'] },
  { id: 'ana', name: 'Lookout Ana', x: 2910, y: 700, home: [2910, 700], r: 110, coat: '#7a9e43', hat: '#c85a3a', skin: '#6e4630',
    lines: ['Mesa Roja sees every road in the vale at once.', 'The cart track down is steep. Brake before the bend!', 'Cactus flowers only open for couriers. Probably.'] },
  { id: 'podo', name: 'Podo the Fisher', x: 2620, y: 2240, home: [2620, 2240], r: 140, coat: '#d9a441', hat: '#2e8b8b', skin: '#a06a42',
    lines: ['Mirror Lake is so still the fish check their reflections.', 'Lantern shards wash up on the shore after windy nights.', 'The bridge to the shrine took one summer and forty cakes.'] },
  { id: 'wren', name: 'Wren of Bramblewood', x: 820, y: 760, home: [820, 760], r: 160, coat: '#4a7c59', hat: '#7a4a2b', skin: '#e0aa7e',
    lines: ['The pines hum when the wind comes off the peaks.', 'Sunpetals grow where the light pools between the trees.', 'I once raced a deer to the falls. The deer won.'] },
  { id: 'tomas', name: 'Miller Tomas', x: 1730, y: 1210, home: [1730, 1210], r: 120, coat: '#8e5aa8', hat: '#f2c14e', skin: '#c98d64',
    lines: ['The old windmill grinds festival flour and gossip alike.', 'Ring my bell if you pass — it keeps the pigeons honest.', 'Wheat, wind, and a good road. That is the whole recipe.'] },
  { id: 'suki', name: 'Suki the Lanternwright', x: 2010, y: 1840, home: [2010, 1840], r: 150, coat: '#e07a5f', hat: '#2e6f8e', skin: '#e8b88a',
    lines: ['Every lantern here carries a wish somebody mailed in.', 'The Grand Lantern only lights for a courier who crossed the vale.', 'Paper, bamboo, patience. That is lanternwrighting.'] },
  { id: 'jorin', name: 'Jorin the Cartwright', x: 1040, y: 2130, home: [1040, 2130], r: 110, coat: '#5a7a8e', hat: '#8a5a3b', skin: '#8a5a3b',
    lines: ['That sun-cart will cross the whole vale on one charge of sunshine.', 'Press E to hop in. Mind the bridge rails, eh?', 'Turbo coil, if you earn one, makes her sing.'] },
];

export const COIN_SPOTS = (() => {
  const rnd = mulberry(20261224);
  const spots = [];
  const anchors = [[780, 1920], [2080, 1760], [720, 640], [2980, 640], [2900, 1980], [1640, 1120], [1470, 600], [345, 2110]];
  for (const [ax, ay] of anchors) {
    for (let i = 0; i < 5; i++) {
      const a = rnd() * Math.PI * 2, d = 120 + rnd() * 340;
      const x = Math.max(80, Math.min(WORLD_W - 80, ax + Math.cos(a) * d));
      const y = Math.max(80, Math.min(WORLD_H - 80, ay + Math.sin(a) * d));
      if (!inWater(x, y)) spots.push({ x, y, taken: false });
    }
  }
  return spots;
})();

export const PETAL_SPOTS = [
  [560, 520], [700, 430], [880, 560], [640, 820], [920, 840], [470, 700], [1010, 660],
].map(([x, y]) => ({ x, y, taken: false }));

export const SHARD_SPOTS = [
  [2440, 1760], [2480, 2240], [2780, 2360], [3120, 2340], [3380, 2200],
  [3360, 1760], [3160, 1620], [2680, 1620], [2900, 1780],
].map(([x, y]) => ({ x, y, taken: false }));

export const BELLS = [
  { id: 'windmill', name: 'Windmill Bell', x: 1560, y: 1180, rung: false },
  { id: 'festival', name: 'Festival Bell', x: 2180, y: 1680, rung: false },
  { id: 'shrine', name: 'Shrine Bell', x: 2900, y: 1810, rung: false },
];

// Water test shared by movement, decor placement and splashes.
export function inWater(x, y) {
  const lake = ((x - 2900) / 540) ** 2 + ((y - 1980) / 350) ** 2 < 1;
  const sea = y > 2320 && x < 1250 || (x < 240 && y > 1980);
  const onBridge = Math.abs(y - 1900) < 46 && x > 2340 && x < 3360;
  const onIsland = ((x - 2900) / 150) ** 2 + ((y - 1860) / 110) ** 2 < 1;
  const onDock = Math.abs(x - 700) < 60 && y > 2140 && y < 2400;
  if (onBridge || onIsland || onDock) return false;
  return lake || sea;
}

function blob(ctx, rnd, cx, cy, rx, ry, color, n = 26) {
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 0.82;
    const x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
    const r = (0.28 + rnd() * 0.3) * Math.min(rx, ry);
    ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, rnd() * 3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.beginPath(); ctx.ellipse(cx, cy, rx * 0.86, ry * 0.86, 0, 0, Math.PI * 2); ctx.fill();
}

export function renderTerrain() {
  const c = document.createElement('canvas');
  c.width = WORLD_W; c.height = WORLD_H;
  const ctx = c.getContext('2d');
  const rnd = mulberry(987654);
  // Meadow base with warm patchwork fields.
  const base = ctx.createLinearGradient(0, 0, WORLD_W, WORLD_H);
  base.addColorStop(0, '#a8c95e'); base.addColorStop(0.5, '#b9d36b'); base.addColorStop(1, '#9fc45c');
  ctx.fillStyle = base; ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  const fieldColors = ['#c9d96e', '#a3c65a', '#d8de7a', '#93ba52', '#e3d98a'];
  for (let i = 0; i < 46; i++) {
    blob(ctx, rnd, 300 + rnd() * 3000, 300 + rnd() * 2000, 200 + rnd() * 320, 130 + rnd() * 200,
      fieldColors[i % fieldColors.length], 10);
  }
  // Biomes.
  blob(ctx, rnd, 720, 640, 620, 520, '#6f9e4a', 40);            // Bramblewood floor
  blob(ctx, rnd, 2980, 620, 640, 540, '#e0a05c', 40);           // Mesa Roja sand
  blob(ctx, rnd, 2980, 620, 430, 350, '#d98d4e', 30);
  blob(ctx, rnd, 1900, 240, 900, 330, '#cfd8c8', 34);           // snowcap skirts
  blob(ctx, rnd, 2080, 1780, 430, 300, '#c4d977', 24);          // festival lawn
  blob(ctx, rnd, 800, 1960, 520, 380, '#d9c184', 26);           // town earth
  // River from Crystal Falls to Mirror Lake.
  ctx.strokeStyle = '#57b8c9'; ctx.lineCap = 'round';
  ctx.lineWidth = 54;
  ctx.beginPath(); ctx.moveTo(1470, 620);
  ctx.bezierCurveTo(1600, 980, 2050, 1150, 2380, 1420);
  ctx.bezierCurveTo(2560, 1560, 2680, 1640, 2760, 1700); ctx.stroke();
  ctx.strokeStyle = '#7fd0dc'; ctx.lineWidth = 30;
  ctx.beginPath(); ctx.moveTo(1470, 620);
  ctx.bezierCurveTo(1600, 980, 2050, 1150, 2380, 1420);
  ctx.bezierCurveTo(2560, 1560, 2680, 1640, 2760, 1700); ctx.stroke();
  // Mirror Lake and the sea.
  blob(ctx, rnd, 2900, 1980, 590, 395, '#e8d29a', 22);
  const lakeGrad = ctx.createRadialGradient(2900, 1900, 80, 2900, 1980, 560);
  lakeGrad.addColorStop(0, '#8fd8e2'); lakeGrad.addColorStop(0.7, '#4fb3c9'); lakeGrad.addColorStop(1, '#3798b5');
  ctx.fillStyle = lakeGrad;
  ctx.beginPath(); ctx.ellipse(2900, 1980, 540, 350, 0, 0, Math.PI * 2); ctx.fill();
  const seaGrad = ctx.createLinearGradient(0, 2050, 0, WORLD_H);
  seaGrad.addColorStop(0, '#5fc0cf'); seaGrad.addColorStop(1, '#2e8fae');
  ctx.fillStyle = seaGrad;
  ctx.beginPath();
  ctx.moveTo(0, 2020); ctx.bezierCurveTo(180, 2180, 420, 2260, 760, 2310);
  ctx.bezierCurveTo(980, 2340, 1150, 2380, 1280, 2440);
  ctx.lineTo(1280, WORLD_H); ctx.lineTo(0, WORLD_H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,250,230,0.85)'; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(0, 2020);
  ctx.bezierCurveTo(180, 2180, 420, 2260, 760, 2310);
  ctx.bezierCurveTo(980, 2340, 1150, 2380, 1280, 2440); ctx.stroke();
  // Sparkle flecks on water.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 260; i++) {
    const x = 2380 + rnd() * 1040, y = 1650 + rnd() * 660;
    if (((x - 2900) / 520) ** 2 + ((y - 1980) / 330) ** 2 < 1) ctx.fillRect(x, y, 14 + rnd() * 22, 3);
    const sx = rnd() * 1150, sy = 2220 + rnd() * 340;
    ctx.fillRect(sx, sy, 14 + rnd() * 22, 3);
  }
  // Mesa terraces.
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(160,84,44,0.55)' : 'rgba(255,205,150,0.5)';
    ctx.lineWidth = 16;
    ctx.beginPath(); ctx.ellipse(3050, 560, 480 - i * 78, 360 - i * 58, 0.2, 0, Math.PI * 2); ctx.stroke();
  }
  // Roads: sandy ribbon with a darker edge and pale centre dashes.
  const drawRoad = (width, style, dash) => {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.setLineDash(dash || []);
    for (const [u, v] of ROAD_EDGES) {
      if (u === 10 && v === 11 || u === 11 && v === 12) continue; // bridge drawn later
      ctx.beginPath();
      ctx.moveTo(ROAD_NODES[u][0], ROAD_NODES[u][1]);
      ctx.lineTo(ROAD_NODES[v][0], ROAD_NODES[v][1]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  };
  drawRoad(58, '#b98d54');
  drawRoad(46, '#e6c98c');
  drawRoad(5, 'rgba(255,248,225,0.8)', [26, 30]);
  // Town plaza.
  ctx.fillStyle = '#ecd3a0';
  ctx.beginPath(); ctx.ellipse(800, 1920, 210, 130, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.ellipse(800, 1920, 210, 130, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(800, 1920, 120, 70, 0, 0, Math.PI * 2); ctx.stroke();
  // Harbor dock.
  ctx.fillStyle = '#9a6b42'; ctx.fillRect(652, 2140, 96, 270);
  ctx.fillStyle = '#b3804f';
  for (let y = 2152; y < 2400; y += 26) ctx.fillRect(652, y, 96, 12);
  // Lake island and bridge.
  blob(ctx, rnd, 2900, 1860, 165, 120, '#a8c95e', 14);
  ctx.fillStyle = '#9a6b42'; ctx.fillRect(2340, 1856, 1020, 88);
  ctx.fillStyle = '#b3804f';
  for (let x = 2352; x < 3350; x += 34) ctx.fillRect(x, 1856, 18, 88);
  ctx.fillStyle = '#7d5433';
  ctx.fillRect(2340, 1850, 1020, 10); ctx.fillRect(2340, 1940, 1020, 10);
  // Flower meadows and grass flecks.
  const flowerColors = ['#fff3f8', '#ffd166', '#ff8fab', '#ffffff', '#f4a261'];
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    if (inWater(x, y)) continue;
    ctx.fillStyle = flowerColors[(rnd() * flowerColors.length) | 0];
    ctx.beginPath(); ctx.arc(x, y, 2.6 + rnd() * 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(90,140,60,0.5)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 900; i++) {
    const x = rnd() * WORLD_W, y = rnd() * WORLD_H;
    if (inWater(x, y)) continue;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 9); ctx.moveTo(x + 4, y); ctx.lineTo(x + 7, y - 8); ctx.stroke();
  }
  return c;
}

// Decor entities with collision radii, generated once from a fixed seed.
export function makeDecor() {
  const rnd = mulberry(13579);
  const items = [];
  const clear = (x, y) => {
    if (inWater(x, y)) return false;
    for (const h of HOUSES) if (Math.abs(x - h.x) < h.w / 2 + 60 && Math.abs(y - h.y) < h.h / 2 + 60) return false;
    for (const [u, v] of ROAD_EDGES) {
      const ax = ROAD_NODES[u][0], ay = ROAD_NODES[u][1], bx = ROAD_NODES[v][0], by = ROAD_NODES[v][1];
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
      if (Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))) < 66) return false;
    }
    for (const l of LANDMARKS) if (Math.hypot(x - l.x, y - l.y) < 110) return false;
    // Keep spawns, the crate dock and quest spots clear of trunks.
    for (const [sx, sy] of [[1180, 2160], [860, 1980], [700, 2200], [2080, 1690]]) {
      if (Math.hypot(x - sx, y - sy) < 105) return false;
    }
    return true;
  };
  const scatter = (n, cx, cy, rx, ry, kind, rMin, rMax) => {
    let placed = 0, guard = 0;
    while (placed < n && guard++ < n * 30) {
      const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd());
      const x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
      if (x < 70 || y < 70 || x > WORLD_W - 70 || y > WORLD_H - 70 || !clear(x, y)) continue;
      items.push({ kind, x, y, r: rMin + rnd() * (rMax - rMin), s: 0.8 + rnd() * 0.55, hue: rnd() });
      placed++;
    }
  };
  scatter(150, 720, 640, 600, 500, 'pine', 15, 20);
  scatter(90, 1800, 1400, 1500, 950, 'round', 16, 22);
  scatter(46, 2980, 620, 620, 520, 'cactus', 11, 15);
  scatter(40, 2980, 620, 640, 540, 'rock', 14, 24);
  scatter(36, 1900, 330, 950, 300, 'rock', 16, 28);
  scatter(50, 2900, 1980, 700, 500, 'round', 15, 21);
  scatter(26, 800, 1960, 620, 460, 'palm', 12, 16);
  scatter(30, 2080, 1780, 520, 400, 'round', 15, 21);
  return items;
}
