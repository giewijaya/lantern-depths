// Lantern Depths — a maze escape.
// You are a lantern-bearer descending five dark depths. Each depth is a fresh
// procedural maze: explore it (your map fills as you go), collect gems, find
// the brass key that unchains the exit gate, keep your lantern fed with oil,
// and do not let the shades — which hunt by scent through the corridors —
// catch you. Every run is timed and counted; speed, thrift and a full map
// all feed the score. Keyboard (WASD/arrows, Shift to sprint) and mouse
// (click a corridor and you pathfind there) both work, offline, no libraries.

import { makeRng } from './random.js';
import { generateMaze, distanceField, findPath, pickCell, farthestCell, openNeighbors, DIRS } from './maze.js';
import { levelConfig } from './levels.js';
import { drawScene, mazeGeometry, VIEW_W, VIEW_H } from './render.js';
import { initAudio, toggleMute, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const baseSeed = params.get('seed') || 'lantern-depths';

const state = {
  screen: 'title',
  level: 1,
  config: levelConfig(1),
  maze: null,
  geometry: null,
  player: { x: 0, y: 0, px: 0, py: 0, tx: 0, ty: 0, facing: 1 },
  exit: { x: 0, y: 0 },
  key: null,
  hasKey: false,
  gems: [],
  gemsTaken: 0,
  flasks: [],
  traps: [],
  shades: [],
  explored: new Set(),
  visible: new Set(),
  path: [],
  time: 0,
  moves: 0,
  score: 0,
  hearts: 3,
  oil: 100,
  lightRadius: 4.6,
  invuln: 0,
  shake: 0,
  banner: '',
  bannerT: 0,
  particles: [],
  floaters: [],
  stars: 0,
  loseReason: '',
  keys: new Set(),
  sprint: false,
};

function announce(msg) { if (statusEl) statusEl.textContent = msg; }

function banner(str, seconds = 2.6) {
  state.banner = str;
  state.bannerT = seconds;
  announce(str);
}

function setupLevel(level) {
  const config = levelConfig(level);
  const rng = makeRng(`${baseSeed}-depth-${level}`);
  const maze = generateMaze(config.cols, config.rows, rng, 0.32 + level * 0.03);
  const dist = distanceField(maze, 0, 0);
  const used = new Set([0]);
  const claim = (cell) => { if (cell) used.add(cell.y * maze.cols + cell.x); return cell; };

  const exit = claim(farthestCell(maze, dist, used));
  const exitDist = distanceField(maze, exit.x, exit.y);
  // The key sits in a dead end that is a genuine detour: far from start and
  // not on the exit's doorstep.
  let key = null;
  if (config.needsKey) {
    const maxD = Math.max(...dist);
    key = claim(pickCell(maze, dist, rng, { minDist: Math.floor(maxD * 0.45), deadEnd: true, avoid: used }))
      || claim(pickCell(maze, dist, rng, { minDist: Math.floor(maxD * 0.4), avoid: used }));
  }
  const gems = [];
  for (let i = 0; i < config.gems; i++) {
    const cell = claim(pickCell(maze, dist, rng, { minDist: 4, deadEnd: i % 2 === 0, avoid: used }))
      || claim(pickCell(maze, dist, rng, { minDist: 3, avoid: used }));
    if (cell) gems.push({ x: cell.x, y: cell.y, taken: false });
  }
  const flasks = [];
  for (let i = 0; i < 3; i++) {
    const cell = claim(pickCell(maze, dist, rng, { minDist: 6, avoid: used }));
    if (cell) flasks.push({ x: cell.x, y: cell.y, taken: false });
  }
  const traps = [];
  for (let i = 0; i < config.traps; i++) {
    const cell = claim(pickCell(maze, dist, rng, { minDist: 5, avoid: used }));
    if (cell) traps.push({ x: cell.x, y: cell.y, armed: true, cooldown: 0 });
  }
  const shades = [];
  for (let i = 0; i < config.shades; i++) {
    const cell = claim(pickCell(maze, dist, rng, { minDist: Math.floor(Math.max(...dist) * 0.55), avoid: used }))
      || claim(pickCell(maze, dist, rng, { minDist: 8, avoid: used }));
    if (cell) {
      shades.push({
        x: cell.x, y: cell.y, px: cell.x, py: cell.y, tx: cell.x, ty: cell.y,
        spawnX: cell.x, spawnY: cell.y, hunting: false, repath: rng.range(0, 0.4),
        phase: rng.range(0, 6.28), whisper: 0,
      });
    }
  }
  void exitDist;

  Object.assign(state, {
    level, config, maze,
    player: { x: 0, y: 0, px: 0, py: 0, tx: 0, ty: 0, facing: 1 },
    exit: { x: exit.x, y: exit.y },
    key: key ? { x: key.x, y: key.y, taken: false } : null,
    hasKey: false,
    gems, gemsTaken: 0, flasks, traps, shades,
    explored: new Set(), visible: new Set(), path: [],
    time: 0, moves: 0, hearts: 3, oil: 100, invuln: 0, shake: 0,
    particles: [], floaters: [], stars: 0, loseReason: '', scoreAtStart: state.score,
  });
  updateVisibility();
  announce(`${config.theme.sub}: ${config.theme.name}. Find ${config.needsKey ? 'the brass key, then ' : ''}the exit gate.`);
}

function updateVisibility() {
  state.lightRadius = 2.1 + (state.oil / 100) * 2.7;
  state.visible.clear();
  const { px, py } = state.player;
  const r = state.lightRadius;
  for (const cell of state.maze.cells) {
    const d = Math.hypot(cell.x - px, cell.y - py);
    if (d <= r) {
      const idx = cell.y * state.maze.cols + cell.x;
      state.visible.add(idx);
      state.explored.add(idx);
    }
  }
}

function burst(x, y, color, n = 16) {
  const g = state.geometry || mazeGeometry(state.maze);
  const cx = g.ox + (x + 0.5) * g.cell;
  const cy = g.oy + (y + 0.5) * g.cell;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 30 + Math.random() * 110;
    state.particles.push({
      x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
      r: 2 + Math.random() * 3, color, life: 0.7, maxLife: 0.7,
    });
  }
}

