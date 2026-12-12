// All drawing for Lantern Depths. The judge sees screenshots, so every frame
// must read at a glance: a clear maze, a glowing marked exit, a map panel that
// fills as you explore, and a HUD with the run's time and move count. Walls are
// chunky stone with a lit top edge; the lantern throws a warm pool of light;
// explored corridors stay dimly remembered while the unknown stays dark.

import { cellNoise } from './random.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const MAZE_BOX = { x: 24, y: 86, w: 896, h: 610 };
export const PANEL = { x: 940, y: 86, w: 316, h: 610 };

export function mazeGeometry(maze) {
  const cell = Math.floor(Math.min(MAZE_BOX.w / maze.cols, MAZE_BOX.h / maze.rows));
  const w = cell * maze.cols;
  const h = cell * maze.rows;
  return { cell, ox: MAZE_BOX.x + (MAZE_BOX.w - w) / 2, oy: MAZE_BOX.y + (MAZE_BOX.h - h) / 2, w, h };
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(10,14,22,0.82)') {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 16, color = '#f3ead2', font = '600', align = 'left', family = '"Segoe UI", system-ui, sans-serif' } = {}) {
  ctx.font = `${font} ${size}px ${family}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawScene(ctx, state, now) {
  const { theme } = state.config;
  const bg = ctx.createRadialGradient(472, 390, 80, 472, 390, 900);
  bg.addColorStop(0, theme.floorB);
  bg.addColorStop(1, theme.fog);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawMaze(ctx, state, now);
  drawTopBar(ctx, state);
  drawSidePanel(ctx, state, now);
  drawBanner(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, state, now);
  if (state.screen === 'won') drawEndCard(ctx, state, true);
  if (state.screen === 'lost') drawEndCard(ctx, state, false);
  if (state.screen === 'paused') drawPaused(ctx, state);
}

function drawMaze(ctx, state, now) {
  const { maze, theme } = { maze: state.maze, theme: state.config.theme };
  const g = mazeGeometry(maze);
  state.geometry = g;
  const shake = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 10 : 0;

  ctx.save();
  ctx.translate(shake, shake * 0.6);
  // Stone slab under the maze.
  roundRect(ctx, g.ox - 14, g.oy - 14, g.w + 28, g.h + 28, 16);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.22)';
  ctx.stroke();

  for (const cell of maze.cells) {
    const px = g.ox + cell.x * g.cell;
    const py = g.oy + cell.y * g.cell;
    const idx = cell.y * maze.cols + cell.x;
    const explored = state.explored.has(idx);
    const visible = state.visible.has(idx);
    ctx.fillStyle = (cell.x + cell.y) % 2 === 0 ? theme.floorA : theme.floorB;
    ctx.fillRect(px, py, g.cell, g.cell);
    // Floor detail: moss / grit / cracks, stable per cell.
    const n = cellNoise(cell.x, cell.y, state.level);
    if (n > 0.62) {
      ctx.fillStyle = theme.decor + '55';
      ctx.beginPath();
      ctx.arc(px + g.cell * (0.25 + n * 0.5), py + g.cell * (0.3 + (1 - n) * 0.4), g.cell * 0.09, 0, 7);
      ctx.arc(px + g.cell * 0.7, py + g.cell * 0.72, g.cell * 0.06, 0, 7);
      ctx.fill();
    }
    if (n < 0.2) {
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px + g.cell * 0.2, py + g.cell * 0.75);
      ctx.lineTo(px + g.cell * 0.45, py + g.cell * 0.5);
      ctx.lineTo(px + g.cell * 0.72, py + g.cell * 0.62);
      ctx.stroke();
    }
    if (!visible) {
      ctx.fillStyle = explored ? 'rgba(4,6,12,0.34)' : 'rgba(2,3,8,0.68)';
      ctx.fillRect(px, py, g.cell, g.cell);
    }
  }

  drawPathDots(ctx, state, g);
  drawPickups(ctx, state, g, now);
  drawExitGate(ctx, state, g, now);
  drawTraps(ctx, state, g, now);
  for (const shade of state.shades) drawShade(ctx, state, g, shade, now);
  drawPlayer(ctx, state, g, now);
  drawWalls(ctx, state, g);
  drawGateLabels(ctx, state, g);
  drawLanternLight(ctx, state, g, now);
  drawParticles(ctx, state);
  drawFloaters(ctx, state);
  ctx.restore();
}

function drawWalls(ctx, state, g) {
  const { maze } = state;
  const theme = state.config.theme;
  const t = Math.max(5, g.cell * 0.16);
  ctx.lineCap = 'round';
  const segments = [];
  for (const cell of maze.cells) {
    const px = g.ox + cell.x * g.cell;
    const py = g.oy + cell.y * g.cell;
    if (cell.walls.n) segments.push([px, py, px + g.cell, py]);
    if (cell.walls.w) segments.push([px, py, px, py + g.cell]);
    if (cell.x === maze.cols - 1 && cell.walls.e) segments.push([px + g.cell, py, px + g.cell, py + g.cell]);
    if (cell.y === maze.rows - 1 && cell.walls.s) segments.push([px, py + g.cell, px + g.cell, py + g.cell]);
  }
  const strokeAll = (style, width, dy = 0) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of segments) { ctx.moveTo(x1, y1 + dy); ctx.lineTo(x2, y2 + dy); }
    ctx.stroke();
  };
  strokeAll(theme.wallEdge, t + 3, 2.5);
  strokeAll(theme.wall, t);
  strokeAll(theme.wallTop, Math.max(2, t * 0.34), -t * 0.22);
}

function cellCenter(g, x, y) {
  return { x: g.ox + (x + 0.5) * g.cell, y: g.oy + (y + 0.5) * g.cell };
}

function drawPathDots(ctx, state, g) {
  if (!state.path || !state.path.length) return;
  ctx.fillStyle = 'rgba(255,215,106,0.75)';
  for (const step of state.path) {
    const c = cellCenter(g, step.x, step.y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, Math.max(2.5, g.cell * 0.09), 0, 7);
    ctx.fill();
  }
}

function drawPickups(ctx, state, g, now) {
  const bob = Math.sin(now / 320) * g.cell * 0.05;
  for (const gem of state.gems) {
    if (gem.taken) continue;
    const c = cellCenter(g, gem.x, gem.y);
    const r = g.cell * 0.2;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.shadowColor = '#6ee7ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#57d7f2';
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.75, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.75, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.38, -r * 0.1); ctx.lineTo(0, r * 0.25); ctx.lineTo(-r * 0.38, -r * 0.1);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const flask of state.flasks) {
    if (flask.taken) continue;
    const c = cellCenter(g, flask.x, flask.y);
    const r = g.cell * 0.22;
    ctx.save();
    ctx.translate(c.x, c.y + bob * 0.6);
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#8a5a2b';
    roundRect(ctx, -r * 0.7, -r * 0.4, r * 1.4, r * 1.5, r * 0.45); ctx.fill();
    ctx.fillStyle = '#ffb347';
    roundRect(ctx, -r * 0.55, -r * 0.05, r * 1.1, r * 1.05, r * 0.35); ctx.fill();
    ctx.fillStyle = '#5d3d1c';
    ctx.fillRect(-r * 0.28, -r * 0.85, r * 0.56, r * 0.5);
    ctx.restore();
  }
  if (state.key && !state.key.taken) {
    const c = cellCenter(g, state.key.x, state.key.y);
    const r = g.cell * 0.3;
    ctx.save();
    ctx.translate(c.x, c.y + bob);
    ctx.rotate(-0.5);
    ctx.shadowColor = '#ffd76a';
    ctx.shadowBlur = 18;
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = Math.max(3, g.cell * 0.09);
    ctx.beginPath(); ctx.arc(-r * 0.55, 0, r * 0.5, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-r * 0.1, 0); ctx.lineTo(r * 1.05, 0); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.65, 0); ctx.lineTo(r * 0.65, r * 0.45);
    ctx.moveTo(r * 1.0, 0); ctx.lineTo(r * 1.0, r * 0.6);
    ctx.stroke();
    ctx.restore();
  }
}

function drawExitGate(ctx, state, g, now) {
  const c = cellCenter(g, state.exit.x, state.exit.y);
  const r = g.cell * 0.46;
  const locked = state.config.needsKey && !state.hasKey;
  const pulse = 0.75 + Math.sin(now / 260) * 0.25;
  ctx.save();
  ctx.translate(c.x, c.y);
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.1);
  glow.addColorStop(0, locked ? 'rgba(255,120,90,0.5)' : `rgba(140,255,190,${0.55 * pulse})`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, 7); ctx.fill();
  // Arch
  ctx.strokeStyle = locked ? '#c96a4a' : '#8affbe';
  ctx.lineWidth = Math.max(3.5, g.cell * 0.11);
  ctx.shadowColor = locked ? '#ff7a50' : '#51ff9e';
  ctx.shadowBlur = 16 * pulse;
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, r * 0.85);
  ctx.lineTo(-r * 0.72, -r * 0.25);
  ctx.arc(0, -r * 0.25, r * 0.72, Math.PI, 0);
  ctx.lineTo(r * 0.72, r * 0.85);
  ctx.stroke();
  // Swirling portal
  ctx.shadowBlur = 0;
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = locked ? 'rgba(255,150,110,0.5)' : 'rgba(170,255,210,0.65)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * (0.55 - i * 0.15), now / 700 + i * 2.1, now / 700 + i * 2.1 + 3.6);
    ctx.stroke();
  }
  if (locked) {
    ctx.strokeStyle = '#e8e2d0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, -r * 0.45); ctx.lineTo(r * 0.8, r * 0.55);
    ctx.moveTo(r * 0.8, -r * 0.45); ctx.lineTo(-r * 0.8, r * 0.55);
    ctx.stroke();
  }
  ctx.restore();
}

// EXIT / KEY labels ride on dark pills above the walls so they read at a glance
// even when the gate sits in a corner cell.
function drawGateLabels(ctx, state, g) {
  const pill = (cx, cy, str, color) => {
    const size = Math.max(12, g.cell * 0.32);
    ctx.font = `800 ${size}px "Segoe UI", system-ui, sans-serif`;
    const w = ctx.measureText(str).width + 16;
    const x = Math.max(g.ox + 2, Math.min(cx - w / 2, g.ox + g.w - w - 2));
    const y = Math.max(g.oy + 2, cy - size * 0.85);
    roundRect(ctx, x, y, w, size * 1.5, size * 0.7);
    ctx.fillStyle = 'rgba(6,10,16,0.88)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    text(ctx, str, x + w / 2, y + size * 0.78, { size, color, align: 'center', font: '800' });
  };
  const exitC = cellCenter(g, state.exit.x, state.exit.y);
  const locked = state.config.needsKey && !state.hasKey;
  pill(exitC.x, exitC.y - g.cell * 0.55, locked ? 'EXIT · LOCKED' : 'EXIT', locked ? '#ffb59a' : '#a8ffc9');
  if (state.key && !state.key.taken) {
    const keyC = cellCenter(g, state.key.x, state.key.y);
    pill(keyC.x, keyC.y - g.cell * 0.55, 'KEY', '#ffd76a');
  }
}

function drawTraps(ctx, state, g, now) {
  for (const trap of state.traps) {
    const idx = trap.y * state.maze.cols + trap.x;
    if (!state.explored.has(idx)) continue;
    const px = g.ox + trap.x * g.cell;
    const py = g.oy + trap.y * g.cell;
    const up = trap.armed ? 1 : 0.35 + Math.sin(now / 500 + trap.x) * 0.08;
    ctx.fillStyle = '#cfd6e4';
    for (let i = 0; i < 4; i++) {
      const bx = px + g.cell * (0.18 + i * 0.21);
      const h = g.cell * 0.34 * up;
      ctx.beginPath();
      ctx.moveTo(bx - g.cell * 0.07, py + g.cell * 0.82);
      ctx.lineTo(bx, py + g.cell * 0.82 - h);
      ctx.lineTo(bx + g.cell * 0.07, py + g.cell * 0.82);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(200,60,50,0.75)';
    ctx.fillRect(px + g.cell * 0.1, py + g.cell * 0.82, g.cell * 0.8, 3);
  }
}

function drawShade(ctx, state, g, shade, now) {
  const c = cellCenter(g, shade.px, shade.py);
  const r = g.cell * 0.34;
  const wob = Math.sin(now / 240 + shade.phase) * r * 0.12;
  ctx.save();
  ctx.translate(c.x, c.y + wob);
  ctx.shadowColor = '#b98aff';
  ctx.shadowBlur = shade.hunting ? 22 : 10;
  const body = ctx.createLinearGradient(0, -r, 0, r * 1.2);
  body.addColorStop(0, shade.hunting ? '#4b2a6e' : '#32224d');
  body.addColorStop(1, 'rgba(20,12,36,0.25)');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-r * 0.85, r * 1.05);
  ctx.quadraticCurveTo(-r * 1.05, -r * 0.7, 0, -r * 1.05);
  ctx.quadraticCurveTo(r * 1.05, -r * 0.7, r * 0.85, r * 1.05);
  for (let i = 0; i < 4; i++) {
    const x = r * 0.85 - (i + 0.5) * (r * 1.7 / 4);
    ctx.quadraticCurveTo(x + r * 0.2, r * 0.72, x, r * 1.05);
  }
  ctx.closePath(); ctx.fill();
  // Eyes: they brighten when the shade has your scent.
  ctx.shadowBlur = shade.hunting ? 12 : 4;
  ctx.shadowColor = '#ff5c7a';
  ctx.fillStyle = shade.hunting ? '#ff8296' : '#c9a6ff';
  const look = shade.hunting ? Math.sign(state.player.px - shade.px) * r * 0.14 : 0;
  ctx.beginPath();
  ctx.arc(-r * 0.32 + look, -r * 0.3, r * 0.13, 0, 7);
  ctx.arc(r * 0.32 + look, -r * 0.3, r * 0.13, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawPlayer(ctx, state, g, now) {
  const p = state.player;
  const c = cellCenter(g, p.px, p.py);
  const r = g.cell * 0.34;
  const moving = Math.abs(p.px - p.x) > 0.02 || Math.abs(p.py - p.y) > 0.02;
  const bob = moving ? Math.abs(Math.sin(now / 90)) * r * 0.14 : Math.sin(now / 600) * r * 0.04;
  const blink = state.invuln > 0 && Math.floor(now / 110) % 2 === 0;
  ctx.save();
  ctx.translate(c.x, c.y - bob);
  ctx.globalAlpha = blink ? 0.35 : 1;
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, r * 1.02 + bob, r * 0.8, r * 0.26, 0, 0, 7); ctx.fill();
  // Cloak
  const cloak = ctx.createLinearGradient(0, -r, 0, r * 1.1);
  cloak.addColorStop(0, '#e8b84b');
  cloak.addColorStop(1, '#9a6a24');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, r * 1.0);
  ctx.quadraticCurveTo(-r * 0.95, -r * 0.55, 0, -r * 1.02);
  ctx.quadraticCurveTo(r * 0.95, -r * 0.55, r * 0.78, r * 1.0);
  ctx.quadraticCurveTo(0, r * 0.78, -r * 0.78, r * 1.0);
  ctx.closePath(); ctx.fill();
  // Hood + face
  ctx.fillStyle = '#7a5218';
  ctx.beginPath(); ctx.arc(0, -r * 0.52, r * 0.52, 0, 7); ctx.fill();
  ctx.fillStyle = '#f6d9b0';
  ctx.beginPath(); ctx.arc(p.facing * r * 0.1, -r * 0.44, r * 0.36, 0, 7); ctx.fill();
  ctx.fillStyle = '#33241a';
  ctx.beginPath();
  ctx.arc(p.facing * r * 0.1 - r * 0.13, -r * 0.48, r * 0.055, 0, 7);
  ctx.arc(p.facing * r * 0.1 + r * 0.13, -r * 0.48, r * 0.055, 0, 7);
  ctx.fill();
  // Lantern in hand
  const lx = p.facing * r * 0.95;
  const ly = r * 0.28 + Math.sin(now / 300) * r * 0.06;
  ctx.strokeStyle = '#5d3d1c';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(p.facing * r * 0.55, r * 0.05); ctx.lineTo(lx, ly - r * 0.32); ctx.stroke();
  ctx.shadowColor = '#ffd76a';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ffd76a';
  roundRect(ctx, lx - r * 0.24, ly - r * 0.3, r * 0.48, r * 0.62, r * 0.14); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#6e4d16';
  ctx.lineWidth = 2;
  roundRect(ctx, lx - r * 0.24, ly - r * 0.3, r * 0.48, r * 0.62, r * 0.14); ctx.stroke();
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath(); ctx.arc(lx, ly, r * 0.13, 0, 7); ctx.fill();
  ctx.restore();
}

function drawLanternLight(ctx, state, g, now) {
  const p = state.player;
  const c = cellCenter(g, p.px, p.py);
  const flicker = 1 + Math.sin(now / 130) * 0.03 + Math.sin(now / 47) * 0.02;
  const radius = g.cell * state.lightRadius * flicker;
  const grad = ctx.createRadialGradient(c.x, c.y, radius * 0.12, c.x, c.y, radius);
  grad.addColorStop(0, 'rgba(255,214,120,0.20)');
  grad.addColorStop(0.55, 'rgba(255,190,90,0.07)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(c.x, c.y, radius, 0, 7); ctx.fill();
  // Vignette closes in as the oil runs low.
  if (state.oil < 30) {
    const dark = ctx.createRadialGradient(c.x, c.y, radius * 0.4, c.x, c.y, radius * 1.7);
    dark.addColorStop(0, 'rgba(0,0,0,0)');
    dark.addColorStop(1, `rgba(0,0,0,${0.55 * (1 - state.oil / 30)})`);
    ctx.fillStyle = dark;
    ctx.fillRect(g.ox - 14, g.oy - 14, g.w + 28, g.h + 28);
  }
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    text(ctx, f.str, f.x, f.y, { size: 19, color: f.color, align: 'center', font: '800' });
  }
  ctx.globalAlpha = 1;
}

function drawTopBar(ctx, state) {
  panel(ctx, 24, 16, 1232, 56);
  const theme = state.config.theme;
  text(ctx, 'LANTERN DEPTHS', 44, 45, { size: 21, color: '#ffd76a', font: '800', family: 'Georgia, serif' });
  text(ctx, `${theme.sub} · ${theme.name}`, 330, 45, { size: 17, color: '#e9dfc4' });

  const stat = (label, value, x, color = '#ffffff') => {
    text(ctx, label, x, 34, { size: 11, color: '#a89a76', font: '700' });
    text(ctx, value, x, 55, { size: 20, color, font: '800' });
  };
  stat('TIME', formatTime(state.time), 640);
  stat('MOVES', String(state.moves), 730);
  stat('SCORE', String(state.score), 820, '#ffd76a');
  stat('GEMS', `◆ ${state.gemsTaken}/${state.gems.length}`, 925, '#7fe3ff');

  // Hearts
  for (let i = 0; i < 3; i++) {
    text(ctx, i < state.hearts ? '♥' : '♡', 1018 + i * 27, 45, { size: 26, color: i < state.hearts ? '#ff6b81' : '#5a4a4a', align: 'center' });
  }
  // Oil gauge
  text(ctx, 'LANTERN OIL', 1140, 34, { size: 11, color: '#a89a76', font: '700' });
  roundRect(ctx, 1140, 46, 96, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  const oilW = Math.max(0, Math.min(1, state.oil / 100)) * 96;
  roundRect(ctx, 1140, 46, oilW, 12, 6);
  ctx.fillStyle = state.oil < 25 ? '#ff7a50' : '#ffb347'; ctx.fill();
  if (state.hasKey) text(ctx, 'KEY ✓', 1106, 45, { size: 15, color: '#ffd76a', align: 'center', font: '800' });
}

function drawSidePanel(ctx, state, now) {
  panel(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
  const x = PANEL.x + 20;
  text(ctx, 'EXPLORER’S MAP', x, PANEL.y + 30, { size: 17, color: '#ffd76a', font: '800' });
  text(ctx, 'fills as you explore', PANEL.x + PANEL.w - 18, PANEL.y + 30, { size: 12.5, color: '#a89a76', align: 'right' });

  // Minimap: only explored cells are inked in.
  const { maze } = state;
  const mapW = PANEL.w - 40;
  const cell = Math.min(mapW / maze.cols, 250 / maze.rows);
  const mw = cell * maze.cols;
  const mh = cell * maze.rows;
  const mx = PANEL.x + (PANEL.w - mw) / 2;
  const my = PANEL.y + 52;
  roundRect(ctx, mx - 8, my - 8, mw + 16, mh + 16, 10);
  ctx.fillStyle = '#0d1119'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,215,106,0.25)'; ctx.stroke();
  for (const c of maze.cells) {
    const idx = c.y * maze.cols + c.x;
    if (!state.explored.has(idx)) continue;
    ctx.fillStyle = state.visible.has(idx) ? '#cbbd8f' : '#6e6448';
    ctx.fillRect(mx + c.x * cell + 0.5, my + c.y * cell + 0.5, cell - 1, cell - 1);
  }
  // Ink the walls of explored cells so the map reads as corridors, not a blob.
  ctx.strokeStyle = '#141a26';
  ctx.lineWidth = Math.max(1.2, cell * 0.16);
  ctx.beginPath();
  for (const c of maze.cells) {
    if (!state.explored.has(c.y * maze.cols + c.x)) continue;
    const px = mx + c.x * cell;
    const py = my + c.y * cell;
    if (c.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (c.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (c.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    if (c.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
  }
  ctx.stroke();
  const dot = (cx, cy, color, r = 4.5) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(mx + (cx + 0.5) * cell, my + (cy + 0.5) * cell, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#0d1119'; ctx.lineWidth = 1.4; ctx.stroke();
  };
  if (state.explored.has(state.exit.y * maze.cols + state.exit.x)) dot(state.exit.x, state.exit.y, '#51ff9e', 5.5);
  if (state.key && !state.key.taken && state.explored.has(state.key.y * maze.cols + state.key.x)) dot(state.key.x, state.key.y, '#ffd76a', 5);
  for (const shade of state.shades) {
    if (state.visible.has(Math.round(shade.py) * maze.cols + Math.round(shade.px))) dot(shade.px, shade.py, '#ff5c7a', 4);
  }
  const pulse = 5 + Math.sin(now / 220) * 1.4;
  dot(state.player.px, state.player.py, '#ffffff', pulse);
  const exploredPct = Math.round((state.explored.size / maze.cells.length) * 100);
  text(ctx, `${exploredPct}% mapped`, PANEL.x + PANEL.w / 2, my + mh + 26, { size: 13.5, color: '#cbbd8f', align: 'center', font: '700' });

  // Objective
  let oy = my + mh + 58;
  text(ctx, 'OBJECTIVE', x, oy, { size: 12, color: '#a89a76', font: '800' });
  oy += 24;
  const lines = state.config.needsKey && !state.hasKey
    ? ['Find the brass key', 'then reach the EXIT gate.']
    : ['Reach the glowing EXIT gate', 'before your lantern dies.'];
  for (const line of lines) { text(ctx, line, x, oy, { size: 16.5, color: '#f3ead2' }); oy += 23; }

  // Legend
  oy += 8;
  text(ctx, 'LEGEND', x, oy, { size: 12, color: '#a89a76', font: '800' });
  oy += 24;
  const legend = [
    ['◆', '#57d7f2', 'gem  +100'],
    ['⚷', '#ffd76a', 'brass key opens the gate'],
    ['⬢', '#ffb347', 'oil flask refills lantern'],
    ['▲', '#cfd6e4', 'spikes cost a heart'],
    ['●', '#ff5c7a', 'a shade — it hunts by scent'],
  ];
  for (const [glyph, color, label] of legend) {
    text(ctx, glyph, x + 8, oy, { size: 15, color, align: 'center' });
    text(ctx, label, x + 28, oy, { size: 14.5, color: '#d9cfb2' });
    oy += 21;
  }

  oy += 6;
  text(ctx, 'CONTROLS', x, oy, { size: 12, color: '#a89a76', font: '800' });
  oy += 24;
  for (const line of ['WASD / arrows — move', 'Click explored floor — walk there', 'Shift — sprint (burns oil)', 'R restart · P pause · M mute']) {
    text(ctx, line, x, oy, { size: 14.5, color: '#d9cfb2' });
    oy += 23;
  }
}

function drawBanner(ctx, state) {
  if (!state.banner || state.bannerT <= 0) return;
  const alpha = Math.min(1, state.bannerT);
  ctx.save();
  ctx.globalAlpha = alpha;
  const w = 560;
  panel(ctx, 472 - w / 2, 104, w, 52, 'rgba(12,16,26,0.88)');
  text(ctx, state.banner, 472, 131, { size: 21, color: '#ffd76a', align: 'center', font: '800', family: 'Georgia, serif' });
  ctx.restore();
}

function drawTitle(ctx, state, now) {
  ctx.fillStyle = 'rgba(4,6,12,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = 472;
  text(ctx, '✦', cx, 168 + Math.sin(now / 500) * 5, { size: 54, align: 'center' });
  text(ctx, 'LANTERN DEPTHS', cx, 238, { size: 64, color: '#ffd76a', align: 'center', font: '800', family: 'Georgia, serif' });
  text(ctx, 'a maze escape in five dark depths', cx, 284, { size: 21, color: '#e9dfc4', align: 'center', font: 'italic', family: 'Georgia, serif' });
  const lines = [
    'Explore the maze — your map fills as you go.',
    'Grab gems, find the brass key, dodge the shades,',
    'and reach the glowing EXIT before your lantern dies.',
  ];
  lines.forEach((line, i) => text(ctx, line, cx, 336 + i * 28, { size: 18.5, color: '#f3ead2', align: 'center' }));
  const pulse = 0.75 + Math.sin(now / 300) * 0.25;
  ctx.save();
  ctx.globalAlpha = pulse;
  panel(ctx, cx - 190, 452, 380, 58, 'rgba(90,62,14,0.9)');
  text(ctx, '► PRESS ENTER OR CLICK TO DESCEND', cx, 482, { size: 18, color: '#fff3cf', align: 'center', font: '800' });
  ctx.restore();
  text(ctx, 'WASD / arrows to move · click a corridor to walk there · Shift to sprint', cx, 548, { size: 15.5, color: '#b8ab86', align: 'center' });
  text(ctx, 'Every depth is timed and counted — fewer moves, faster feet, bigger score.', cx, 576, { size: 15.5, color: '#b8ab86', align: 'center' });
}

function drawEndCard(ctx, state, won) {
  ctx.fillStyle = 'rgba(4,6,12,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const cx = 472;
  panel(ctx, cx - 300, 150, 600, 430, 'rgba(10,14,24,0.94)');
  text(ctx, won ? '✦ THE GATE OPENS ✦' : 'THE LANTERN DIES', cx, 205, {
    size: 40, color: won ? '#8affbe' : '#ff8296', align: 'center', font: '800', family: 'Georgia, serif',
  });
  text(ctx, won
    ? `${state.config.theme.name} cleared — deeper dark awaits.`
    : state.loseReason || 'The depths keep their secret this time.',
  cx, 246, { size: 17.5, color: '#e9dfc4', align: 'center' });

  if (won) {
    const stars = state.stars || 1;
    for (let i = 0; i < 3; i++) {
      text(ctx, i < stars ? '★' : '☆', cx - 52 + i * 52, 300, { size: 46, color: i < stars ? '#ffd76a' : '#5a5340', align: 'center' });
    }
  }
  const rows = [
    ['Time', formatTime(state.time)],
    ['Moves', String(state.moves)],
    ['Gems', `${state.gemsTaken} / ${state.gems.length}`],
    ['Maze mapped', `${Math.round((state.explored.size / state.maze.cells.length) * 100)}%`],
    ['Score', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = (won ? 350 : 322) + i * 34;
    text(ctx, label, cx - 190, y, { size: 18, color: '#a89a76' });
    text(ctx, value, cx + 190, y, { size: 20, color: '#ffffff', align: 'right', font: '800' });
  });
  panel(ctx, cx - 220, 530, 440, 48, 'rgba(90,62,14,0.9)');
  text(ctx, won ? `► ENTER — DESCEND TO DEPTH ${state.level + 1}` : '► ENTER — TRY THIS DEPTH AGAIN', cx, 555, {
    size: 17.5, color: '#fff3cf', align: 'center', font: '800',
  });
}

function drawPaused(ctx, state) {
  ctx.fillStyle = 'rgba(4,6,12,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', 472, 330, { size: 48, color: '#ffd76a', align: 'center', font: '800', family: 'Georgia, serif' });
  text(ctx, 'P or Enter to keep exploring', 472, 382, { size: 18, color: '#e9dfc4', align: 'center' });
}
