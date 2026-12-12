// The five named depths, then endless procedurally-scaled ones. Each depth has
// its own palette and atmosphere so descending never looks like the same room:
// mossy entrance, flooded cistern, ember vaults, crystal hollow, the dark below.
// Difficulty grows for a reason: bigger mazes, more shades that hunt faster,
// more spike traps, and a lantern that burns down quicker.

export const THEMES = [
  {
    name: 'The Mossy Entrance', sub: 'Depth I',
    floorA: '#2e4638', floorB: '#27402f', wall: '#4a5d4c', wallTop: '#6b8268', wallEdge: '#1c2a20',
    accent: '#ffd76a', fog: '#060b08', decor: '#7fae7a',
  },
  {
    name: 'The Flooded Cistern', sub: 'Depth II',
    floorA: '#22384a', floorB: '#1d3142', wall: '#3d5468', wallTop: '#5d7d96', wallEdge: '#101c28',
    accent: '#7fe3ff', fog: '#04080f', decor: '#5fb8d8',
  },
  {
    name: 'The Ember Vaults', sub: 'Depth III',
    floorA: '#46302a', floorB: '#3d2924', wall: '#63463a', wallTop: '#8a6552', wallEdge: '#241612',
    accent: '#ffb347', fog: '#0d0503', decor: '#ff8a5c',
  },
  {
    name: 'The Crystal Hollow', sub: 'Depth IV',
    floorA: '#352a4d', floorB: '#2d2442', wall: '#50406e', wallTop: '#75619c', wallEdge: '#181126',
    accent: '#e3a6ff', fog: '#070410', decor: '#b98aff',
  },
  {
    name: 'The Dark Below', sub: 'Depth V',
    floorA: '#2a2d38', floorB: '#23262f', wall: '#454a5c', wallTop: '#666e86', wallEdge: '#101218',
    accent: '#ffe9a8', fog: '#030407', decor: '#9aa7c7',
  },
];

export function levelConfig(level) {
  const i = Math.min(level - 1, THEMES.length - 1);
  const beyond = Math.max(0, level - THEMES.length);
  return {
    level,
    theme: THEMES[i],
    cols: Math.min(13 + level * 2 + beyond, 31),
    rows: Math.min(9 + level + Math.floor(beyond / 2), 19),
    shades: Math.min(1 + Math.floor(level * 0.9), 7),
    shadeSpeed: 1.55 + level * 0.16,        // cells per second when hunting
    traps: 2 + level * 2,
    gems: 5 + level,
    oilDrain: 0.55 + level * 0.09,          // lantern oil per second
    needsKey: level >= 2,
    parSeconds: 55 + level * 35,
  };
}
