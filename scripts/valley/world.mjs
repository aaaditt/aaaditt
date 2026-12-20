// The valley, ported from the portfolio (aadit-portfolio/src/world/voxel/{terrain,world,box,models}.ts).
// terrain + colours are a faithful port; props are re-modelled at island resolution
// (one island column = SCALE world blocks) so they stay recognisable when small.
//
// The island is sampled on a grid turned 45° to the world, so in the README's isometric view
// the valley's lake opening (world +z, south) faces the viewer, exactly like the portfolio's
// landing camera looking north over the lookout.

// ---------- box.ts ----------
/** A repeatable pseudo-random number in [0, 1) for a grid position. */
export function hash(x, z, seed = 0) {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

// ---------- terrain.ts ----------
export const HALF = 48;

export const PLATEAUS = [
  { id: 'lookout', x: 0, z: 23, r: 5.5, h: 7 },
  { id: 'design', x: -17, z: -8, r: 7, h: 3 },
  { id: 'code', x: 17, z: -8, r: 7, h: 3 },
  { id: 'events', x: 0, z: -24, r: 14, h: 4, paved: true },
  { id: 'plaza', x: 0, z: -7, r: 5, h: 3, paved: true },
  { id: 'cottage-a', x: -28, z: 19, r: 3.5, h: 4 },
  { id: 'cottage-b', x: 27, z: -1, r: 4, h: 3 },
  { id: 'cottage-c', x: -31, z: -13, r: 4, h: 4 },
  { id: 'farm', x: 10, z: 0, r: 4.5, h: 2 },
  { id: 'windmill', x: 29, z: -20, r: 3.5, h: 6 },
];
export const plateau = id => PLATEAUS.find(p => p.id === id);

const PATHS = [[0, 18, 0, -7], [0, -7, -11, -8], [0, -7, 11, -8], [0, -7, 0, -16]];
const SIGHTLINES = [[-17, 15, -17, -8], [18.5, 19, 17, -8], [5, 10, 0, -23]];
const BLEND = 6;

export const riverZ = x => 8 + 3 * Math.sin(x / 9);

export function noise(x, z, seed) {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const fx = x - x0, fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(x0, z0, seed), bb = hash(x0 + 1, z0, seed), c = hash(x0, z0 + 1, seed), d = hash(x0 + 1, z0 + 1, seed);
  return a + (bb - a) * sx + (c - a) * sz + (a - bb - c + d) * sx * sz;
}

function distToSegment(px, pz, [x1, z1, x2, z2]) {
  const dx = x2 - x1, dz = z2 - z1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(px - (x1 + dx * t), pz - (z1 + dz * t));
}

export const onPath = (x, z) => PATHS.some(p => distToSegment(x, z, p) < 1.3);

function southOpening(x, z) {
  const angle = Math.abs(Math.atan2(x, z));
  const t = Math.min(1, Math.max(0, (0.95 - angle) / 0.45));
  return t * t * (3 - 2 * t);
}

export const riverDistance = (x, z) => Math.abs(z - riverZ(x));

/** Ground height, in whole blocks, at a grid position. 0 means river bed. */
export function heightAt(x, z) {
  let h = 2 + 1.5 * noise(x / 13, z / 13, 1) + 0.7 * noise(x / 5, z / 5, 2);
  const r = Math.hypot(x, z);
  const south = southOpening(x, z);
  const ring = 31 + (noise(x / 18, z / 18, 7) - 0.5) * 11;
  if (r > ring) h += Math.pow(r - ring, 1.3) * 0.5 * (0.55 + 0.9 * noise(x / 9, z / 9, 3)) * (1 - south);
  else if (r > ring - 7) h += ((r - ring + 7) / 7) * 1.6 * noise(x / 6, z / 6, 9) * (1 - south);
  if (z > 30) h -= south * (z - 30) * 0.9;
  for (const p of PLATEAUS) {
    const d = Math.hypot(x - p.x, z - p.z) + (p.paved ? 0 : (noise(x / 3, z / 3, 8) - 0.5) * 2.4);
    if (d < p.r) h = p.h;
    else if (d < p.r + BLEND) {
      const t = (d - p.r) / BLEND;
      const s = t * t * (3 - 2 * t);
      h = p.h + (h - p.h) * s;
    }
  }
  const river = riverDistance(x, z);
  if (river < 2.3) return 0;
  if (river < 4.2) h = Math.min(h, 1 + ((river - 2.3) / 1.9) * 1.4);
  if (h < 0.6) return 0;
  return Math.max(1, Math.round(h));
}

export function groundAt(x, z) {
  const h = heightAt(x, z);
  if (h === 0) return 'bed';
  if (riverDistance(x, z) < 4.2) return 'sand';
  if (z > 30 && h <= 2 && southOpening(x, z) > 0.2) return 'sand';
  if (onPath(x, z)) return 'path';
  if (PLATEAUS.some(p => p.paved && Math.hypot(x - p.x, z - p.z) < p.r)) return 'path';
  if (h >= 18 + Math.round(noise(x / 6, z / 6, 6) * 2)) return 'snow';
  if (h >= 10 + Math.round(noise(x / 4, z / 4, 4) * 2)) return 'stone';
  return 'grass';
}

export const forestAt = (x, z) => noise(x / 10, z / 10, 5);

export function isReserved(x, z, margin = 1.5) {
  if (riverDistance(x, z) < 4.6) return true;
  if (z > 20 && Math.abs(x) < 26) return true;
  if (Math.hypot(x, z - 23) < 15) return true;
  if (SIGHTLINES.some(line => distToSegment(x, z, line) < 9)) return true;
  if (Math.hypot(x + 26, z - 5) < 8) return true;
  if (PATHS.some(p => distToSegment(x, z, p) < 1.3 + margin)) return true;
  return PLATEAUS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + margin);
}

