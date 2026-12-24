// Sunfall Vale — Lantern Courier.
// An original open-world delivery adventure: cross one bright valley on foot
// or by sun-cart, follow the dotted road route, talk to the townsfolk, and
// finish six tasks that take you from Port Lumen's harbor to the red terraces
// of Mesa Roja before lighting the Grand Lantern at the festival.
// Keyboard and mouse both play: WASD/arrows move, Shift runs, Space dashes,
// E talks and drives, M opens the vale map, and clicking the world drops a
// waypoint the route redraws itself to reach.

import {
  WORLD_W, WORLD_H, LANDMARKS, HOUSES, NPC_DEFS, COIN_SPOTS, PETAL_SPOTS,
  SHARD_SPOTS, BELLS, inWater, renderTerrain, makeDecor, routeBetween, mulberry,
} from './world.js';
import { startAudio, updateMusic, setEngine, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

const VIEW_W = 1280, VIEW_H = 720;
let scale = 1, offsetX = 0, offsetY = 0;
function resize() {
  canvas.width = innerWidth; canvas.height = innerHeight;
  scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  offsetX = (innerWidth - VIEW_W * scale) / 2;
  offsetY = (innerHeight - VIEW_H * scale) / 2;
}
addEventListener('resize', resize);
resize();

const terrain = renderTerrain();
const decor = makeDecor();
const rng = mulberry(4242);

const S = {
  mode: SHOT ? 'play' : 'title', // title | play | map | pause | help | win
  time: 0, runTime: 0,
  player: { x: 860, y: 1980, vx: 0, vy: 0, face: 1, angle: Math.PI / 2, walk: 0, moving: false },
  stamina: 100, dashCd: 0, dashT: 0, hop: 0,
  cam: { x: 860, y: 1980 }, zoom: 1,
  cart: { x: 1180, y: 2160, angle: -0.4, speed: 0, wheel: 0 },
  driving: false,
  coins: 0, quest: 0, stage: 0, petals: 0, shards: 0, bellsRung: 0,
  upgrades: { boots: false, flask: false, turbo: false },
  waypoint: null, route: [], routeTimer: 0,
  dialogue: null, toast: null, prompt: null,
  particles: [], keys: new Set(), mouse: { x: 0, y: 0 },
  won: false, started: false,
};
const npcs = NPC_DEFS.map((d) => ({ ...d, tx: d.x, ty: d.y, wait: rng() * 3, face: 1, walk: rng() * 6, line: 0 }));
const coins = COIN_SPOTS.map((c) => ({ ...c }));
const petals = PETAL_SPOTS.map((p) => ({ ...p }));
const shards = SHARD_SPOTS.map((s) => ({ ...s }));
const bells = BELLS.map((b) => ({ ...b }));

const QUESTS = [
  { title: 'A Parcel for the Light', desc: ['Talk to Mira at the Port Lumen market', 'Carry the parcel to Keeper Bram at Sunspire Lighthouse'] },
  { title: 'Sunpetals for the Festival', desc: ['Gather 5 sunpetals in Bramblewood', 'Bring the sunpetals back to Mira'] },
  { title: 'The Medicine Run', desc: ['Pick up the medicine crate at Lumen Harbor', 'Drive the crate to Lookout Ana on Mesa Roja'] },
  { title: 'Ring the Three Bells', desc: ['Ring the windmill, festival and shrine bells'] },
  { title: 'Lantern Shards', desc: ['Collect 8 lantern shards around Mirror Lake', 'Give the shards to Suki at the festival'] },
  { title: 'Light the Grand Lantern', desc: ['Light the Grand Lantern at the Lantern Festival'] },
];

function npcById(id) { return npcs.find((n) => n.id === id); }

function objective() {
  const q = S.quest, st = S.stage;
  if (q === 0) return st === 0
    ? { x: npcById('mira').x, y: npcById('mira').y, label: 'Mira' }
    : { x: npcById('bram').x, y: npcById('bram').y, label: 'Keeper Bram' };
  if (q === 1) return st === 0
    ? { x: 720, y: 640, label: 'Bramblewood' }
    : { x: npcById('mira').x, y: npcById('mira').y, label: 'Mira' };
  if (q === 2) return st === 0
    ? { x: 700, y: 2200, label: 'Medicine crate' }
    : { x: npcById('ana').x, y: npcById('ana').y, label: 'Lookout Ana' };
  if (q === 3) {
    const open = bells.filter((b) => !b.rung);
    if (!open.length) return { x: 2080, y: 1760, label: 'Festival' };
    open.sort((a, b) => dist2(S.player, a) - dist2(S.player, b));
    return { x: open[0].x, y: open[0].y, label: open[0].name };
  }
  if (q === 4) return st === 0
    ? { x: 2900, y: 1980, label: 'Mirror Lake shore' }
    : { x: npcById('suki').x, y: npcById('suki').y, label: 'Suki' };
  if (q === 5) return { x: 2080, y: 1690, label: 'Grand Lantern' };
  return { x: 2080, y: 1760, label: 'Lantern Festival' };
}
function dist2(a, b) { return (a.x - b.x) ** 2 + (a.y - b.y) ** 2; }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function announce(text) { statusEl.textContent = text; }
function toast(text, sub = '') { S.toast = { text, sub, t: 4.2 }; announce(text); }
function reward(coins, text) {
  S.coins += coins;
  sfx.quest();
  toast(`Task complete! +${coins} sun coins`, text);
  burst(S.player.x, S.player.y - 40, 26, ['#ffd166', '#ff8fab', '#7fd0dc', '#fff3d8']);
}
function burst(x, y, n, colors) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, v = 60 + rng() * 190;
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, life: 0.9 + rng() * 0.7, t: 0, color: colors[(rng() * colors.length) | 0], r: 3 + rng() * 4, grav: 260 });
  }
}
function dust(x, y, n = 1) {
  for (let i = 0; i < n; i++) {
    S.particles.push({ x: x + (rng() - 0.5) * 22, y: y + (rng() - 0.5) * 8, vx: (rng() - 0.5) * 40, vy: -18 - rng() * 26, life: 0.55 + rng() * 0.4, t: 0, color: 'rgba(232,210,160,0.75)', r: 5 + rng() * 7, grav: -30 });
  }
}

function openDialogue(name, lines) {
  S.dialogue = { name, lines, idx: 0 };
  sfx.talk();
  announce(`${name}: ${lines[0]}`);
}

// Talking to quest givers advances the chain; everyone else chats.
function talkTo(npc) {
  const q = S.quest, st = S.stage;
  if (npc.id === 'mira' && q === 0 && st === 0) {
    S.stage = 1;
    openDialogue(npc.name, ['Courier! Just in time — this parcel is for Keeper Bram at Sunspire Lighthouse.',
      'Follow the dotted route west along the shore road. And take the sun-cart if your feet complain!']);
    return;
  }
  if (npc.id === 'bram' && q === 0 && st === 1) {
    S.quest = 1; S.stage = 0; S.upgrades.boots = true;
    openDialogue(npc.name, ['My lamp oil and my sister\'s biscuits. You crossed the shore road like the wind!',
      'Take these Swift Boots — running will feel like downhill everywhere.']);
    reward(20, 'Swift Boots earned — you run faster');
    return;
  }
  if (npc.id === 'mira' && q === 1 && st === 1) {
    S.quest = 2; S.stage = 0; S.upgrades.flask = true;
    openDialogue(npc.name, ['Five sunpetals, still glowing! The festival garlands are saved.',
      'Here, a Honey Flask — your stamina will last far longer now.']);
    reward(25, 'Honey Flask earned — deeper stamina');
    return;
  }
  if (npc.id === 'ana' && q === 2 && st === 1) {
    S.quest = 3; S.stage = 0; S.upgrades.turbo = true;
    openDialogue(npc.name, ['Medicine, all the way from the harbor to Mesa Roja. The lookout thanks you, courier.',
      'Jorin left this Turbo Coil for whoever made the run. Your sun-cart will sing now.']);
    reward(40, 'Turbo Coil fitted — the sun-cart is faster');
    return;
  }
  if (npc.id === 'suki' && q === 4 && st === 1) {
    S.quest = 5; S.stage = 0;
    openDialogue(npc.name, ['Eight lantern shards, each still holding a wish. You have crossed the whole vale for us.',
      'One last thing, courier: light the Grand Lantern, and let every wish fly.']);
    reward(35, 'The Grand Lantern awaits');
    return;
  }
  openDialogue(npc.name, [npc.lines[npc.line % npc.lines.length]]);
  npc.line++;
}

function interactables() {
  const list = [];
  if (S.driving) list.push({ kind: 'exit', x: S.cart.x, y: S.cart.y, label: 'Hop out of the sun-cart' });
  else if (dist(S.player, S.cart) < 120) list.push({ kind: 'cart', x: S.cart.x, y: S.cart.y, label: 'Drive the sun-cart' });
  for (const n of npcs) list.push({ kind: 'npc', npc: n, x: n.x, y: n.y, label: `Talk to ${n.name.split(' the ')[0].split(' of ')[0]}` });
  if (S.quest === 2 && S.stage === 0) list.push({ kind: 'crate', x: 700, y: 2200, label: 'Pick up the medicine crate' });
  if (S.quest === 3) for (const b of bells) if (!b.rung) list.push({ kind: 'bell', bell: b, x: b.x, y: b.y, label: `Ring the ${b.name}` });
  list.push({ kind: 'lantern', x: 2080, y: 1690, label: S.quest === 5 ? 'Light the Grand Lantern' : 'Admire the Grand Lantern' });
  return list;
}

