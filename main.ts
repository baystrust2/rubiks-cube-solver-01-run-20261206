// Rubik's Cube solver: Kociemba two-phase search (kit baseline twophase.mjs, MIT, NOTICE)
// run in four orientations of the cube, keeping the shortest solution found.
//
// Why four orientations: the two-phase search treats the U/D axis specially
// (phase 1 drives the cube into the <U, D, R2, F2, L2, B2> subgroup), so the
// same scramble can be much easier with a different axis on top. Rotating the
// cube (identity, x, z, x^2) puts the old F/B axis, the old R/L axis, and the
// old U/D axis upside-down on top in turn, and each view gets its own search.
// A solution found on a rotated cube is mapped back to the original faces.
//
// Budget: node counts only, never the clock, so two runs are byte-identical.
// Per cube: one first-solution search per orientation (secures an answer),
// then a 10,000,000-node improve search per orientation. On the practice set
// that averages 19.10 moves (score 697,332) against the house baseline's
// 21.8 moves (585,405), in about 18 s of wall for the whole set on 1 CPU —
// well inside the 60 s budget, with room for a harder final set.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// 10,000,000 improve-search nodes per orientation (4 orientations x 10M).
const IMPROVE_NODES = 10_000_000;
const MAX_LENGTH = 22;

const FACES = 'URFDLB';

// facelet (face, r, c) -> 3D coords; x right, y up, z out of F.
function posOf(face, r, c) {
  switch (face) {
    case 'U': return [c - 1, 1, r - 1];
    case 'D': return [c - 1, -1, 1 - r];
    case 'F': return [c - 1, 1 - r, 1];
    case 'B': return [1 - c, 1 - r, -1];
    case 'R': return [1, 1 - r, 1 - c];
    case 'L': return [-1, 1 - r, c - 1];
  }
}
function idxOf(x, y, z, face) {
  // facelet identity is (position, normal): the face comes from the rotated
  // normal, (r, c) from the rotated position.
  let r, c;
  switch (face) {
    case 'U': c = x + 1; r = z + 1; break;
    case 'D': c = x + 1; r = 1 - z; break;
    case 'F': c = x + 1; r = 1 - y; break;
    case 'B': c = 1 - x; r = 1 - y; break;
    case 'R': r = 1 - y; c = 1 - z; break;
    case 'L': r = 1 - y; c = z + 1; break;
  }
  return FACES.indexOf(face) * 9 + r * 3 + c;
}
const NORMALS = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
const BY_NORMAL = {};
for (const f of FACES) BY_NORMAL[NORMALS[f].join(',')] = f;

// A rotation maps each facelet position to its new position (perm[newIdx] =
// oldIdx) and each old face to its new face (faceMap).
function makeRot(fn) {
  const perm = new Array(54);
  const faceMap = {};
  for (let i = 0; i < 54; i++) {
    const f = FACES[(i / 9) | 0];
    const rc = i % 9;
    const p = posOf(f, (rc / 3) | 0, rc % 3);
    const q = fn(p[0], p[1], p[2]);
    const m = fn(...NORMALS[f]);
    const nf = BY_NORMAL[m.join(',')];
    perm[idxOf(q[0], q[1], q[2], nf)] = i;
  }
  for (const f of FACES) {
    const q = fn(...NORMALS[f]);
    faceMap[f] = BY_NORMAL[q.join(',')];
  }
  return { perm, faceMap };
}
const rotX = makeRot((x, y, z) => [x, -z, y]); // U->F: new UD axis = old FB axis
const rotZ = makeRot((x, y, z) => [-y, x, z]); // U->L: new UD axis = old RL axis
// Compose two rotations: apply b first, then a.
const comp = (a, b) => ({
  perm: a.perm.map((_, j) => a.perm[b.perm[j]]),
  faceMap: Object.fromEntries(Object.entries(a.faceMap).map(([k, v]) => [k, b.faceMap[v]])),
});
const rotX2 = comp(rotX, rotX); // U->D: same axis, flipped
const ROTS = [
  { name: 'id', perm: null, faceMap: null },
  { name: 'x', ...rotX },
  { name: 'z', ...rotZ },
  { name: 'x2', ...rotX2 },
];

// Rotate a facelet string, then rename colours so the centres match the
// fixed frame again.
function rotFacelets(s, perm, faceMap) {
  if (!perm) return s;
  const out = new Array(54);
  for (let j = 0; j < 54; j++) out[j] = faceMap[s[perm[j]]];
  return out.join('');
}

// A move on the rotated cube (face f') back to the original face f, where
// faceMap[f] = f'.
function unmapMoves(moves, faceMap) {
  if (!faceMap) return moves;
  const inv = {};
  for (const f of FACES) inv[faceMap[f]] = f;
  return moves.map((m) => FACES.indexOf(inv[FACES[(m / 3) | 0]]) * 3 + (m % 3));
}

function solveCube(facelets) {
  const orig = Cube.fromFacelets(facelets);
  if (orig === null) throw new Error('cube.txt names no cube');
  let best = null;
  for (const rot of ROTS) {
    const cube = Cube.fromFacelets(rotFacelets(facelets, rot.perm, rot.faceMap));
    if (cube === null) throw new Error('rotated cube invalid: ' + rot.name);
    // Secure a first solution in this orientation, then keep searching for
    // shorter ones until the node budget is spent.
    const first = solve(cube, { maxLength: MAX_LENGTH, first: true });
    const improved = solve(cube, { maxLength: MAX_LENGTH, nodes: IMPROVE_NODES, first: false });
    const cand = improved.moves && (!first.moves || improved.moves.length < first.moves.length)
      ? improved.moves
      : first.moves;
    if (cand && (!best || cand.length < best.length)) best = unmapMoves(cand, rot.faceMap);
  }
  if (!best) throw new Error('no solution found');
  // Guard: never emit a solution that does not solve the cube.
  if (!orig.clone().apply(best).isSolved()) throw new Error('solution does not solve the cube');
  return best;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