// ---------- world.ts colours ----------
export const TOP = {
  grass: ['#86c25a', '#7ab852', '#92cc64', '#80bd56'],
  sand: ['#e3d2a0', '#dccb97'],
  path: ['#c7a878', '#bf9f70', '#cdb083'],
  stone: ['#a39382', '#978877', '#9c8c7b'],
  snow: ['#f4f6f5', '#eceff0'],
  bed: ['#c9bb8c', '#bfb183'],
  water: ['#4f9fd8'],
  farm: ['#6d4c35'],
};
export const BODY = {
  grass: '#8a6748', sand: '#cdbb86', path: '#8a6748', stone: '#8e7f6f', snow: '#dfe6ea', bed: '#b3a57a',
  water: '#3b84c0', farm: '#6d4c35',
};
export const HIGH_ROCK = ['#8c8fa6', '#7d819a', '#868aa0'];
export const WINDOW_LIGHT = '#ffc070';

// ---------- models.ts colours ----------
export const K = {
  cream: '#efe3c8', creamD: '#dfd0ac', timber: '#6f4e37', wood: '#8b6b4a', woodD: '#5e4630',
  coral: '#c8553d', coralD: '#a8432f', teal: '#2f7f79', tealD: '#25655f', navy: '#27374d', navyD: '#1c2838',
  glass: '#9fd3e6', screen: '#8fcfe4', stone: '#9aa0a6', stoneD: '#7d848b', stoneL: '#c3c7c9',
  leaf: '#4f9a4d', leafD: '#3d7f3f', leafL: '#66ad5b', pine: '#2c6e5a', pineD: '#205848',
  yellow: '#e8c15a', white: '#f5f3ea', red: '#d2493a', pink: '#e79aa0', orange: '#e58f3c', black: '#22252b',
  soil: '#6d4c35', crop: '#9bbf4f', gold: '#e3b341', fire: '#ffb347', blue: '#4f86c6',
};
export const AUTUMN = ['#e0913a', '#c9772b', '#edb05a'];
export const BLOSSOM = ['#f0a9b8', '#e08fa3', '#f7c6d0'];

// ---------- island sampling ----------
export const ISLAND = {
  size: 40,      // columns per side
  scale: 2.4,    // world blocks per column
  vscale: 0.6,  // world height -> column height
  radius: 19.2,  // island disc radius, in columns
  rotation: 22,  // grid turned this many degrees to the world: the lake faces front-left, the river runs across
};

/** Column (i, j) -> world (x, z). The grid is turned `rotation` degrees to the world. */
export function toWorld(i, j, { size, scale, rotation = ISLAND.rotation } = ISLAND) {
  const c = (size - 1) / 2, t = (rotation * Math.PI) / 180;
  const u = (i - c) * scale, v = (j - c) * scale;
  return { x: u * Math.cos(t) - v * Math.sin(t), z: u * Math.sin(t) + v * Math.cos(t) + 3 };
}
/** World (x, z) -> fractional column (i, j). */
export function toGrid(x, z, { size, scale, rotation = ISLAND.rotation } = ISLAND) {
  const c = (size - 1) / 2, t = (rotation * Math.PI) / 180;
  const zz = z - 3;
  return { i: c + (x * Math.cos(t) + zz * Math.sin(t)) / scale, j: c + (-x * Math.sin(t) + zz * Math.cos(t)) / scale };
}