function doInteract(item) {
  if (!item) return;
  if (item.kind === 'cart') {
    S.driving = true; S.cart.speed = 0; sfx.click();
    toast('Sun-cart away!', 'W/S drive, A/D steer, E hops out');
  } else if (item.kind === 'exit') {
    S.driving = false;
    S.player.x = S.cart.x + Math.cos(S.cart.angle + Math.PI / 2) * 56;
    S.player.y = S.cart.y + Math.sin(S.cart.angle + Math.PI / 2) * 56 + 10;
    sfx.click();
  } else if (item.kind === 'npc') {
    talkTo(item.npc);
  } else if (item.kind === 'crate') {
    S.stage = 1; sfx.pickup();
    toast('Medicine crate aboard', 'Drive it to Lookout Ana on Mesa Roja — the cart is fastest');
    burst(item.x, item.y - 20, 14, ['#ffd166', '#fff3d8']);
  } else if (item.kind === 'bell') {
    item.bell.rung = true; S.bellsRung++; sfx.bell();
    burst(item.x, item.y - 60, 22, ['#ffd166', '#fff3d8', '#7fd0dc']);
    if (S.bellsRung >= 3) {
      S.quest = 4; S.stage = 0;
      reward(30, 'All three bells ring across the vale');
    } else toast(`${item.bell.name} rung!`, `${S.bellsRung} of 3 bells`);
  } else if (item.kind === 'lantern') {
    if (S.quest === 5 && !S.won) {
      S.won = true; S.quest = 6; S.mode = 'win'; sfx.win();
      S.coins += 60;
      for (let i = 0; i < 5; i++) burst(2080 + (rng() - 0.5) * 500, 1500 + rng() * 200, 30, ['#ffd166', '#ff8fab', '#7fd0dc', '#b9d36b']);
      announce('The Grand Lantern is lit. You win!');
    } else {
      openDialogue('The Grand Lantern', ['Paper, bamboo and a hundred mailed-in wishes. It lights when the courier\'s road is done.']);
    }
  }
  S.routeTimer = 0;
}

function nearestPrompt() {
  let best = null, bd = 118;
  for (const item of interactables()) {
    const d = dist(S.player, item);
    if (d < bd) { bd = d; best = item; }
  }
  return best;
}

// ---- input ---------------------------------------------------------------
const ACTION_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
addEventListener('keydown', (e) => {
  if (ACTION_KEYS.includes(e.code)) e.preventDefault();
  startAudio();
  if (e.repeat) return;
  S.keys.add(e.code);
  if (S.mode === 'title') { if (e.code === 'Enter' || e.code === 'Space') startRun(); return; }
  if (S.dialogue && (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter')) { advanceDialogue(); return; }
  if (e.code === 'KeyM') { S.mode = S.mode === 'map' ? 'play' : 'map'; sfx.click(); return; }
  if (e.code === 'KeyH') { S.mode = S.mode === 'help' ? 'play' : 'help'; return; }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (S.mode === 'map' || S.mode === 'help') S.mode = 'play';
    else S.mode = S.mode === 'pause' ? 'play' : 'pause';
    return;
  }
  if (e.code === 'KeyN') { toast(toggleMute() ? 'Sound off' : 'Sound on'); return; }
  if (e.code === 'KeyR' && (S.mode === 'pause' || S.mode === 'win')) { restart(); return; }
  if (S.mode === 'win' && (e.code === 'Enter' || e.code === 'Space')) { S.mode = 'play'; return; }
  if (S.mode !== 'play') return;
  if (e.code === 'KeyE') doInteract(nearestPrompt());
  if (e.code === 'Space' && !S.driving && S.dashCd <= 0) {
    S.dashT = 0.18; S.dashCd = 0.9; S.hop = 1; sfx.dash();
    dust(S.player.x, S.player.y + 16, 5);
  }
});
addEventListener('keyup', (e) => S.keys.delete(e.code));

function advanceDialogue() {
  if (!S.dialogue) return;
  S.dialogue.idx++;
  if (S.dialogue.idx >= S.dialogue.lines.length) S.dialogue = null;
  else { sfx.talk(); announce(`${S.dialogue.name}: ${S.dialogue.lines[S.dialogue.idx]}`); }
}

function screenToView(mx, my) { return { x: (mx - offsetX) / scale, y: (my - offsetY) / scale }; }
function viewToWorld(vx, vy) {
  return { x: S.cam.x + (vx - VIEW_W / 2) / S.zoom, y: S.cam.y + (vy - VIEW_H / 2) / S.zoom };
}
const MAP_RECT = { x: 190, y: 86, w: 900, h: 650 };
function mapToWorld(vx, vy) {
  return { x: (vx - MAP_RECT.x) / MAP_RECT.w * WORLD_W, y: (vy - MAP_RECT.y) / MAP_RECT.h * WORLD_H };
}

canvas.addEventListener('mousemove', (e) => { S.mouse = screenToView(e.clientX, e.clientY); });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  S.zoom = Math.max(0.72, Math.min(1.3, S.zoom - Math.sign(e.deltaY) * 0.08));
}, { passive: false });
canvas.addEventListener('click', (e) => {
  startAudio();
  const v = screenToView(e.clientX, e.clientY);
  if (S.mode === 'title') { startRun(); return; }
  if (S.dialogue) { advanceDialogue(); return; }
  if (S.mode === 'win') { S.mode = 'play'; return; }
  if (hitButtons(v)) return;
  if (S.mode === 'map') {
    if (v.x >= MAP_RECT.x && v.x <= MAP_RECT.x + MAP_RECT.w && v.y >= MAP_RECT.y && v.y <= MAP_RECT.y + MAP_RECT.h) {
      const w = mapToWorld(v.x, v.y);
      S.waypoint = { x: Math.max(40, Math.min(WORLD_W - 40, w.x)), y: Math.max(40, Math.min(WORLD_H - 40, w.y)) };
      S.routeTimer = 0; sfx.click();
      toast('Waypoint set', 'The dotted route now leads there');
    }
    return;
  }
  if (S.mode !== 'play') return;
  const w = viewToWorld(v.x, v.y);
  // Clicking a nearby person or thing uses it; clicking the land sets a waypoint.
  let best = null, bd = 95;
  for (const item of interactables()) {
    const d = Math.hypot(w.x - item.x, w.y - item.y);
    if (d < bd && dist(S.player, item) < 150) { bd = d; best = item; }
  }
  if (best) { doInteract(best); return; }
  S.waypoint = { x: Math.max(40, Math.min(WORLD_W - 40, w.x)), y: Math.max(40, Math.min(WORLD_H - 40, w.y)) };
  S.routeTimer = 0; sfx.click();
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (S.waypoint) { S.waypoint = null; S.routeTimer = 0; toast('Waypoint cleared', 'Route follows your task again'); }
});

const BUTTONS = [
  { id: 'map', label: 'Map', key: 'M', x: 1046, y: 648 },
  { id: 'help', label: 'Help', key: 'H', x: 1126, y: 648 },
  { id: 'pause', label: 'Pause', key: 'P', x: 1206, y: 648 },
];
function hitButtons(v) {
  for (const b of BUTTONS) {
    if (Math.abs(v.x - b.x) < 36 && Math.abs(v.y - b.y) < 24) {
      if (b.id === 'map') S.mode = S.mode === 'map' ? 'play' : 'map';
      if (b.id === 'help') S.mode = S.mode === 'help' ? 'play' : 'help';
      if (b.id === 'pause') S.mode = S.mode === 'pause' ? 'play' : 'pause';
      sfx.click();
      return true;
    }
  }
  return false;
}

function startRun() {
  S.mode = 'play'; S.started = true;
  toast('Welcome to Sunfall Vale, courier', 'Talk to Mira at the market — follow the dotted route');
}
function restart() {
  S.player.x = 860; S.player.y = 1980; S.driving = false;
  S.cart.x = 1180; S.cart.y = 2160; S.cart.angle = -0.4; S.cart.speed = 0;
  S.coins = 0; S.quest = 0; S.stage = 0; S.petals = 0; S.shards = 0; S.bellsRung = 0;
  S.upgrades = { boots: false, flask: false, turbo: false };
  S.waypoint = null; S.won = false; S.runTime = 0; S.stamina = 100;
  coins.forEach((c) => c.taken = false);
  petals.forEach((p) => p.taken = false);
  shards.forEach((s) => s.taken = false);
  bells.forEach((b) => b.rung = false);
  S.mode = 'play'; S.routeTimer = 0;
  toast('A new day in Sunfall Vale', 'Talk to Mira at the market');
}

// ---- simulation ----------------------------------------------------------
const SOLIDS = [
  { x: 345, y: 2110, r: 62 },   // lighthouse
  { x: 1640, y: 1120, r: 58 },  // windmill
  { x: 2980, y: 620, r: 54 },   // lookout tower
  { x: 2080, y: 1690, r: 46 },  // grand lantern
  { x: 2900, y: 1810, r: 40 },  // shrine bell arch
];
function blocked(x, y, r) {
  if (x < 46 || y < 46 || x > WORLD_W - 46 || y > WORLD_H - 46) return true;
  if (inWater(x, y)) return true;
  for (const h of HOUSES) {
    if (Math.abs(x - h.x) < h.w / 2 + r && Math.abs(y - h.y) < h.h / 2 + r * 0.7) return true;
  }
  for (const s of SOLIDS) if (Math.hypot(x - s.x, y - s.y) < s.r + r * 0.6) return true;
  for (const d of decor) {
    if (Math.abs(d.x - x) > 60 || Math.abs(d.y - y) > 60) continue;
    if (Math.hypot(x - d.x, y - d.y) < d.r * 0.72 + r * 0.5) return true;
  }
  return false;
}
function moveWithCollision(ent, dx, dy, r) {
  let bumped = false;
  if (!blocked(ent.x + dx, ent.y, r)) ent.x += dx; else if (Math.abs(dx) > 2) bumped = true;
  if (!blocked(ent.x, ent.y + dy, r)) ent.y += dy; else if (Math.abs(dy) > 2) bumped = true;
  return bumped;
}

