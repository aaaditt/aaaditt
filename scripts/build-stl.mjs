// The island as 3D models GitHub can spin, built from data/island.json (run build-valley first).
//   node scripts/build-stl.mjs
// -> assets/island.stl        ASCII, greedy-meshed terrain only, small enough to inline in a ```stl block
// -> assets/island-hires.stl  binary, terrain + every prop voxel (trees, houses, windmill...)
// Axes: STL is z-up. Grid i -> X, grid j -> Y = size - j (so the mesh isn't mirrored), height -> Z.
import { readFileSync, writeFileSync } from 'node:fs';
import { PROPS } from './valley/world.mjs';

const island = JSON.parse(readFileSync('data/island.json', 'utf8'));
const N = island.size;
const colAt = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? null : island.cols[j * N + i]);
const hAt = (i, j) => { const c = colAt(i, j); return c ? c[0] : 0; };

/** Greedy rectangles over a W x H boolean mask: [x, y, w, h][]. */
function rects(W, H, get) {
  const used = new Uint8Array(W * H);
  const out = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (used[y * W + x] || !get(x, y)) continue;
    let w = 1;
    while (x + w < W && !used[y * W + x + w] && get(x + w, y)) w++;
    let h = 1;
    grow: while (y + h < H) {
      for (let k = 0; k < w; k++) if (used[(y + h) * W + x + k] || !get(x + k, y + h)) break grow;
      h++;
    }
    for (let dy = 0; dy < h; dy++) for (let k = 0; k < w; k++) used[(y + dy) * W + x + k] = 1;
    out.push([x, y, w, h]);
  }
  return out;
}

// Quads in voxel space (i, up, j) -> two STL triangles, wound counter-clockwise seen from outside.
// Heights are exaggerated 1.6x: at true scale a 32-block-wide island reads as a flat blob in a viewer.
const toStl = ([i, up, j]) => [i, N - j, +(up * 1.6).toFixed(2)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function quad(tris, pts, normalVox) {
  let p = pts.map(toStl);
  const n = toStl(normalVox).map((v, k) => v - toStl([0, 0, 0])[k]); // direction only
  if (dot(cross(sub(p[1], p[0]), sub(p[2], p[0])), n) < 0) p = [p[0], p[3], p[2], p[1]];
  tris.push([n, p[0], p[1], p[2]], [n, p[0], p[2], p[3]]);
}

// ---------- terrain, greedy ----------
function terrainTris() {
  const tris = [];
  const maxH = Math.max(...island.cols.filter(Boolean).map(c => c[0]));
  // tops, one height at a time
  for (let h = 1; h <= maxH; h++) {
    for (const [x, y, w, d] of rects(N, N, (i, j) => hAt(i, j) === h && !!colAt(i, j))) {
      quad(tris, [[x, h, y], [x + w, h, y], [x + w, h, y + d], [x, h, y + d]], [0, 1, 0]);
    }
  }
  // bottom
  for (const [x, y, w, d] of rects(N, N, (i, j) => !!colAt(i, j))) {
    quad(tris, [[x, 0, y], [x + w, 0, y], [x + w, 0, y + d], [x, 0, y + d]], [0, -1, 0]);
  }
  // sides: for each boundary line, a (along x height) mask of exposed unit squares
  for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (let line = 0; line < N; line++) {
      const cell = a => (di ? [line, a] : [a, line]);
      const exposed = (a, z) => {
        const [i, j] = cell(a);
        return z < hAt(i, j) && z >= hAt(i + di, j + dj);
      };
      for (const [a, z, w, h] of rects(N, maxH, exposed)) {
        if (di) {
          const X = di > 0 ? line + 1 : line;
          quad(tris, [[X, z, a], [X, z, a + w], [X, z + h, a + w], [X, z + h, a]], [di, 0, 0]);
        } else {
          const Z = dj > 0 ? line + 1 : line;
          quad(tris, [[a, z, Z], [a + w, z, Z], [a + w, z + h, Z], [a, z + h, Z]], [0, 0, dj]);
        }
      }
    }
  }
  return tris;
}

// ---------- terrain + props, per voxel face (binary) ----------
function voxelTris() {
  const solid = new Set();
  const k = (x, y, z) => `${x},${y},${z}`;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const c = colAt(i, j);
    if (!c) continue;
    for (let y = 0; y < c[0]; y++) solid.add(k(i, y, j));
    for (const [dx, dy, dz] of c[2] ? PROPS[c[2]] || [] : []) solid.add(k(i + dx, c[0] + dy, j + dz));
  }
  const tris = [];
  for (const key of solid) {
    const [x, y, z] = key.split(',').map(Number);
    for (const [nx, ny, nz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      if (solid.has(k(x + nx, y + ny, z + nz))) continue;
      // the face of the unit cube on side (nx,ny,nz)
      const c = [x + 0.5 + nx / 2, y + 0.5 + ny / 2, z + 0.5 + nz / 2];
      const u = nx ? [0, 0.5, 0] : [0.5, 0, 0], v = nz ? [0, 0.5, 0] : ny ? [0, 0, 0.5] : [0, 0, 0.5];
      const P = (a, b) => [c[0] + a * u[0] + b * v[0], c[1] + a * u[1] + b * v[1], c[2] + a * u[2] + b * v[2]];
      quad(tris, [P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], [nx, ny, nz]);
    }
  }
  return tris;
}

// ---------- writers ----------
const num = v => (Number.isInteger(v) ? String(v) : String(+v.toFixed(3)));
function ascii(tris, name) {
  let s = `solid ${name}\n`;
  for (const [n, a, b, c] of tris) {
    s += `facet normal ${n.map(num).join(' ')}\nouter loop\n`
      + `vertex ${a.map(num).join(' ')}\nvertex ${b.map(num).join(' ')}\nvertex ${c.map(num).join(' ')}\n`
      + 'endloop\nendfacet\n';
  }
  return s + `endsolid ${name}\n`;
}
function binary(tris, name) {
  const buf = Buffer.alloc(84 + tris.length * 50);
  buf.write(`${name} - aaaditt valley`.padEnd(80, ' ').slice(0, 80), 0, 'ascii');
  buf.writeUInt32LE(tris.length, 80);
  let o = 84;
  for (const t of tris) {
    for (const v of t) for (const x of v) { buf.writeFloatLE(x, o); o += 4; }
    buf.writeUInt16LE(0, o); o += 2;
  }
  return buf;
}

const low = terrainTris();
const lowText = ascii(low, 'valley');
writeFileSync('assets/island.stl', lowText);
const hi = voxelTris();
writeFileSync('assets/island-hires.stl', binary(hi, 'valley'));
console.log(`island.stl (ascii) ${low.length} triangles, ${(lowText.length / 1024).toFixed(1)} KB`);
console.log(`island-hires.stl (binary) ${hi.length} triangles, ${((84 + hi.length * 50) / 1024).toFixed(1)} KB`);