/** Prop ids written to island.json. Each is a small voxel model in column units (see PROPS). */
export function buildIsland(opts = ISLAND) {
  const { size, scale, vscale, radius } = opts;
  opts = { ...ISLAND, ...opts };
  const c = (size - 1) / 2;
  const cols = new Array(size * size).fill(null);
  const at = (i, j) => (i < 0 || j < 0 || i >= size || j >= size ? null : cols[j * size + i]);

  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      // A ragged round island: the coast wanders by a column or so.
      const ang = Math.atan2(j - c, i - c);
      const rr = radius + (noise(Math.cos(ang) * 3 + 9, Math.sin(ang) * 3 + 9, 31) - 0.5) * 3.2;
      const dist = Math.hypot(i - c, j - c);
      if (dist > rr) continue;
      // Mountains slope down to the coast instead of ending in a cut cliff.
      const coast = Math.min(1, Math.max(0, (rr - dist) / 4.5));
      // Only on the side facing the viewer (+i+j): the back rim keeps the mountain ring, whose
      // cut faces are never seen.
      const front = dist ? (i - c + (j - c)) / (dist * Math.SQRT2) : 0;
      const w = Math.min(1, Math.max(0, (front + 0.55) / 0.6));
      const taper = 1 - w * (1 - (0.3 + 0.7 * coast * coast * (3 - 2 * coast)));
      const { x, z } = toWorld(i, j, opts);
      // Sample a 3x3 patch so the downsampled ground is honest about water and height.
      let wet = 0, sum = 0, n = 0;
      for (const dx of [-0.6, 0, 0.6]) for (const dz of [-0.6, 0, 0.6]) {
        const h = heightAt(Math.floor(x + dx), Math.floor(z + dz));
        if (h === 0) wet++; else { sum += h; n++; }
      }
      const gx = Math.floor(x), gz = Math.floor(z);
      // The river is widened a touch: at island scale a true-width river vanishes behind its banks.
      if (wet >= 3 || riverDistance(x, z) < 3.1) { cols[j * size + i] = [1, 'water']; continue; }
      const hw = sum / n;
      let ground = groundAt(gx, gz);
      if (ground === 'bed' || (riverDistance(x, z) < 5.6 && ground !== 'stone' && ground !== 'snow')) ground = 'sand';
      // Beaches and river banks sit just above the water, so the river reads from the iso view.
      const h = ground === 'sand' ? 1 : Math.max(2, Math.round(hw * vscale + 0.45));
      // A low floodplain either side of the river, so it isn't hidden behind its own front bank.
      const rd = riverDistance(x, z), low = ground !== 'stone' && ground !== 'snow' && ground !== 'path';
      const hh = low && rd < 8 ? 1 : low && rd < 12 ? Math.min(h, 2) : h;
      cols[j * size + i] = [hh > 3 ? Math.max(3, Math.round(hh * taper)) : hh, ground];
      if (ground === 'stone' && hw >= 13) cols[j * size + i][1] = 'rock';
    }
  }

  // ---- landmarks, at the column nearest their plateau ----
  const put = (id, wx, wz, prop) => {
    const g = toGrid(wx, wz, opts);
    const i = Math.round(g.i), j = Math.round(g.j);
    const col = at(i, j);
    if (col) col[2] = prop;
    return { i, j };
  };
  const P = id => plateau(id);
  put('design', P('design').x, P('design').z, 'studio');
  put('code', P('code').x, P('code').z, 'lab');
  put('events', P('events').x, P('events').z + 1, 'marquee');
  put('plaza', P('plaza').x, P('plaza').z, 'well');
  put('cottage-a', P('cottage-a').x, P('cottage-a').z, 'cottage-teal');
  put('cottage-b', P('cottage-b').x, P('cottage-b').z, 'cottage-coral');
  put('cottage-c', P('cottage-c').x, P('cottage-c').z, 'cottage-yellow');
  put('windmill', P('windmill').x, P('windmill').z, 'windmill');
  put('lookout', P('lookout').x - 3.5, P('lookout').z - 1.5, 'tent');
  put('signpost', 4.4, 22.6, 'signpost');
  // Farm: a patch of tilled columns.
  const f = toGrid(P('farm').x, P('farm').z, opts);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const col = at(Math.round(f.i) + di, Math.round(f.j) + dj);
    if (col && col[1] !== 'water') { col[1] = 'farm'; col.length = 2; }
  }
  // Bridge: deck over every water column the main path crosses.
  for (let wz = riverZ(0) - 4; wz <= riverZ(0) + 4; wz += 0.5) {
    const g = toGrid(0.5, wz, opts);
    const col = at(Math.round(g.i), Math.round(g.j));
    if (col && col[1] === 'water') col[2] = 'bridge';
  }
  // Lanterns at the bridge ends, lamps along the path (as in world.ts).
  for (const [x, z] of [[-1.8, riverZ(0) - 5.2], [2.4, riverZ(0) + 5.2], [2.2, 15], [-1.8, 2], [-4, -4], [4.5, -10], [-3.6, 19.6]]) {
    const g = toGrid(x, z, opts);
    const col = at(Math.round(g.i), Math.round(g.j));
    if (col && !col[2] && col[1] !== 'water') col[2] = 'lantern';
  }

  // ---- scatter: woods, mountain pines, rocks, bushes, flowers (world.ts scatter, per column) ----
  const busy = (i, j) => {
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = at(i + di, j + dj); if (q && q[2]) return true; }
    return false;
  };
  const landmark = (i, j, r) => {
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const q = at(i + di, j + dj);
      if (q && q[2] && !/^(pine|tree|rock|bush|flower)/.test(q[2])) return true;
    }
    return false;
  };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const col = at(i, j);
      if (!col || col[2]) continue;
      const [h, ground] = col;
      const { x, z } = toWorld(i, j, opts);
      const gx = Math.floor(x), gz = Math.floor(z);
      const roll = hash(i, j, 21);
      if (landmark(i, j, 2)) continue;
      if (ground === 'stone' || ground === 'rock' || ground === 'snow') {
        if (h < 13 && roll < 0.16 && !busy(i, j)) col[2] = ground === 'snow' ? 'pine-snow' : 'pine';
        else if (roll > 0.95) col[2] = 'rock';
        continue;
      }
      if (ground !== 'grass') continue;
      if (!clearing(gx, gz)) {
        const woods = forestAt(gx, gz);
        const density = woods > 0.55 ? 0.55 : woods > 0.4 ? 0.22 : 0.06;
        if (roll < density && !busy(i, j)) {
          const kind = hash(i, j, 23), special = hash(i, j, 27);
          col[2] = h >= 6 || kind < 0.35 ? 'pine' : special < 0.08 ? 'tree-autumn' : special < 0.14 ? 'tree-blossom' : 'tree';
          continue;
        }
        if (roll > 0.985) { col[2] = 'rock'; continue; }
        if (roll > 0.95) { col[2] = 'bush'; continue; }
      }
      if (hash(i, j, 25) < 0.16) col[2] = 'flower';
    }
  }

  return {
    size, scale, vscale,
    rotation: opts.rotation,
    note: 'Downsampled crop of the portfolio valley (aadit-portfolio src/world/voxel). cols is row-major: cols[j*size+i] = [height, ground, prop?] or null outside the island. One column = `scale` world blocks; the grid is turned `rotation` degrees: world x = u·cosθ − v·sinθ, z = u·sinθ + v·cosθ + 3 with (u, v) = ((i, j) − centre)·scale. Water columns have height 1 (the surface is drawn a little below the top); beaches are height 1, land is 2+.',
    grounds: Object.keys(TOP).concat('rock'),
    props: Object.keys(PROPS),
    cols,
  };
}