function floater(x, y, str, color = '#ffd76a') {
  const g = state.geometry || mazeGeometry(state.maze);
  state.floaters.push({
    x: g.ox + (x + 0.5) * g.cell, y: g.oy + y * g.cell,
    str, color, life: 1.4,
  });
}

function tryStep(dx, dy) {
  const p = state.player;
  if (p.px !== p.tx || p.py !== p.ty) return false;
  const cell = state.maze.at(p.x, p.y);
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  if (!dir || cell.walls[dir.wall]) {
    if (!state.bumpAt || performance.now() - state.bumpAt > 220) { sfx.bump(); state.bumpAt = performance.now(); }
    return false;
  }
  p.tx = p.x + dx;
  p.ty = p.y + dy;
  if (dx !== 0) p.facing = dx;
  return true;
}

function onArrive() {
  const p = state.player;
  p.x = p.tx; p.y = p.ty;
  state.moves++;
  sfx.step();
  for (const gem of state.gems) {
    if (!gem.taken && gem.x === p.x && gem.y === p.y) {
      gem.taken = true;
      state.gemsTaken++;
      state.score += 100;
      sfx.gem(state.gemsTaken);
      burst(p.x, p.y, '#57d7f2');
      floater(p.x, p.y, '+100', '#7fe3ff');
    }
  }
  for (const flask of state.flasks) {
    if (!flask.taken && flask.x === p.x && flask.y === p.y) {
      flask.taken = true;
      state.oil = Math.min(100, state.oil + 45);
      state.score += 25;
      sfx.oil();
      burst(p.x, p.y, '#ffb347', 12);
      floater(p.x, p.y, '+ OIL', '#ffb347');
    }
  }
  if (state.key && !state.key.taken && state.key.x === p.x && state.key.y === p.y) {
    state.key.taken = true;
    state.hasKey = true;
    state.score += 150;
    sfx.key();
    burst(p.x, p.y, '#ffd76a', 26);
    banner('BRASS KEY FOUND — THE GATE IS OPEN');
  }
  for (const trap of state.traps) {
    if (trap.armed && trap.x === p.x && trap.y === p.y) {
      trap.armed = false;
      trap.cooldown = 3;
      hurt('The spikes bite!');
    }
  }
  if (p.x === state.exit.x && p.y === state.exit.y) {
    if (state.config.needsKey && !state.hasKey) {
      banner('CHAINED SHUT — FIND THE BRASS KEY');
      sfx.bump();
    } else {
      winLevel();
    }
  }
  updateVisibility();
}