function update(dt) {
  S.time += dt;
  if (S.toast) { S.toast.t -= dt; if (S.toast.t <= 0) S.toast = null; }
  for (const p of S.particles) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt;
  }
  S.particles = S.particles.filter((p) => p.t < p.life);
  if (S.mode !== 'play' || S.dialogue) { setEngine(0, false); return; }
  S.runTime += dt;
  const p = S.player;
  const k = S.keys;
  const left = k.has('KeyA') || k.has('ArrowLeft');
  const right = k.has('KeyD') || k.has('ArrowRight');
  const up = k.has('KeyW') || k.has('ArrowUp');
  const down = k.has('KeyS') || k.has('ArrowDown');

  if (S.driving) {
    const cart = S.cart;
    const maxSpeed = S.upgrades.turbo ? 740 : 560;
    if (up) cart.speed += 430 * dt;
    else if (down) cart.speed -= (cart.speed > 0 ? 620 : 260) * dt;
    else cart.speed -= cart.speed * 0.55 * dt;
    cart.speed = Math.max(-190, Math.min(maxSpeed, cart.speed));
    const steer = (left ? -1 : 0) + (right ? 1 : 0);
    if (steer && Math.abs(cart.speed) > 12) {
      cart.angle += steer * 2.05 * dt * Math.min(1, Math.abs(cart.speed) / 260) * Math.sign(cart.speed);
    }
    const dx = Math.cos(cart.angle) * cart.speed * dt;
    const dy = Math.sin(cart.angle) * cart.speed * dt;
    const bumped = moveWithCollision(cart, dx, dy, 34);
    if (bumped && Math.abs(cart.speed) > 130) { sfx.bump(); cart.speed *= -0.22; dust(cart.x, cart.y, 6); }
    else if (bumped) cart.speed *= 0.4;
    cart.wheel += cart.speed * dt / 17;
    p.x = cart.x; p.y = cart.y; p.angle = cart.angle;
    if (Math.abs(cart.speed) > 240 && rng() < 0.65) {
      dust(cart.x - Math.cos(cart.angle) * 44, cart.y - Math.sin(cart.angle) * 44 + 14, 2);
    }
    setEngine(cart.speed / maxSpeed, true);
  } else {
    setEngine(0, false);
    let mx = (right ? 1 : 0) - (left ? 1 : 0);
    let my = (down ? 1 : 0) - (up ? 1 : 0);
    const len = Math.hypot(mx, my);
    p.moving = len > 0;
    const maxStamina = S.upgrades.flask ? 160 : 100;
    const running = (k.has('ShiftLeft') || k.has('ShiftRight')) && S.stamina > 1 && p.moving;
    if (running) S.stamina = Math.max(0, S.stamina - 26 * dt);
    else S.stamina = Math.min(maxStamina, S.stamina + 20 * dt);
    S.dashCd = Math.max(0, S.dashCd - dt);
    S.hop = Math.max(0, S.hop - dt * 3.4);
    let speed = running ? 372 : 238;
    if (S.upgrades.boots) speed *= 1.13;
    if (S.dashT > 0) { S.dashT -= dt; speed = 660; }
    if (p.moving) {
      mx /= len; my /= len;
      p.angle = Math.atan2(my, mx);
      if (mx !== 0) p.face = Math.sign(mx);
      moveWithCollision(p, mx * speed * dt, my * speed * dt, 20);
      p.walk += dt * (running ? 13 : 9.5);
      if (running && rng() < 0.3) dust(p.x, p.y + 18, 1);
    }
  }

  // Pickups.
  for (const c of coins) {
    if (!c.taken && Math.hypot(p.x - c.x, p.y - c.y) < 44) {
      c.taken = true; S.coins++; sfx.coin();
      burst(c.x, c.y - 14, 8, ['#ffd166', '#fff3d8']);
    }
  }
  if (S.quest === 1 && S.stage === 0) {
    for (const petal of petals) {
      if (!petal.taken && Math.hypot(p.x - petal.x, p.y - petal.y) < 48) {
        petal.taken = true; S.petals++; sfx.pickup();
        burst(petal.x, petal.y - 16, 12, ['#ffd166', '#ff8fab']);
        if (S.petals >= 5) { S.stage = 1; toast('Five sunpetals gathered!', 'Bring them back to Mira in Port Lumen'); S.routeTimer = 0; }
        else toast(`Sunpetal ${S.petals} of 5`, 'They glow between the Bramblewood pines');
      }
    }
  }
  if (S.quest === 4 && S.stage === 0) {
    for (const shard of shards) {
      if (!shard.taken && Math.hypot(p.x - shard.x, p.y - shard.y) < 48) {
        shard.taken = true; S.shards++; sfx.pickup();
        burst(shard.x, shard.y - 16, 12, ['#7fd0dc', '#ffd166']);
        if (S.shards >= 8) { S.stage = 1; toast('Eight lantern shards!', 'Give them to Suki at the Lantern Festival'); S.routeTimer = 0; }
        else toast(`Lantern shard ${S.shards} of 8`, 'More wash up around the Mirror Lake shore');
      }
    }
  }

  // Townsfolk wander around their home ground.
  if (!SHOT) for (const n of npcs) {
    if (dist(n, p) < 86) { n.face = p.x >= n.x ? 1 : -1; continue; }
    n.wait -= dt;
    const d = Math.hypot(n.tx - n.x, n.ty - n.y);
    if (d < 12) {
      if (n.wait <= 0) {
        const a = rng() * Math.PI * 2, r = rng() * n.r;
        n.tx = n.home[0] + Math.cos(a) * r; n.ty = n.home[1] + Math.sin(a) * r;
        n.wait = 1.5 + rng() * 3.5;
      }
    } else {
      const sp = 62;
      const dx = (n.tx - n.x) / d * sp * dt, dy = (n.ty - n.y) / d * sp * dt;
      if (!blocked(n.x + dx, n.y + dy, 16)) { n.x += dx; n.y += dy; }
      else { n.tx = n.home[0]; n.ty = n.home[1]; }
      n.face = dx >= 0 ? 1 : -1;
      n.walk += dt * 8;
    }
  }

  // Route: to the player's waypoint if set, otherwise to the task.
  S.routeTimer -= dt;
  const target = S.waypoint || objective();
  if (S.waypoint && Math.hypot(p.x - S.waypoint.x, p.y - S.waypoint.y) < 56) {
    S.waypoint = null; S.routeTimer = 0;
    toast('Waypoint reached', 'Route follows your task again');
  }
  if (S.routeTimer <= 0) {
    S.route = routeBetween(p.x, p.y, target.x, target.y);
    S.routeTimer = 0.45;
  }
  S.prompt = nearestPrompt();

  // Camera follows with a gentle lead toward movement.
  const lead = S.driving ? 90 : 34;
  const tx = p.x + Math.cos(p.angle) * lead * (p.moving || S.driving ? 1 : 0);
  const ty = p.y + Math.sin(p.angle) * lead * (p.moving || S.driving ? 1 : 0);
  S.cam.x += (tx - S.cam.x) * Math.min(1, dt * 4.2);
  S.cam.y += (ty - S.cam.y) * Math.min(1, dt * 4.2);
  const halfW = VIEW_W / 2 / S.zoom, halfH = VIEW_H / 2 / S.zoom;
  S.cam.x = Math.max(halfW - 160, Math.min(WORLD_W - halfW + 160, S.cam.x));
  S.cam.y = Math.max(halfH - 120, Math.min(WORLD_H - halfH + 120, S.cam.y));
  updateMusic();
}

