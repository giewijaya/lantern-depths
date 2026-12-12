// Maze generation and pathfinding.
// A depth is a grid of cells; each cell knows its four walls. Generation is a
// recursive backtracker (long winding corridors, few short branches), then a
// "braid" pass knocks down some dead-end walls so loops exist and a wrong turn
// is a detour rather than a full backtrack. Placement (exit, key, gems, traps,
// shades) is driven by BFS distances from the start, so the exit is always far,
// the key is always a real detour, and nothing spawns on top of the player.

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function generateMaze(cols, rows, rng, braidChance = 0.35) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);

  const stack = [at(0, 0)];
  stack[0].visited = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter((o) => o.next && !o.next.visited);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = rng.pick(options);
    cell.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braid: open some dead ends into loops.
  for (const cell of cells) {
    const open = DIRS.filter((d) => !cell.walls[d.wall]);
    if (open.length !== 1 || !rng.chance(braidChance)) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    if (!closed.length) continue;
    const d = rng.pick(closed);
    cell.walls[d.wall] = false;
    at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
  }

  return { cols, rows, cells, at };
}

export function openNeighbors(maze, x, y) {
  const cell = maze.at(x, y);
  if (!cell) return [];
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const next = maze.at(x + d.dx, y + d.dy);
    if (next) out.push(next);
  }
  return out;
}

// Breadth-first distances from (sx, sy); -1 means unreachable (never happens in
// a generated maze, but callers stay honest).
export function distanceField(maze, sx, sy) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [maze.at(sx, sy)];
  dist[sy * maze.cols + sx] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const d = dist[cell.y * maze.cols + cell.x];
    for (const next of openNeighbors(maze, cell.x, cell.y)) {
      const i = next.y * maze.cols + next.x;
      if (dist[i] === -1) { dist[i] = d + 1; queue.push(next); }
    }
  }
  return dist;
}

export function findPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [];
  const prev = new Map();
  const seen = new Set([sy * maze.cols + sx]);
  const queue = [maze.at(sx, sy)];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    if (cell.x === tx && cell.y === ty) break;
    for (const next of openNeighbors(maze, cell.x, cell.y)) {
      const i = next.y * maze.cols + next.x;
      if (seen.has(i)) continue;
      seen.add(i);
      prev.set(i, cell);
      queue.push(next);
    }
  }
  if (!seen.has(ty * maze.cols + tx)) return null;
  const path = [];
  let cur = maze.at(tx, ty);
  while (!(cur.x === sx && cur.y === sy)) {
    path.push({ x: cur.x, y: cur.y });
    cur = prev.get(cur.y * maze.cols + cur.x);
  }
  return path.reverse();
}

// Choose a cell whose BFS distance from start sits in [minDist, maxDist],
// preferring dead ends when asked (keys and gems reward exploring branches).
export function pickCell(maze, dist, rng, { minDist = 0, maxDist = Infinity, deadEnd = false, avoid = new Set() } = {}) {
  const candidates = [];
  for (const cell of maze.cells) {
    const d = dist[cell.y * maze.cols + cell.x];
    if (d < minDist || d > maxDist) continue;
    if (avoid.has(cell.y * maze.cols + cell.x)) continue;
    const degree = openNeighbors(maze, cell.x, cell.y).length;
    if (deadEnd && degree !== 1) continue;
    candidates.push(cell);
  }
  if (!candidates.length) return null;
  return rng.pick(candidates);
}

export function farthestCell(maze, dist, avoid = new Set()) {
  let best = null;
  let bestDist = -1;
  for (const cell of maze.cells) {
    const d = dist[cell.y * maze.cols + cell.x];
    if (d > bestDist && !avoid.has(cell.y * maze.cols + cell.x)) { bestDist = d; best = cell; }
  }
  return best;
}