function hurt(reason) {
  if (state.invuln > 0 || state.screen !== 'playing') return;
  state.hearts--;
  state.invuln = 2;
  state.shake = 1;
  sfx.hurt();
  burst(state.player.x, state.player.y, '#ff6b81', 20);
  if (state.hearts <= 0) {
    state.screen = 'lost';
    state.loseReason = reason === 'A shade caught you!' ? 'The shades dragged the light down.' : 'One trap too many in the dark.';
    sfx.lose();
  } else {
    banner(`${reason}  ${state.hearts} ${state.hearts === 1 ? 'heart' : 'hearts'} left`);
  }
}

function winLevel() {
  const timeBonus = Math.max(0, Math.round((state.config.parSeconds - state.time) * 5));
  const mapBonus = Math.round((state.explored.size / state.maze.cells.length) * 200);
  state.score += 500 + timeBonus + mapBonus + state.hearts * 100;
  state.stars = 1 + (state.time <= state.config.parSeconds ? 1 : 0) + (state.hearts === 3 ? 1 : 0);
  state.screen = 'won';
  sfx.gate();
  sfx.win();
  burst(state.exit.x, state.exit.y, '#8affbe', 42);
  burst(state.exit.x, state.exit.y, '#ffd76a', 30);
  announce(`Depth cleared in ${Math.round(state.time)} seconds and ${state.moves} moves.`);
}

function updateShades(dt) {
  const p = state.player;
  for (const shade of state.shades) {
    const dx = shade.tx - shade.px;
    const dy = shade.ty - shade.py;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.02) {
      shade.x = shade.tx; shade.y = shade.ty;
      shade.px = shade.x; shade.py = shade.y;
      shade.repath -= dt;
      if (shade.repath <= 0) {
        shade.repath = 0.35;
        const scent = findPath(state.maze, shade.x, shade.y, p.x, p.y);
        shade.hunting = !!scent && scent.length <= 8;
        if (shade.hunting && scent.length) {
          shade.tx = scent[0].x; shade.ty = scent[0].y;
          if (scent.length <= 4 && shade.whisper <= 0) { sfx.shadeNear(); shade.whisper = 4; }
        } else {
          const options = openNeighbors(state.maze, shade.x, shade.y);
          if (options.length) {
            const next = options[Math.floor(Math.random() * options.length)];
            shade.tx = next.x; shade.ty = next.y;
          }
        }
      }
    } else {
      const speed = shade.hunting ? state.config.shadeSpeed : state.config.shadeSpeed * 0.55;
      const step = Math.min(dist, speed * dt);
      shade.px += (dx / dist) * step;
      shade.py += (dy / dist) * step;
    }
    shade.whisper = Math.max(0, shade.whisper - dt);
    if (Math.hypot(shade.px - p.px, shade.py - p.py) < 0.55 && state.invuln <= 0) {
      hurt('A shade caught you!');
      shade.x = shade.spawnX; shade.y = shade.spawnY;
      shade.px = shade.x; shade.py = shade.y;
      shade.tx = shade.x; shade.ty = shade.y;
      shade.hunting = false;
    }
  }
}