/** Lighter than isReserved: the README view has no camera sightlines to keep open. */
function clearing(x, z) {
  // Wide: at island scale anything tall near the river hides it from the iso view.
  if (riverDistance(x, z) < 13) return true;
  if (Math.hypot(x, z - 23) < 9) return true;
  if (PATHS.some(p => distToSegment(x, z, p) < 2.6)) return true;
  return PLATEAUS.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 1.5);
}

// ---------- props, in column units: [dx, dy, dz, colour, flag?] ----------
// flag: 'win' (window decal on visible sides), 'lamp' (glows at night), 'deco' (top decal only)
const plus = (y, c) => [[0, y, 0, c], [1, y, 0, c], [-1, y, 0, c], [0, y, 1, c], [0, y, -1, c]];
const square = (x0, x1, z0, z1, y, c, flag) => {
  const out = [];
  for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) out.push([x, y, z, c, flag]);
  return out;
};
const pine = top => [[0, 0, 0, K.woodD], ...plus(1, K.pineD), [0, 2, 0, K.pine], [0, 3, 0, top]];
const tree = ([a, c, l]) => [[0, 0, 0, K.wood], ...square(-1, 1, -1, 1, 1, a).map((v, k) => (k % 2 ? [v[0], v[1], v[2], c] : v)), ...plus(2, l)];
const cottage = (roof, roofD) => [
  ...square(-1, 1, -1, 0, 0, K.cream, 'win'),
  ...square(-1, 1, -1, 0, 1, roof),
  ...square(-1, 1, -1, -1, 2, roofD),
  [1, 3, -1, K.stoneD],
];
export const PROPS = {
  pine: pine(K.pine),
  'pine-snow': pine(K.white),
  tree: tree([K.leaf, K.leafD, K.leafL]),
  'tree-autumn': tree(AUTUMN),
  'tree-blossom': tree(BLOSSOM),
  rock: [[0, 0, 0, K.stone]],
  bush: [[0, 0, 0, K.leafD]],
  flower: [[0, 0, 0, K.coral, 'deco']],
  'cottage-teal': cottage(K.teal, K.tealD),
  'cottage-coral': cottage(K.coral, K.coralD),
  'cottage-yellow': cottage(K.yellow, K.gold),
  studio: [
    ...square(-1, 2, -1, 1, 0, K.cream, 'win'),
    ...square(-1, 2, -1, 1, 1, K.cream, 'win'),
    ...square(-1, 2, -1, 1, 2, K.coral),
    ...square(-1, 2, 0, 0, 3, K.coralD),
    [2, 4, -1, K.stoneD],
    [3, 0, 2, K.gold], [3, 1, 2, K.gold], [3, 2, 2, K.coral], // the giant pencil
  ],
  lab: [
    ...square(-1, 2, -1, 1, 0, K.navy, 'win'),
    ...square(-1, 2, -1, 1, 1, K.navy, 'win'),
    ...square(-1, 2, -1, 1, 2, K.white),
    [1, 3, -1, K.stoneL], [1, 4, -1, K.stoneL], [1, 5, -1, K.red, 'lamp'],
    [3, 0, 1, K.stoneL], [3, 1, 1, K.stoneL, 'lamp'],
  ],
  marquee: [
    ...square(-2, 2, -1, 1, 0, K.cream), ...square(-2, 2, -1, 1, 1, K.coral),
    ...square(-1, 1, -1, 1, 2, K.orange), [0, 3, 0, K.cream], [0, 4, 0, K.teal],
    [4, 0, -2, K.red], [4, 1, -2, K.cream], [4, 2, -2, K.red], [4, 3, -2, K.gold],
    [-2, 0, 3, K.wood], [-1, 0, 3, K.woodD], [-2, 1, 3, K.black, 'lamp'],
  ],
  well: [[0, 0, 0, K.stone], [0, 1, 0, K.woodD], [0, 2, 0, K.coral], [1, 2, 0, K.coralD], [-1, 2, 0, K.coralD]],
  windmill: [
    ...square(-1, 0, -1, 0, 0, K.cream, 'win'), ...square(-1, 0, -1, 0, 1, K.cream),
    [0, 2, 0, K.creamD], [0, 3, 0, K.cream, 'win'], [0, 4, 0, K.cream],
    ...plus(5, K.coral), [0, 6, 0, K.coralD],
  ],
  tent: [...square(-1, 0, -1, 0, 0, K.orange), [-1, 1, 0, K.creamD], [0, 1, 0, K.creamD], [0, 1, -1, K.creamD], [-1, 1, -1, K.creamD], [-1, 2, -1, K.orange], [0, 0, 2, K.wood]],
  signpost: [[0, 0, 0, K.woodD], [0, 1, 0, K.woodD]],
  lantern: [],   // drawn as a sprite (post + flame) by the renderers
  bridge: [[0, 0, 0, K.wood, 'deck']],
};

/** Flower petal colours, picked per column. */
export const PETALS = [K.coral, K.yellow, K.pink, K.white, K.orange];

/** Top colour for a column, chosen the way world.ts does (hash of position into the tone list). */
export function topColour(i, j, ground) {
  const tones = ground === 'rock' ? HIGH_ROCK : TOP[ground];
  return tones[Math.floor(hash(i, j, 9) * tones.length)];
}
export const bodyColour = ground => (ground === 'rock' ? '#7d819a' : BODY[ground]);