// ---- drawing -------------------------------------------------------------
const INK = '#4a3220';
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, alpha = 0.94) {
  ctx.save();
  ctx.shadowColor = 'rgba(90,55,20,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  ctx.fillStyle = `rgba(255,248,228,${alpha})`;
  rr(x, y, w, h, 16); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,110,60,0.65)'; ctx.lineWidth = 2;
  rr(x, y, w, h, 16); ctx.stroke();
}
function text(str, x, y, size, color = INK, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size, color = INK, lineH = null, weight = 600) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", sans-serif`;
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxW && line) {
      text(line, x, ly, size, color, 'left', weight);
      ly += lineH || size * 1.3; line = word;
    } else line = trial;
  }
  if (line) text(line, x, ly, size, color, 'left', weight);
  return ly;
}
function shadow(x, y, rx, ry = rx * 0.32) {
  ctx.fillStyle = 'rgba(70,50,25,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

function drawTree(d) {
  const s = d.s;
  shadow(d.x + 8 * s, d.y + 6, 30 * s);
  if (d.kind === 'pine') {
    ctx.fillStyle = '#7a4a2b'; ctx.fillRect(d.x - 4 * s, d.y - 16 * s, 8 * s, 20 * s);
    const greens = ['#3e7a44', '#4a8a4e', '#35703e'];
    for (let i = 0; i < 3; i++) {
      const w = (44 - i * 11) * s, top = d.y - (34 + i * 26) * s;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(d.x - w / 2, top + 34 * s);
      ctx.lineTo(d.x, top);
      ctx.lineTo(d.x + w / 2, top + 34 * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(d.x, d.y - 92 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  } else if (d.kind === 'round') {
    ctx.fillStyle = '#8a5a3b'; ctx.fillRect(d.x - 5 * s, d.y - 26 * s, 10 * s, 30 * s);
    const cols = d.hue > 0.72 ? ['#e8935c', '#f2a65a', '#d97f45'] : ['#5f9e4a', '#74b356', '#4c8a3e'];
    ctx.fillStyle = cols[2];
    ctx.beginPath(); ctx.arc(d.x, d.y - 48 * s, 34 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cols[0];
    ctx.beginPath(); ctx.arc(d.x - 16 * s, d.y - 62 * s, 25 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(d.x + 18 * s, d.y - 60 * s, 23 * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cols[1];
    ctx.beginPath(); ctx.arc(d.x - 6 * s, d.y - 72 * s, 19 * s, 0, Math.PI * 2); ctx.fill();
    if (d.hue > 0.45 && d.hue <= 0.72) {
      ctx.fillStyle = '#ff8fab';
      for (let i = 0; i < 6; i++) {
        const a = i * 1.7 + d.hue * 9;
        ctx.beginPath(); ctx.arc(d.x + Math.cos(a) * 24 * s, d.y - 58 * s + Math.sin(a) * 18 * s, 3.6 * s, 0, Math.PI * 2); ctx.fill();
      }
    }
  } else if (d.kind === 'palm') {
    ctx.strokeStyle = '#9a6b42'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.quadraticCurveTo(d.x + 8 * s, d.y - 44 * s, d.x + 20 * s, d.y - 74 * s); ctx.stroke();
    ctx.strokeStyle = '#4c9a52'; ctx.lineWidth = 6 * s;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * 0.95 + i * 0.42;
      ctx.beginPath();
      ctx.moveTo(d.x + 20 * s, d.y - 74 * s);
      ctx.quadraticCurveTo(d.x + 20 * s + Math.cos(a) * 30 * s, d.y - 74 * s + Math.sin(a) * 22 * s - 12 * s,
        d.x + 20 * s + Math.cos(a) * 46 * s, d.y - 74 * s + Math.sin(a) * 34 * s + 8 * s);
      ctx.stroke();
    }
  } else if (d.kind === 'cactus') {
    ctx.fillStyle = '#4a8a5e';
    rr(d.x - 9 * s, d.y - 58 * s, 18 * s, 60 * s, 9 * s); ctx.fill();
    rr(d.x - 24 * s, d.y - 42 * s, 11 * s, 26 * s, 6 * s); ctx.fill();
    rr(d.x + 13 * s, d.y - 50 * s, 11 * s, 30 * s, 6 * s); ctx.fill();
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.arc(d.x, d.y - 60 * s, 5 * s, 0, Math.PI * 2); ctx.fill();
  } else { // rock
    ctx.fillStyle = '#a89a8c';
    ctx.beginPath();
    ctx.moveTo(d.x - 26 * s, d.y + 4);
    ctx.lineTo(d.x - 14 * s, d.y - 24 * s);
    ctx.lineTo(d.x + 8 * s, d.y - 32 * s);
    ctx.lineTo(d.x + 27 * s, d.y - 8 * s);
    ctx.lineTo(d.x + 20 * s, d.y + 5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c2b4a2';
    ctx.beginPath();
    ctx.moveTo(d.x - 14 * s, d.y - 24 * s);
    ctx.lineTo(d.x + 8 * s, d.y - 32 * s);
    ctx.lineTo(d.x + 4 * s, d.y - 6 * s);
    ctx.lineTo(d.x - 12 * s, d.y - 4 * s);
    ctx.closePath(); ctx.fill();
  }
}

function drawHouse(h) {
  shadow(h.x + 10, h.y + h.h / 2 + 8, h.w * 0.58, 16);
  ctx.fillStyle = h.wall;
  rr(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(140,100,60,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  // Roof with ridge and warm tiles.
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  ctx.moveTo(h.x - h.w / 2 - 14, h.y - h.h / 2 + 16);
  ctx.lineTo(h.x, h.y - h.h / 2 - 44);
  ctx.lineTo(h.x + h.w / 2 + 14, h.y - h.h / 2 + 16);
  ctx.lineTo(h.x + h.w / 2 - 6, h.y - h.h / 2 + 30);
  ctx.lineTo(h.x - h.w / 2 + 6, h.y - h.h / 2 + 30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,45,25,0.35)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(h.x - h.w / 2 - 8, h.y - h.h / 2 + 18); ctx.lineTo(h.x + h.w / 2 + 8, h.y - h.h / 2 + 18); ctx.stroke();
  // Chimney with a curl of smoke.
  ctx.fillStyle = '#b08a6a'; ctx.fillRect(h.x + h.w / 4, h.y - h.h / 2 - 40, 18, 30);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  const puff = (S.time * 0.35 + h.x * 0.01) % 1;
  ctx.beginPath(); ctx.arc(h.x + h.w / 4 + 9 + puff * 16, h.y - h.h / 2 - 48 - puff * 26, 7 + puff * 8, 0, Math.PI * 2); ctx.fill();
  // Door, glowing windows, awning, sign.
  ctx.fillStyle = '#7a4a2b';
  rr(h.x - 15, h.y + h.h / 2 - 52, 30, 52, 12); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(h.x + 8, h.y + h.h / 2 - 26, 3.4, 0, Math.PI * 2); ctx.fill();
  for (const wx of [h.x - h.w / 2 + 24, h.x + h.w / 2 - 24]) {
    ctx.fillStyle = '#ffe9a8';
    rr(wx - 14, h.y - 6, 28, 30, 5); ctx.fill();
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx, h.y - 6); ctx.lineTo(wx, h.y + 24); ctx.stroke();
  }
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  ctx.moveTo(h.x - 34, h.y + h.h / 2 - 56);
  ctx.lineTo(h.x + 34, h.y + h.h / 2 - 56);
  ctx.lineTo(h.x + 26, h.y + h.h / 2 - 42);
  ctx.lineTo(h.x - 26, h.y + h.h / 2 - 42);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,228,0.95)';
  const sw = ctx.measureText(h.sign).width + 34;
  rr(h.x - sw / 2, h.y - h.h / 2 + 34, sw, 24, 8); ctx.fill();
  text(h.sign, h.x, h.y - h.h / 2 + 47, 15, INK, 'center', 800);
}

function drawLighthouse(x, y) {
  shadow(x + 12, y + 10, 66, 18);
  ctx.fillStyle = '#8d8578';
  ctx.beginPath(); ctx.ellipse(x, y + 6, 74, 30, 0, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const wBottom = 54 - i * 5, wTop = 49 - i * 5, yy = y - i * 52;
    ctx.fillStyle = i % 2 ? '#fdf3d8' : '#d94f3d';
    ctx.beginPath();
    ctx.moveTo(x - wBottom / 2, yy);
    ctx.lineTo(x - wTop / 2, yy - 52);
    ctx.lineTo(x + wTop / 2, yy - 52);
    ctx.lineTo(x + wBottom / 2, yy);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#4a3220'; rr(x - 11, y - 44, 22, 44, 9); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; rr(x - 8, y - 150, 16, 22, 4); ctx.fill();
  // Lamp room and rotating beam.
  const topY = y - 260;
  ctx.fillStyle = '#2e4a5a'; rr(x - 30, topY, 60, 16, 5); ctx.fill();
  const glow = ctx.createRadialGradient(x, topY - 22, 4, x, topY - 22, 90);
  glow.addColorStop(0, 'rgba(255,230,150,0.95)');
  glow.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, topY - 22, 90, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff3b0'; rr(x - 19, topY - 42, 38, 42, 6); ctx.fill();
  ctx.strokeStyle = '#2e4a5a'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#d94f3d';
  ctx.beginPath(); ctx.moveTo(x - 28, topY - 42); ctx.lineTo(x, topY - 78); ctx.lineTo(x + 28, topY - 42); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x, topY - 80, 6, 0, Math.PI * 2); ctx.fill();
}

function drawWindmill(x, y) {
  shadow(x + 12, y + 10, 60, 16);
  ctx.fillStyle = '#f3e2c2';
  ctx.beginPath();
  ctx.moveTo(x - 44, y); ctx.lineTo(x - 26, y - 170); ctx.lineTo(x + 26, y - 170); ctx.lineTo(x + 44, y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,100,60,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c85a3a';
  ctx.beginPath(); ctx.moveTo(x - 36, y - 168); ctx.lineTo(x, y - 216); ctx.lineTo(x + 36, y - 168); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4a2b'; rr(x - 13, y - 50, 26, 50, 10); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; rr(x - 10, y - 128, 20, 24, 5); ctx.fill();
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 3; ctx.stroke();
  // Four lattice sails turning in the vale breeze.
  const a0 = S.time * 0.55;
  ctx.save(); ctx.translate(x, y - 196);
  for (let i = 0; i < 4; i++) {
    ctx.save(); ctx.rotate(a0 + i * Math.PI / 2);
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -104); ctx.stroke();
    ctx.fillStyle = 'rgba(255,248,228,0.92)';
    ctx.beginPath();
    ctx.moveTo(4, -102); ctx.lineTo(34, -88); ctx.lineTo(34, -34); ctx.lineTo(4, -22);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(140,100,60,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#d94f3d';
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawLookout(x, y) {
  shadow(x + 12, y + 10, 62, 16);
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  for (const [dx, dy] of [[-40, 0], [40, 0], [-26, -128], [26, -128]]) {
    ctx.beginPath(); ctx.moveTo(x + dx * 1.15, y + 4); ctx.lineTo(x + dx * 0.72, y - 132); ctx.stroke();
  }
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x - 44, y - 8); ctx.lineTo(x + 30, y - 118); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 44, y - 8); ctx.lineTo(x - 30, y - 118); ctx.stroke();
  // Ladder.
  ctx.strokeStyle = '#a06a42'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x - 10, y - 132); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + 10, y - 132); ctx.stroke();
  for (let i = 0; i < 7; i++) {
    const yy = y - 16 - i * 18;
    ctx.beginPath(); ctx.moveTo(x - 14, yy); ctx.lineTo(x + 14, yy); ctx.stroke();
  }
  // Cabin and roof.
  ctx.fillStyle = '#fdf3d8'; rr(x - 58, y - 196, 116, 68, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(140,100,60,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#7fd0dc'; rr(x - 44, y - 182, 88, 34, 6); ctx.fill();
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 3; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 182); ctx.lineTo(x, y - 148); ctx.stroke();
  ctx.fillStyle = '#c85a3a';
  ctx.beginPath();
  ctx.moveTo(x - 72, y - 194); ctx.lineTo(x, y - 248); ctx.lineTo(x + 72, y - 194);
  ctx.lineTo(x + 58, y - 182); ctx.lineTo(x - 58, y - 182);
  ctx.closePath(); ctx.fill();
  // Signal flag.
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y - 246); ctx.lineTo(x, y - 288); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  const wave = Math.sin(S.time * 5) * 5;
  ctx.beginPath();
  ctx.moveTo(x, y - 288); ctx.lineTo(x + 40, y - 278 + wave); ctx.lineTo(x, y - 266);
  ctx.closePath(); ctx.fill();
}

function drawGrandLantern(x, y) {
  const lit = S.won || S.quest >= 6;
  shadow(x + 10, y + 12, 54, 15);
  ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 40, y + 6); ctx.lineTo(x - 30, y - 120); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 40, y + 6); ctx.lineTo(x + 30, y - 120); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 52, y - 118); ctx.lineTo(x + 52, y - 118); ctx.stroke();
  const pulse = 0.85 + Math.sin(S.time * 2.4) * 0.15;
  const glow = ctx.createRadialGradient(x, y - 78, 8, x, y - 78, lit ? 190 : 120);
  glow.addColorStop(0, `rgba(255,214,120,${(lit ? 0.85 : 0.5) * pulse})`);
  glow.addColorStop(1, 'rgba(255,214,120,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y - 78, lit ? 190 : 120, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createLinearGradient(x, y - 118, x, y - 36);
  body.addColorStop(0, '#ffb35c'); body.addColorStop(0.5, '#ffd166'); body.addColorStop(1, '#ff9e5e');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(x, y - 77, 42, 44, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(160,84,44,0.65)'; ctx.lineWidth = 2.4;
  for (const f of [-0.66, -0.33, 0, 0.33, 0.66]) {
    ctx.beginPath(); ctx.ellipse(x, y - 77, Math.abs(42 * Math.cos(f * 1.4)) + 2, 44, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#c85a3a';
  rr(x - 18, y - 128, 36, 12, 4); ctx.fill();
  rr(x - 18, y - 38, 36, 12, 4); ctx.fill();
  ctx.strokeStyle = '#d94f3d'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x, y - 2); ctx.stroke();
  text('★', x, y - 77, 34, '#c85a3a', 'center', 900);
}

function drawFestivalStrings() {
  const poles = [[1880, 1620], [2080, 1560], [2280, 1620], [1880, 1900], [2280, 1900], [2080, 1960]];
  const cols = ['#ffd166', '#ff8fab', '#7fd0dc', '#ffb35c', '#b9d36b'];
  for (const [x, y] of poles) {
    shadow(x + 5, y + 4, 18, 7);
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 118); ctx.stroke();
  }
  const links = [[0, 1], [1, 2], [0, 3], [2, 4], [3, 5], [4, 5], [0, 5], [2, 5]];
  links.forEach(([a, b], li) => {
    const [ax, ay] = poles[a], [bx, by] = poles[b];
    ctx.strokeStyle = 'rgba(90,60,35,0.55)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ax, ay - 118);
    ctx.quadraticCurveTo((ax + bx) / 2, Math.max(ay, by) - 78, bx, by - 118);
    ctx.stroke();
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      const x = (1 - t) * (1 - t) * ax + 2 * (1 - t) * t * (ax + bx) / 2 + t * t * bx;
      const y = (1 - t) * (1 - t) * (ay - 118) + 2 * (1 - t) * t * (Math.max(ay, by) - 78) + t * t * (by - 118);
      const sway = Math.sin(S.time * 2 + li * 2 + i) * 2.4;
      const glow = ctx.createRadialGradient(x + sway, y + 16, 2, x + sway, y + 16, 30);
      glow.addColorStop(0, 'rgba(255,220,140,0.75)');
      glow.addColorStop(1, 'rgba(255,220,140,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(x + sway, y + 16, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cols[(li + i) % cols.length];
      ctx.beginPath(); ctx.ellipse(x + sway, y + 16, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(140,80,40,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
  });
}

function drawPeaksAndFalls() {
  const peaks = [[1560, 430, 250], [1900, 380, 320], [2260, 430, 260], [1200, 470, 200], [2580, 480, 210]];
  for (const [x, y, h] of peaks) {
    ctx.fillStyle = '#8fa3b8';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.72, y); ctx.lineTo(x, y - h); ctx.lineTo(x + h * 0.72, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#74889f';
    ctx.beginPath();
    ctx.moveTo(x, y - h); ctx.lineTo(x + h * 0.72, y); ctx.lineTo(x + h * 0.1, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - h * 0.24, y - h * 0.66);
    ctx.lineTo(x, y - h);
    ctx.lineTo(x + h * 0.24, y - h * 0.66);
    ctx.lineTo(x + h * 0.1, y - h * 0.56);
    ctx.lineTo(x, y - h * 0.66);
    ctx.lineTo(x - h * 0.12, y - h * 0.55);
    ctx.closePath(); ctx.fill();
  }
  // Crystal Falls: white water over a teal cliff into a foam pool.
  const fx = 1470, fy = 560;
  ctx.fillStyle = '#6d8a7a';
  ctx.beginPath();
  ctx.moveTo(fx - 110, fy + 90); ctx.lineTo(fx - 70, fy - 130); ctx.lineTo(fx + 70, fy - 130); ctx.lineTo(fx + 110, fy + 90);
  ctx.closePath(); ctx.fill();
  const fall = ctx.createLinearGradient(fx, fy - 130, fx, fy + 90);
  fall.addColorStop(0, '#e8fbff'); fall.addColorStop(1, '#8fd8e2');
  ctx.fillStyle = fall;
  rr(fx - 34, fy - 132, 68, 224, 26); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const off = ((S.time * 190 + i * 57) % 200);
    ctx.beginPath(); ctx.moveTo(fx - 22 + i * 15, fy - 120 + off); ctx.lineTo(fx - 22 + i * 15, fy - 92 + off); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + S.time * 0.7;
    ctx.beginPath(); ctx.ellipse(fx + Math.cos(a) * 52, fy + 96 + Math.sin(a) * 10, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBell(b) {
  shadow(b.x + 6, b.y + 6, 34, 11);
  ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(b.x - 34, b.y); ctx.lineTo(b.x - 28, b.y - 96); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.x + 34, b.y); ctx.lineTo(b.x + 28, b.y - 96); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.x - 44, b.y - 96); ctx.lineTo(b.x + 44, b.y - 96); ctx.stroke();
  const swing = b.rung ? Math.sin(S.time * 3.2) * 0.16 : Math.sin(S.time * 1.4) * 0.05;
  ctx.save(); ctx.translate(b.x, b.y - 96); ctx.rotate(swing);
  const grad = ctx.createLinearGradient(-20, 0, 20, 0);
  grad.addColorStop(0, '#d9a441'); grad.addColorStop(0.5, '#ffd166'); grad.addColorStop(1, '#c98d2e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-8, 6); ctx.quadraticCurveTo(-24, 26, -26, 48);
  ctx.lineTo(26, 48); ctx.quadraticCurveTo(24, 26, 8, 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,90,30,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#8a5a3b';
  ctx.beginPath(); ctx.arc(0, 54, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (b.rung) text('✓', b.x + 40, b.y - 108, 26, '#4c8a3e', 'center', 900);
}

function drawCharacter(x, y, opts) {
  const { coat, hat, skin, face = 1, walk = 0, moving = false, scale: sc = 1, satchel = false, scarf = null, seated = false } = opts;
  shadow(x, y + 4, 24 * sc, 8 * sc);
  const bob = moving ? Math.abs(Math.sin(walk)) * 4 : Math.sin(S.time * 2.2 + x * 0.01) * 1.4;
  const legSwing = moving ? Math.sin(walk) * 13 : 0;
  ctx.save();
  ctx.translate(x, y - bob);
  ctx.scale(sc * face, sc);
  // Legs and boots (skipped for the seated cart driver).
  if (!seated) {
  ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -26); ctx.lineTo(-6 + legSwing, -2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(7, -26); ctx.lineTo(7 - legSwing, -2); ctx.stroke();
  ctx.fillStyle = '#7a4a2b';
  ctx.beginPath(); ctx.ellipse(-6 + legSwing + 4, -1, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(7 - legSwing + 4, -1, 9, 5, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Coat with a lighter front panel and belt.
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.moveTo(-17, -22);
  ctx.quadraticCurveTo(-20, -58, -13, -68);
  ctx.lineTo(13, -68);
  ctx.quadraticCurveTo(20, -58, 17, -22);
  ctx.quadraticCurveTo(0, -15, -17, -22);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,228,0.85)';
  ctx.beginPath();
  ctx.moveTo(-5, -66); ctx.lineTo(6, -66); ctx.lineTo(4, -24); ctx.lineTo(-3, -24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a4a2b'; ctx.fillRect(-16, -36, 32, 7);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(-4, -36, 9, 7);
  // Arms swing opposite the legs.
  ctx.strokeStyle = coat; ctx.lineWidth = 10;
  ctx.beginPath(); ctx.moveTo(-14, -62); ctx.lineTo(-20 - legSwing * 0.7, -34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(14, -62); ctx.lineTo(20 + legSwing * 0.7, -34); ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(-20 - legSwing * 0.7, -32, 6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(20 + legSwing * 0.7, -32, 6, 0, Math.PI * 2); ctx.fill();
  if (satchel) {
    ctx.fillStyle = '#a06a42';
    rr(-26, -44, 22, 26, 6); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(-15, -31, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(140,80,40,0.7)'; ctx.lineWidth = 1.8; ctx.stroke();
  }
  if (scarf) {
    ctx.fillStyle = scarf;
    rr(-13, -74, 27, 11, 5); ctx.fill();
    const flutter = Math.sin(S.time * 6) * 4;
    ctx.beginPath();
    ctx.moveTo(-12, -66); ctx.lineTo(-30, -54 + flutter); ctx.lineTo(-24, -44 + flutter); ctx.lineTo(-10, -56);
    ctx.closePath(); ctx.fill();
  }
  // Head, hair, hat, friendly face.
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(1, -84, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3220';
  ctx.beginPath(); ctx.arc(7, -85, 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(6, -77, 6, 0.15 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  ctx.fillStyle = 'rgba(255,150,130,0.55)';
  ctx.beginPath(); ctx.arc(12, -79, 4.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.ellipse(0, -96, 23, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-14, -96);
  ctx.quadraticCurveTo(-12, -116, 0, -117);
  ctx.quadraticCurveTo(13, -116, 14, -96);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,248,228,0.9)';
  ctx.fillRect(-14, -101, 28, 6);
  ctx.restore();
}

function drawCart() {
  const c = S.cart;
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(c.angle);
  shadow(4, 16, 62, 20);
  // Wheels with spokes.
  for (const [wx, wy] of [[-34, -30], [36, -30], [-34, 32], [36, 32]]) {
    ctx.fillStyle = '#4a3220';
    ctx.beginPath(); ctx.arc(wx, wy, 17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9c9a8';
    ctx.beginPath(); ctx.arc(wx, wy, 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 3.4;
    for (let i = 0; i < 3; i++) {
      const a = c.wheel + i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(wx - Math.cos(a) * 9, wy - Math.sin(a) * 9);
      ctx.lineTo(wx + Math.cos(a) * 9, wy + Math.sin(a) * 9);
      ctx.stroke();
    }
  }
  // Warm wooden body, teal trim, cargo bed.
  const body = ctx.createLinearGradient(0, -34, 0, 34);
  body.addColorStop(0, '#e8935c'); body.addColorStop(1, '#c85a3a');
  ctx.fillStyle = body;
  rr(-56, -32, 116, 64, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(110,55,30,0.65)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#2e8b8b';
  rr(34, -32, 26, 64, 14); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(58, -18, 7, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(58, 18, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a06a42';
  rr(-52, -26, 40, 52, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(90,55,30,0.6)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-52, -12 + i * 14); ctx.lineTo(-12, -12 + i * 14); ctx.stroke(); }
  if (S.quest === 2 && S.stage === 1) {
    ctx.fillStyle = '#fdf3d8'; rr(-48, -18, 30, 36, 5); ctx.fill();
    ctx.strokeStyle = '#c85a3a'; ctx.lineWidth = 3; ctx.stroke();
    text('+', -33, 1, 26, '#d94f3d', 'center', 900);
  }
  // Striped canopy over the seat.
  ctx.fillStyle = '#fdf3d8';
  rr(-8, -36, 46, 72, 16); ctx.fill();
  ctx.save();
  rr(-8, -36, 46, 72, 16); ctx.clip();
  ctx.fillStyle = '#e07a5f';
  for (let i = 0; i < 4; i++) ctx.fillRect(-8 + i * 13, -36, 7, 72);
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,80,50,0.6)'; ctx.lineWidth = 2.6;
  rr(-8, -36, 46, 72, 16); ctx.stroke();
  ctx.restore();
  if (S.driving) {
    drawCharacter(c.x + Math.cos(c.angle) * 16, c.y + Math.sin(c.angle) * 16 + 34, {
      coat: '#2e8b8b', hat: '#f2c14e', skin: '#c98d64', face: Math.cos(c.angle) >= 0 ? 1 : -1, scale: 0.92, scarf: '#e07a5f', seated: true,
    });
  }
}

function drawRouteDots(points, color, radius, spacing = 36) {
  if (!points || points.length < 2) return;
  let carry = (S.time * 90) % spacing;
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, ay] = points[i], [bx, by] = points[i + 1];
    const segLen = Math.hypot(bx - ax, by - ay);
    for (let d = carry; d < segLen; d += spacing) {
      const t = d / segLen;
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      ctx.fillStyle = 'rgba(255,250,235,0.95)';
      ctx.beginPath(); ctx.arc(x, y, radius + 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }
    carry = (carry - segLen) % spacing;
    if (carry < 0) carry += spacing;
  }
}

function drawCollectibles() {
  const spin = Math.abs(Math.cos(S.time * 3.4));
  for (const c of coins) {
    if (c.taken) continue;
    const bobY = Math.sin(S.time * 2.6 + c.x * 0.02) * 4;
    shadow(c.x, c.y + 12, 13, 5);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(c.x, c.y - 12 + bobY, 5 + spin * 9, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c98d2e'; ctx.lineWidth = 2.6; ctx.stroke();
    if (spin > 0.45) text('☀', c.x, c.y - 11 + bobY, 15, '#b97e1e', 'center', 900);
  }
  if (S.quest <= 1) for (const p of petals) {
    if (p.taken) continue;
    const pulse = 0.8 + Math.sin(S.time * 3 + p.x) * 0.2;
    const glow = ctx.createRadialGradient(p.x, p.y - 16, 2, p.x, p.y - 16, 44);
    glow.addColorStop(0, `rgba(255,209,102,${0.8 * pulse})`);
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(p.x, p.y - 16, 44, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + S.time * 0.8;
      ctx.fillStyle = i % 2 ? '#ffb35c' : '#ffd166';
      ctx.beginPath();
      ctx.ellipse(p.x + Math.cos(a) * 13, p.y - 16 + Math.sin(a) * 13, 11, 6.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff3d8';
    ctx.beginPath(); ctx.arc(p.x, p.y - 16, 7, 0, Math.PI * 2); ctx.fill();
  }
  if (S.quest <= 4) for (const s of shards) {
    if (s.taken) continue;
    const bobY = Math.sin(S.time * 2.8 + s.y * 0.02) * 5;
    const glow = ctx.createRadialGradient(s.x, s.y - 20, 2, s.x, s.y - 20, 46);
    glow.addColorStop(0, 'rgba(127,208,220,0.8)');
    glow.addColorStop(1, 'rgba(127,208,220,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, s.y - 20, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#aee6ef';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 48 + bobY);
    ctx.lineTo(s.x + 13, s.y - 18 + bobY);
    ctx.lineTo(s.x, s.y + 2 + bobY);
    ctx.lineTo(s.x - 13, s.y - 18 + bobY);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3798b5'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(s.x, s.y - 20 + bobY, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (S.quest === 2 && S.stage === 0) {
    shadow(700, 2212, 34, 11);
    ctx.fillStyle = '#fdf3d8'; rr(668, 2156, 64, 52, 7); ctx.fill();
    ctx.strokeStyle = '#c85a3a'; ctx.lineWidth = 4; ctx.stroke();
    text('+', 700, 2184, 40, '#d94f3d', 'center', 900);
    text('MEDICINE', 700, 2142, 15, INK, 'center', 900);
  }
}

const LABEL_DY = { lighthouse: -348, windmill: -262, mesa: -318, festival: -236, shrine: -150, falls: -196, peaks: -330, lake: 330 };
function drawLandmarkLabels(view) {
  for (const l of LANDMARKS) {
    if (l.x < view.x0 - 160 || l.x > view.x1 + 160 || l.y < view.y0 - 200 || l.y > view.y1 + 160) continue;
    const y = l.y + (LABEL_DY[l.id] || -96);
    ctx.font = '800 16px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(l.name).width + 30;
    ctx.fillStyle = 'rgba(255,248,228,0.92)';
    rr(l.x - w / 2, y - 15, w, 30, 15); ctx.fill();
    ctx.strokeStyle = 'rgba(160,110,60,0.7)'; ctx.lineWidth = 2; ctx.stroke();
    text(l.name, l.x, y + 1, 16, INK, 'center', 800);
  }
}

function drawWorld() {
  ctx.fillStyle = '#8fd8e2';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(S.zoom, S.zoom);
  ctx.translate(-S.cam.x, -S.cam.y);
  ctx.drawImage(terrain, 0, 0);
  const halfW = VIEW_W / 2 / S.zoom + 220, halfH = VIEW_H / 2 / S.zoom + 260;
  const view = { x0: S.cam.x - halfW, x1: S.cam.x + halfW, y0: S.cam.y - halfH, y1: S.cam.y + halfH };
  const inView = (x, y, m = 160) => x > view.x0 - m && x < view.x1 + m && y > view.y0 - m && y < view.y1 + m;

  drawPeaksAndFalls();
  drawRouteDots(S.route, S.waypoint ? '#2e8b8b' : '#e07a2e', 6.4);
  if (S.waypoint) {
    const w = S.waypoint;
    ctx.strokeStyle = '#2e6f8e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(w.x, w.y); ctx.lineTo(w.x, w.y - 62); ctx.stroke();
    ctx.fillStyle = '#2e8b8b';
    ctx.beginPath();
    ctx.moveTo(w.x, w.y - 62); ctx.lineTo(w.x + 40, w.y - 50); ctx.lineTo(w.x, w.y - 38);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(46,139,139,0.7)'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.ellipse(w.x, w.y, 26 + Math.sin(S.time * 4) * 5, 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
  drawCollectibles();

  // Depth-sorted entities so the courier walks behind roofs and canopies.
  const ents = [];
  for (const d of decor) if (inView(d.x, d.y)) ents.push({ y: d.y, draw: () => drawTree(d) });
  for (const h of HOUSES) if (inView(h.x, h.y, 260)) ents.push({ y: h.y + h.h / 2, draw: () => drawHouse(h) });
  ents.push({ y: 2110, draw: () => drawLighthouse(345, 2110) });
  ents.push({ y: 1120, draw: () => drawWindmill(1640, 1120) });
  ents.push({ y: 620, draw: () => drawLookout(2980, 620) });
  ents.push({ y: 1690, draw: () => drawGrandLantern(2080, 1690) });
  for (const b of bells) ents.push({ y: b.y, draw: () => drawBell(b) });
  ents.push({ y: S.cart.y + 20, draw: drawCart });
  for (const n of npcs) {
    if (!inView(n.x, n.y)) continue;
    ents.push({
      y: n.y,
      draw: () => {
        const isTarget = (S.quest === 0 && ((S.stage === 0 && n.id === 'mira') || (S.stage === 1 && n.id === 'bram')))
          || (S.quest === 1 && S.stage === 1 && n.id === 'mira')
          || (S.quest === 2 && S.stage === 1 && n.id === 'ana')
          || (S.quest === 4 && S.stage === 1 && n.id === 'suki');
        if (isTarget) {
          const bobY = Math.sin(S.time * 4.4) * 6;
          ctx.fillStyle = '#e07a2e';
          ctx.beginPath(); ctx.arc(n.x, n.y - 148 + bobY, 15, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#fff8e4'; ctx.lineWidth = 3; ctx.stroke();
          text('!', n.x, n.y - 147 + bobY, 22, '#fff8e4', 'center', 900);
        }
        drawCharacter(n.x, n.y, {
          coat: n.coat, hat: n.hat, skin: n.skin, face: n.face, walk: n.walk,
          moving: Math.hypot(n.tx - n.x, n.ty - n.y) > 14 && !SHOT, scale: 0.94,
        });
        if (dist(n, S.player) < 330) {
          ctx.font = '800 14px "Trebuchet MS", sans-serif';
          const w = ctx.measureText(n.name).width + 22;
          ctx.fillStyle = 'rgba(255,248,228,0.9)';
          rr(n.x - w / 2, n.y - 140, w, 24, 12); ctx.fill();
          text(n.name, n.x, n.y - 127, 14, INK, 'center', 800);
        }
      },
    });
  }
  if (!S.driving) {
    ents.push({
      y: S.player.y,
      draw: () => drawCharacter(S.player.x, S.player.y - Math.sin(Math.min(1, S.hop) * Math.PI) * 26, {
        coat: '#2e8b8b', hat: '#f2c14e', skin: '#c98d64', face: S.player.face,
        walk: S.player.walk, moving: S.player.moving, scale: 1.13, satchel: true, scarf: '#e07a5f',
      }),
    });
  }
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) e.draw();
  drawFestivalStrings();
  drawLandmarkLabels(view);

  // Objective star in the world.
  const obj = objective();
  if (S.quest < 6) {
    const bobY = Math.sin(S.time * 4) * 8;
    ctx.strokeStyle = 'rgba(224,122,46,0.85)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(obj.x, obj.y + 8, 40 + Math.sin(S.time * 4) * 7, 15, 0, 0, Math.PI * 2); ctx.stroke();
    text('★', obj.x, obj.y - 96 + bobY, 46, '#e07a2e', 'center', 900);
    ctx.strokeStyle = 'rgba(255,248,228,0.9)'; ctx.lineWidth = 2;
  }
  for (const p of S.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Warm sunlight wash and a soft vignette.
  const sun = ctx.createRadialGradient(1080, 60, 60, 1080, 60, 900);
  sun.addColorStop(0, 'rgba(255,236,170,0.34)');
  sun.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = sun; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const vig = ctx.createRadialGradient(640, 360, 420, 640, 360, 860);
  vig.addColorStop(0, 'rgba(120,70,30,0)');
  vig.addColorStop(1, 'rgba(120,70,30,0.16)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// ---- HUD -----------------------------------------------------------------
function drawTaskPanel() {
  const q = QUESTS[Math.min(S.quest, 5)];
  const obj = objective();
  const d = Math.round(Math.hypot(S.player.x - obj.x, S.player.y - obj.y) / 10);
  panel(18, 18, 344, 142);
  ctx.fillStyle = '#e07a2e';
  rr(18, 18, 344, 36, 16); ctx.fill();
  ctx.fillRect(18, 38, 344, 16);
  text(S.quest >= 6 ? '★  FREE ROAM' : `★  TASK ${S.quest + 1} OF 6`, 36, 37, 17, '#fff8e4', 'left', 900);
  text(q.title, 36, 74, 23, INK, 'left', 900);
  const desc = S.quest >= 6 ? 'The Grand Lantern burns. The vale is yours, courier.'
    : q.desc[Math.min(S.stage, q.desc.length - 1)]
      + (S.quest === 1 && S.stage === 0 ? `  (${S.petals}/5)` : '')
      + (S.quest === 3 ? `  (${S.bellsRung}/3)` : '')
      + (S.quest === 4 && S.stage === 0 ? `  (${S.shards}/8)` : '');
  wrap(desc, 36, 102, 268, 16.5, '#6b4a2e', 21, 700);
  if (S.quest < 6) {
    const ang = Math.atan2(obj.y - S.player.y, obj.x - S.player.x);
    ctx.save();
    ctx.translate(326, 114); ctx.rotate(ang);
    ctx.fillStyle = '#e07a2e';
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-8, -8); ctx.lineTo(-3, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
    text(`${d} m`, 326, 138, 15, '#6b4a2e', 'center', 800);
  }
}

const MINI = { x: 992, y: 18, w: 270, h: 196 };
function drawMinimap() {
  panel(MINI.x - 8, MINI.y - 8, MINI.w + 16, MINI.h + 44);
  ctx.save();
  rr(MINI.x, MINI.y, MINI.w, MINI.h, 12); ctx.clip();
  ctx.drawImage(terrain, MINI.x, MINI.y, MINI.w, MINI.h);
  const mx = (x) => MINI.x + x / WORLD_W * MINI.w;
  const my = (y) => MINI.y + y / WORLD_H * MINI.h;
  // Route dots on the minimap.
  ctx.fillStyle = '#e07a2e';
  for (let i = 0; i < S.route.length - 1; i++) {
    const [ax, ay] = S.route[i], [bx, by] = S.route[i + 1];
    const steps = Math.max(1, Math.floor(Math.hypot(bx - ax, by - ay) / 130));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      ctx.beginPath(); ctx.arc(mx(ax + (bx - ax) * t), my(ay + (by - ay) * t), 3.1, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,248,228,0.92)';
  for (const l of LANDMARKS) {
    ctx.beginPath(); ctx.arc(mx(l.x), my(l.y), 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a06a42'; ctx.lineWidth = 1.6; ctx.stroke();
  }
  const obj = objective();
  if (S.quest < 6) text('★', mx(obj.x), my(obj.y) - 2, 20, '#e07a2e', 'center', 900);
  if (S.waypoint) text('⚑', mx(S.waypoint.x), my(S.waypoint.y) - 2, 17, '#2e6f8e', 'center', 900);
  // Player arrow.
  ctx.save();
  ctx.translate(mx(S.player.x), my(S.player.y));
  ctx.rotate(S.driving ? S.cart.angle : S.player.angle);
  ctx.fillStyle = '#d94f3d';
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -6.4); ctx.lineTo(-3.4, 0); ctx.lineTo(-7, 6.4); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff8e4'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,110,60,0.8)'; ctx.lineWidth = 2;
  rr(MINI.x, MINI.y, MINI.w, MINI.h, 12); ctx.stroke();
  // Landmark labels: the nearest few, so the map stays readable.
  const sorted = [...LANDMARKS].sort((a, b) => dist2(S.player, a) - dist2(S.player, b));
  const labelled = [];
  for (const l of sorted) {
    if (labelled.length >= 5) break;
    const sx = MINI.x + l.x / WORLD_W * MINI.w, sy = MINI.y + l.y / WORLD_H * MINI.h;
    if (labelled.some(([lx, ly]) => Math.abs(lx - sx) < 62 && Math.abs(ly - sy) < 21)) continue;
    labelled.push([sx, sy]);
    const x = MINI.x + l.x / WORLD_W * MINI.w;
    const y = MINI.y + l.y / WORLD_H * MINI.h;
    ctx.font = '800 11.5px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(l.name).width;
    const lx = Math.max(MINI.x + w / 2 + 3, Math.min(MINI.x + MINI.w - w / 2 - 3, x));
    ctx.fillStyle = 'rgba(255,248,228,0.88)';
    rr(lx - w / 2 - 5, y - 20, w + 10, 16, 8); ctx.fill();
    text(l.name, lx, y - 11.5, 11.5, INK, 'center', 800);
  }
  text('VALE MAP', MINI.x + 6, MINI.y + MINI.h + 20, 16, INK, 'left', 900);
  text('press M for the full map', MINI.x + MINI.w - 4, MINI.y + MINI.h + 20, 13.5, '#6b4a2e', 'right', 700);
}

function drawStatusBar() {
  panel(18, 622, 330, 80);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(48, 650, 15, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c98d2e'; ctx.lineWidth = 3; ctx.stroke();
  text('☀', 48, 651, 17, '#b97e1e', 'center', 900);
  text(`${S.coins}`, 72, 651, 24, INK, 'left', 900);
  text('coins', 116, 652, 14.5, '#6b4a2e', 'left', 700);
  const ups = [['Swift Boots', S.upgrades.boots], ['Honey Flask', S.upgrades.flask], ['Turbo Coil', S.upgrades.turbo]];
  ups.forEach(([name, owned], i) => {
    const x = 214 + i * 50;
    ctx.fillStyle = owned ? '#ffd166' : 'rgba(180,160,130,0.4)';
    ctx.beginPath(); ctx.arc(x, 650, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = owned ? '#c98d2e' : 'rgba(140,120,95,0.6)'; ctx.lineWidth = 2.4; ctx.stroke();
    text(['👢', '🍯', '🌀'][i], x, 651, 17, INK, 'center', 700);
    if (owned) text(name.split(' ')[1], x, 650 + 0, 1, 'transparent', 'center', 700);
  });
  // Stamina.
  text('Stamina', 36, 686, 13.5, '#6b4a2e', 'left', 800);
  const maxStamina = S.upgrades.flask ? 160 : 100;
  ctx.fillStyle = 'rgba(160,130,90,0.35)';
  rr(104, 678, 224, 15, 8); ctx.fill();
  ctx.fillStyle = S.stamina > 24 ? '#74b356' : '#e07a2e';
  rr(104, 678, 224 * Math.max(0, Math.min(1, S.stamina / maxStamina)), 15, 8); ctx.fill();
}

function drawButtons() {
  for (const b of BUTTONS) {
    const active = (b.id === 'map' && S.mode === 'map') || (b.id === 'help' && S.mode === 'help') || (b.id === 'pause' && S.mode === 'pause');
    ctx.fillStyle = active ? '#e07a2e' : 'rgba(255,248,228,0.94)';
    rr(b.x - 36, b.y - 23, 72, 46, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(160,110,60,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    text(b.label, b.x, b.y - 7, 15.5, active ? '#fff8e4' : INK, 'center', 900);
    text(`[ ${b.key} ]`, b.x, b.y + 12, 12, active ? '#ffe9c9' : '#8a6a48', 'center', 800);
  }
}

function drawPromptAndToast() {
  if (S.prompt && S.mode === 'play' && !S.dialogue) {
    const label = `[ E ]  ${S.prompt.label}`;
    ctx.font = '800 19px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(label).width + 44;
    panel(640 - w / 2, 648, w, 46);
    text(label, 640, 672, 19, INK, 'center', 800);
  } else if (S.mode === 'play' && !S.dialogue) {
    text('WASD move · Shift run · Space dash · E talk / drive · click sets a waypoint · M map',
      640, 694, 15.5, 'rgba(74,50,32,0.92)', 'center', 800);
  }
  if (S.toast) {
    const a = Math.min(1, S.toast.t / 0.6);
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '900 27px "Trebuchet MS", sans-serif';
    const w = Math.max(ctx.measureText(S.toast.text).width, 320) + 64;
    panel(640 - w / 2, 158, w, S.toast.sub ? 84 : 58);
    text(S.toast.text, 640, S.toast.sub ? 188 : 187, 27, '#b85a1e', 'center', 900);
    if (S.toast.sub) text(S.toast.sub, 640, 220, 16.5, '#6b4a2e', 'center', 700);
    ctx.restore();
  }
}

function drawDialogue() {
  if (!S.dialogue) return;
  panel(220, 528, 840, 138);
  ctx.fillStyle = '#2e8b8b';
  rr(220, 528, 840, 40, 16); ctx.fill();
  ctx.fillRect(220, 550, 840, 18);
  text(S.dialogue.name, 252, 549, 20, '#fff8e4', 'left', 900);
  wrap(S.dialogue.lines[S.dialogue.idx], 252, 596, 770, 21, INK, 28, 650);
  text(S.dialogue.idx < S.dialogue.lines.length - 1 ? '[ E ] continue ▸' : '[ E ] close',
    1028, 644, 15.5, '#8a6a48', 'right', 800);
}

function drawFullMap() {
  ctx.fillStyle = 'rgba(74,50,32,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(MAP_RECT.x - 26, 34, MAP_RECT.w + 52, 676);
  text('🗺  THE SUNFALL VALE', 640, 62, 27, INK, 'center', 900);
  ctx.save();
  rr(MAP_RECT.x, MAP_RECT.y, MAP_RECT.w, MAP_RECT.h, 14); ctx.clip();
  ctx.drawImage(terrain, MAP_RECT.x, MAP_RECT.y, MAP_RECT.w, MAP_RECT.h);
  const mx = (x) => MAP_RECT.x + x / WORLD_W * MAP_RECT.w;
  const my = (y) => MAP_RECT.y + y / WORLD_H * MAP_RECT.h;
  // The dotted route, drawn the way the courier walks it.
  for (let i = 0; i < S.route.length - 1; i++) {
    const [ax, ay] = S.route[i], [bx, by] = S.route[i + 1];
    const steps = Math.max(1, Math.floor(Math.hypot(bx - ax, by - ay) / 95));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      ctx.fillStyle = '#e07a2e';
      ctx.beginPath(); ctx.arc(mx(ax + (bx - ax) * t), my(ay + (by - ay) * t), 4.4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,248,228,0.9)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
  }
  const obj = objective();
  if (S.quest < 6) text('★', mx(obj.x), my(obj.y) - 4, 34, '#e07a2e', 'center', 900);
  if (S.waypoint) text('⚑', mx(S.waypoint.x), my(S.waypoint.y) - 4, 30, '#2e6f8e', 'center', 900);
  ctx.save();
  ctx.translate(mx(S.player.x), my(S.player.y));
  ctx.rotate(S.driving ? S.cart.angle : S.player.angle);
  ctx.fillStyle = '#d94f3d';
  ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-10, -9); ctx.lineTo(-5, 0); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff8e4'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,110,60,0.85)'; ctx.lineWidth = 2.6;
  rr(MAP_RECT.x, MAP_RECT.y, MAP_RECT.w, MAP_RECT.h, 14); ctx.stroke();
  // Every landmark named on the parchment.
  const mx2 = (x) => MAP_RECT.x + x / WORLD_W * MAP_RECT.w;
  const my2 = (y) => MAP_RECT.y + y / WORLD_H * MAP_RECT.h;
  for (const l of LANDMARKS) {
    ctx.font = '800 15px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(l.name).width;
    const x = Math.max(MAP_RECT.x + w / 2 + 8, Math.min(MAP_RECT.x + MAP_RECT.w - w / 2 - 8, mx2(l.x)));
    const y = Math.max(MAP_RECT.y + 24, my2(l.y) - 16);
    ctx.fillStyle = 'rgba(255,248,228,0.92)';
    rr(x - w / 2 - 8, y - 13, w + 16, 26, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(160,110,60,0.65)'; ctx.lineWidth = 1.8; ctx.stroke();
    text(l.name, x, y + 1, 15, INK, 'center', 800);
    ctx.fillStyle = '#c85a3a';
    ctx.beginPath(); ctx.arc(mx2(l.x), my2(l.y), 5.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff8e4'; ctx.lineWidth = 2; ctx.stroke();
  }
  text('Click anywhere to set a waypoint — the dotted route redraws itself.  [ M ] close',
    640, MAP_RECT.y + MAP_RECT.h - 6, 16, '#6b4a2e', 'center', 800);
}

function drawOverlayCard(title, lines, footer) {
  ctx.fillStyle = 'rgba(74,50,32,0.42)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(340, 118, 600, 484);
  let titleSize = 40;
  ctx.font = `900 ${titleSize}px "Trebuchet MS", sans-serif`;
  while (ctx.measureText(title).width > 556 && titleSize > 22) {
    titleSize -= 2;
    ctx.font = `900 ${titleSize}px "Trebuchet MS", sans-serif`;
  }
  text(title, 640, 176, titleSize, '#b85a1e', 'center', 900);
  let y = 238;
  for (const line of lines) {
    if (line === '') { y += 16; continue; }
    text(line, 640, y, 19, INK, 'center', 650);
    y += 33;
  }
  ctx.fillStyle = '#e07a2e';
  rr(490, 516, 300, 54, 16); ctx.fill();
  text(footer, 640, 544, 20, '#fff8e4', 'center', 900);
}

function render() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#f7e3b8';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  drawWorld();
  if (S.mode !== 'title') {
    drawTaskPanel();
    drawMinimap();
    drawStatusBar();
    drawButtons();
    drawPromptAndToast();
    drawDialogue();
  }
  if (S.mode === 'map') drawFullMap();
  if (S.mode === 'title') {
    drawOverlayCard('☀ SUNFALL VALE ☀', [
      'Lantern Courier of the Open Vale',
      '',
      'Cross one bright valley on foot or by sun-cart.',
      'Follow the dotted route, talk to the townsfolk,',
      'and finish six tasks from harbor to mesa',
      'before lighting the Grand Lantern.',
      '',
      'WASD / arrows — move        Shift — run',
      'Space — dash        E — talk · drive · ring',
      'Mouse click — set a waypoint        M — vale map',
    ], '▶  Start delivering  (Enter)');
  }
  if (S.mode === 'pause') {
    drawOverlayCard('Paused', [
      'The vale waits, courier.',
      '',
      `Task ${Math.min(S.quest + 1, 6)} of 6 · ${S.coins} sun coins`,
      '',
      '[ P ] resume        [ R ] restart the day',
      '[ H ] help        [ N ] sound on / off',
    ], '[ P ] Resume');
  }
  if (S.mode === 'help') {
    drawOverlayCard('How to play', [
      'WASD / arrow keys — walk and drive',
      'Shift — run (watch your stamina)',
      'Space — dash-hop        E — talk, drive, ring, light',
      'Mouse click — drop a waypoint on the land',
      'Right-click — clear the waypoint',
      'M — full vale map (click it to set a waypoint)',
      'Mouse wheel — zoom        P — pause        N — sound',
      '',
      'Six tasks cross the whole vale. The sun-cart by',
      'the harbor road is yours — it beats walking.',
    ], '[ H ] Back to the vale');
  }
  if (S.mode === 'win') {
    const mins = Math.floor(S.runTime / 60), secs = Math.floor(S.runTime % 60);
    drawOverlayCard('★ THE GRAND LANTERN BURNS ★', [
      'Every wish in the vale rises with the light.',
      'You crossed harbor, pinewood, mesa and lake,',
      'and the road remembers your name, courier.',
      '',
      `Sun coins gathered: ${S.coins}`,
      `Delivery time: ${mins} min ${String(secs).padStart(2, '0')} s`,
      '',
      '[ Enter ] keep exploring the vale',
      '[ R ] start a new day',
    ], '★  Free roam  (Enter)');
  }
}

// ---- screenshot staging (deterministic, real game state) -----------------
function stageShot(name) {
  S.mode = 'play';
  S.time = 12.5;
  if (name === 'cover') {
    S.quest = 2; S.stage = 0; S.coins = 47;
    S.upgrades.boots = true; S.upgrades.flask = true;
    S.player.x = 1170; S.player.y = 1690; S.player.face = -1; S.player.angle = Math.PI * 0.82;
    S.cart.x = 1370; S.cart.y = 1752; S.cart.angle = -0.55;
    const mira = npcById('mira'); mira.x = 1072; mira.y = 1618; mira.face = 1;
    S.cam.x = 1010; S.cam.y = 1696; S.zoom = 0.8;
    S.route = routeBetween(S.player.x, S.player.y, 700, 2200);
    S.toast = null;
  } else if (name === 'vehicle') {
    S.quest = 2; S.stage = 1; S.coins = 63;
    S.upgrades.boots = true; S.upgrades.flask = true;
    S.driving = true;
    S.cart.x = 2720; S.cart.y = 1900; S.cart.angle = 0; S.cart.speed = 520; S.cart.wheel = 4;
    S.player.x = 2720; S.player.y = 1900; S.player.angle = 0;
    for (let i = 0; i < 22; i++) S.particles.push({ x: 2720 - 62 - i * 21, y: 1926 + (i % 3) * 8, vx: -30, vy: -14, life: 1.6, t: i * 0.03, color: 'rgba(240,222,180,0.85)', r: 8 + (i % 4) * 3, grav: 0 });
    S.cam.x = 2830; S.cam.y = 1860; S.zoom = 0.92;
    S.route = routeBetween(2720, 1900, npcById('ana').x, npcById('ana').y);
    S.toast = null;
  } else if (name === 'mesa') {
    S.quest = 3; S.stage = 0; S.coins = 118; S.bellsRung = 0;
    S.upgrades = { boots: true, flask: true, turbo: true };
    S.player.x = 2860; S.player.y = 730; S.player.face = 1; S.player.angle = -0.5;
    S.cart.x = 2760; S.cart.y = 820; S.cart.angle = -0.7;
    const ana = npcById('ana'); ana.x = 2960; ana.y = 720; ana.face = -1;
    S.cam.x = 2920; S.cam.y = 760; S.zoom = 0.94;
    S.route = routeBetween(S.player.x, S.player.y, bells[0].x, bells[0].y);
    S.dialogue = { name: 'Lookout Ana', lines: ['Medicine, all the way from the harbor to Mesa Roja. From up here, courier, the whole vale is yours.'], idx: 0 };
    S.toast = null;
  } else if (name === 'map') {
    S.quest = 4; S.stage = 0; S.coins = 141; S.shards = 3;
    S.upgrades = { boots: true, flask: true, turbo: true };
    S.player.x = 2080; S.player.y = 1800; S.player.angle = 0.4; S.cam.x = 2080; S.cam.y = 1800;
    S.waypoint = { x: 2980, y: 640 };
    S.route = routeBetween(S.player.x, S.player.y, 2980, 640);
    S.mode = 'map';
    S.toast = null;
  }
  S.prompt = nearestPrompt();
}
if (SHOT) stageShot(SHOT);
// Playtest staging: the map screenshot's state, but fully simulated, so a
// headless driver can play the final leg with real input.
if (params.get('stage') === 'finale') {
  stageShot('map');
  S.mode = 'play';
  S.waypoint = null;
  S.routeTimer = 0;
}

// Test hook: read-only snapshot for headless playtests.
window.__vale = {
  get state() {
    return {
      mode: S.mode, quest: S.quest, stage: S.stage, coins: S.coins,
      petals: S.petals, shards: S.shards, bellsRung: S.bellsRung,
      driving: S.driving, won: S.won, dialogue: S.dialogue ? S.dialogue.name : null,
      player: { x: Math.round(S.player.x), y: Math.round(S.player.y) },
      cart: { x: Math.round(S.cart.x), y: Math.round(S.cart.y), speed: Math.round(S.cart.speed), angle: S.cart.angle },
      waypoint: S.waypoint, routePoints: S.route.length, route: S.route, objective: objective(),
      upgrades: { ...S.upgrades }, stamina: Math.round(S.stamina),
      prompt: S.prompt ? S.prompt.label : null,
    };
  },
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!SHOT) update(dt);
  else { S.time += dt; for (const p of S.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; } }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