function update(dt) {
  state.bannerT = Math.max(0, state.bannerT - dt);
  state.shake = Math.max(0, state.shake - dt * 2.4);
  state.invuln = Math.max(0, state.invuln - dt);
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 160 * dt; pt.life -= dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) { f.y -= 34 * dt; f.life -= dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  if (state.screen !== 'playing') return;

  state.time += dt;
  const sprinting = state.sprint && (state.player.px !== state.player.tx || state.player.py !== state.player.ty);
  state.oil -= state.config.oilDrain * (sprinting ? 2.1 : 1) * dt;
  if (state.oil <= 0) {
    state.oil = 0;
    state.screen = 'lost';
    state.loseReason = 'Your lantern starved in the dark. Grab oil flasks on the way.';
    sfx.lose();
    return;
  }

  const p = state.player;
  if (p.px === p.tx && p.py === p.ty) {
    // Held keys first, then a clicked path.
    const held = [...state.keys].reverse();
    let stepped = false;
    for (const code of held) {
      const d = KEY_DIRS[code];
      if (d && tryStep(d.dx, d.dy)) { stepped = true; state.path = []; break; }
    }
    if (!stepped && state.path.length) {
      const next = state.path[0];
      if (tryStep(next.x - p.x, next.y - p.y)) state.path.shift();
      else state.path = [];
    }
  }
  if (p.px !== p.tx || p.py !== p.ty) {
    const speed = state.sprint ? 9.5 : 6.2;
    const dx = p.tx - p.px;
    const dy = p.ty - p.py;
    const dist = Math.hypot(dx, dy);
    const step = Math.min(dist, speed * dt);
    p.px += (dx / dist) * step;
    p.py += (dy / dist) * step;
    if (Math.hypot(p.tx - p.px, p.ty - p.py) < 0.001) {
      p.px = p.tx; p.py = p.ty;
      onArrive();
    }
  }
  for (const trap of state.traps) {
    if (!trap.armed) {
      trap.cooldown -= dt;
      if (trap.cooldown <= 0) trap.armed = true;
    }
  }
  updateShades(dt);
  updateVisibility();
}

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
};

function startRun() {
  initAudio();
  sfx.click();
  if (state.screen === 'won') setupLevel(state.level + 1);
  else if (state.screen === 'lost') { state.score = Math.max(0, state.score - 300); setupLevel(state.level); }
  else if (state.screen === 'title') setupLevel(1);
  state.screen = 'playing';
  banner(`${state.config.theme.sub.toUpperCase()} — ${state.config.theme.name.toUpperCase()}`);
}

window.addEventListener('keydown', (e) => {
  if (KEY_DIRS[e.code]) {
    e.preventDefault();
    state.keys.add(e.code);
    if (state.screen === 'title') startRun();
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.sprint = true;
  if (e.code === 'Enter' || e.code === 'Space') {
    e.preventDefault();
    if (state.screen === 'paused') state.screen = 'playing';
    else if (state.screen !== 'playing') startRun();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (state.screen === 'playing') state.screen = 'paused';
    else if (state.screen === 'paused') state.screen = 'playing';
  }
  if (e.code === 'KeyR' && (state.screen === 'playing' || state.screen === 'paused')) {
    state.score = state.scoreAtStart;
    setupLevel(state.level);
    state.screen = 'playing';
    banner('DEPTH RESET — SCORE RESTORED TO ENTRY');
  }
  if (e.code === 'KeyM') banner(toggleMute() ? 'SOUND OFF' : 'SOUND ON', 1.4);
});
window.addEventListener('keyup', (e) => {
  state.keys.delete(e.code);
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') state.sprint = false;
});

window.addEventListener('blur', () => { state.keys.clear(); state.sprint = false; });
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (state.screen !== 'playing') { if (state.screen !== 'paused') startRun(); return; }
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const vx = (e.clientX - rect.left - (rect.width - VIEW_W * scale) / 2) / scale;
  const vy = (e.clientY - rect.top - (rect.height - VIEW_H * scale) / 2) / scale;
  const g = state.geometry || mazeGeometry(state.maze);
  const cx = Math.floor((vx - g.ox) / g.cell);
  const cy = Math.floor((vy - g.oy) / g.cell);
  if (cx < 0 || cy < 0 || cx >= state.maze.cols || cy >= state.maze.rows) return;
  if (!state.explored.has(cy * state.maze.cols + cx)) { banner('UNEXPLORED — WALK THERE TO MAP IT', 1.6); return; }
  const path = findPath(state.maze, state.player.tx, state.player.ty, cx, cy);
  if (path) {
    state.path = path;
    burst(cx, cy, '#ffd76a', 8);
  }
});

// Staged screenshots: real game state, posed mid-run so the cover shows the
// maze, the marked exit, the filling map and the timed/counted HUD at once.
function stageShot(name) {
  if (name === 'title') {
    setupLevel(1);
    revealAlongSolution(0.85);
    state.screen = 'title';
  } else if (name === 'deep') {
    setupLevel(4);
    poseMidRun(0.55);
    state.time = 96; state.moves = 87; state.score = 740; state.oil = 58;
    state.hasKey = true; if (state.key) state.key.taken = true;
    banner('BRASS KEY FOUND — THE GATE IS OPEN', 99);
    state.screen = 'playing';
  } else if (name === 'win') {
    setupLevel(2);
    poseMidRun(0.97);
    state.time = 112; state.moves = 118; state.score = 1680; state.oil = 64;
    state.hasKey = true; if (state.key) state.key.taken = true;
    state.gemsTaken = Math.min(5, state.gems.length);
    state.gems.forEach((gem, i) => { gem.taken = i < state.gemsTaken; });
    state.stars = 3;
    state.screen = 'won';
  } else { // cover
    setupLevel(2);
    poseMidRun(0.62);
    state.time = 48; state.moves = 57; state.score = 450; state.oil = 76;
    state.screen = 'playing';
  }
  updateVisibility();
}

function revealAlongSolution(fraction) {
  const path = findPath(state.maze, 0, 0, state.exit.x, state.exit.y) || [];
  const upto = Math.floor(path.length * fraction);
  for (let i = 0; i < upto; i++) {
    const step = path[i];
    for (const cell of state.maze.cells) {
      if (Math.hypot(cell.x - step.x, cell.y - step.y) <= 3.4) {
        state.explored.add(cell.y * state.maze.cols + cell.x);
      }
    }
  }
  return path;
}

function poseMidRun(fraction) {
  const path = revealAlongSolution(fraction);
  const at = path[Math.min(path.length - 1, Math.floor(path.length * fraction))] || { x: 0, y: 0 };
  Object.assign(state.player, { x: at.x, y: at.y, px: at.x, py: at.y, tx: at.x, ty: at.y, facing: 1 });
  // A couple of gems already pocketed, one shade close enough to read as danger.
  state.gems.forEach((gem, i) => { if (i < 3) gem.taken = true; });
  state.gemsTaken = Math.min(3, state.gems.length);
  if (state.shades.length) {
    const near = path[Math.min(path.length - 1, Math.floor(path.length * fraction) + 4)];
    if (near) {
      const shade = state.shades[0];
      Object.assign(shade, { x: near.x, y: near.y, px: near.x, py: near.y, tx: near.x, ty: near.y, hunting: true });
    }
  }
  updateVisibility();
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

if (shot) stageShot(shot);
else setupLevel(1);

let last = performance.now();
let paints = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  else { state.bannerT = Math.max(state.bannerT, 0); }
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#070a12';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - VIEW_W * scale) / 2, (canvas.height - VIEW_H * scale) / 2);
  drawScene(ctx, state, shot ? 1200 : now);
  paints++;
  if (shot && paints === 2) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
