// Lower Puddle: everything behind the work site, from the road at z=-9 back to the hills.
// The village is built once. After that only groups and instance matrices move, and every
// frame is worked out from the time, the cheer and the flush alone, so stills repeat.
import * as T from 'three';
import { black, dark, glass, group, label, Parts, randomSequence, steel, TAU, white, type XYZ } from './art';

export interface VillageState {
  /** 0 to 1, how excited the village is. */
  cheer: number;
  /** Seconds since everyone flushed, or -1. */
  flush: number;
}

const trim = 0xfffaf0, timber = 0x9a7650, plank = 0xb98f62, stone = 0xa9a59b, soil = 0x7a5738;
const navy = 0x27476b, slate = 0x4c5668, rust = 0x8a5a44, moss = 0x3f6b57;
const lit = 0xffe67c, unlit = 0x2c5468;

const clamp = (v: number) => v < 0 ? 0 : v > 1 ? 1 : v;
/** 0 at a, 1 at b, eased. Works with a above b. */
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const darker = (c: number, k = .86) =>
  Math.round((c >> 16) * k) << 16 | Math.round((c >> 8 & 255) * k) << 8 | Math.round((c & 255) * k);

// ---- The land -------------------------------------------------------------------------------

/** The harbour climbs very slightly as it goes back, so it reads as water from a low camera. */
const sea = (z: number) => -.55 + Math.max(0, -28 - z) * .02;
const YARD = 1.7;

function land(x: number, z: number) {
  // The bank drops away behind the first house on the right, so the lane reaches the wharf on the level.
  const right = ease(8.7, 10.5, x) * (1 - ease(-22.4, -25, z) * ease(17, 14.5, x)), left = ease(-6.8, -10, x), side = Math.max(right, left);
  let y = side * ease(-14.3, -16.5, z) * (YARD + 1.1 * ease(26, 60, Math.abs(x)));
  y += left * 6.5 * ease(-20, -54, x) * ease(-27, -56, z) + 6 * ease(50, 90, x) * ease(-24, -60, z);
  // How far this point is out into the harbour.
  const out = Math.min(-26.6 - 1.4 * right - z, x + 16.5 + (-30 - z) * .5, 52 + (-30 - z) * .25 - x);
  y += (-2.4 - y) * ease(-.6, 3.4, out);
  // The low point that carries the lighthouse.
  const d = ((x - 25) / 14.6) ** 2 + ((z + 64) / 5) ** 2;
  if (d < 1.6) y = Math.max(y, 2.7 - 2.6 * d);
  return y;
}

function terrain(parent: T.Object3D) {
  const xs: number[] = [], zs: number[] = [];
  for (let x = -146; x < -46; x += 10) xs.push(x);
  for (let x = -46; x <= 74; x += 1.3) xs.push(x);
  for (let x = 80; x <= 150; x += 10) xs.push(x);
  for (let z = -13.6; z > -32; z -= .75) zs.push(z);
  for (let z = -32; z >= -98; z -= 1.65) zs.push(z);
  const pos: number[] = [], tint: number[] = [], index: number[] = [];
  const grass = new T.Color(0x7cc04f), deep = new T.Color(0x62ad4a), sand = new T.Color(0xe9d3a0), c = new T.Color();
  for (const z of zs) for (const x of xs) {
    const y = land(x, z);
    pos.push(x, y, z);
    const patch = .5 + .5 * Math.sin(x * .33 + Math.sin(z * .4) * 1.7);
    c.copy(grass).lerp(deep, Math.max(ease(2.4, 8, y), patch * .3)).lerp(sand, 1 - ease(.02, .34, y - sea(z)) * (z < -24 ? 1 : 0) - (z < -24 ? 0 : 1));
    tint.push(c.r, c.g, c.b);
  }
  const w = xs.length;
  for (let j = 1; j < zs.length; j++) for (let i = 1; i < w; i++) {
    const a = (j - 1) * w + i - 1, b = a + 1, d = a + w, e = d + 1;
    const drowned = (k: number) => pos[k * 3 + 1] < sea(pos[k * 3 + 2]) - .7;
    if (drowned(a) && drowned(b) && drowned(d) && drowned(e)) continue;
    index.push(a, b, e, a, e, d);
  }
  // The water: pale by the shore, bluer out towards the hills.
  const shallow = new T.Color(0x63cdd6), blue = new T.Color(0x2f93c4);
  let k = pos.length / 3;
  for (const z of [-24, -34, -48, -70, -100, -140]) {
    c.copy(shallow).lerp(blue, ease(-26, -75, z));
    for (const x of [-190, 190]) { pos.push(x, sea(z), z); tint.push(c.r, c.g, c.b); }
    if (z < -24) index.push(k - 2, k - 1, k + 1, k - 2, k + 1, k);
    k += 2;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
  m.receiveShadow = true;
  parent.add(m);
}

function roadway(p: Parts) {
  const strip = (colour: number, near: number, far: number, y: number, a = -150, b = 150) =>
    p.quad(colour, [a, y, near], [b, y, near], [b, y, far], [a, y, far]);
  strip(0x7cc04f, -9, -9.4, 0);
  strip(0xc9bfa6, -9.4, -9.8, .005);
  strip(0x66717c, -9.8, -13.2, .01);
  strip(0xc9bfa6, -13.2, -13.6, .005);
  strip(0xf4f1e6, -10, -10.12, .035); strip(0xf4f1e6, -12.88, -13, .035);
  for (let x = -72; x < 72; x += 4) strip(0xffc93c, -11.38, -11.6, .035, x, x + 2.2);
}

/** A ribbon of gravel that lies on the land. */
function track(p: Parts, colour: number, from: [number, number], to: [number, number], width: number) {
  const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / .6);
  const at = (t: number, s: number): XYZ => {
    const x = from[0] + (to[0] - from[0]) * t + s * width / 2, z = from[1] + (to[1] - from[1]) * t;
    return [x, land(x, z) + .05, z];
  };
  for (let i = 0; i < n; i++) p.quad(colour, at(i / n, -1), at(i / n, 1), at((i + 1) / n, 1), at((i + 1) / n, -1));
}

// ---- Houses ---------------------------------------------------------------------------------

interface Home {
  x: number; z: number; w: number; d: number; h: number; rise: number;
  kind: 'gable' | 'side' | 'tall' | 'hall';
  paint: number; roof: number; door: number; turn: number;
  /** Seconds into the flush when this one jumps. */
  at: number;
  smoke?: boolean;
}

// Left to right. The two either side of the middle leave the harbour open behind the liner.
// Lit windows are yellow, so yellow walls stay out at the edge.
const homes: Home[] = [
  { x: -40, z: -21, w: 4.4, d: 4.4, h: 2.6, rise: 2, kind: 'side', paint: 0xffcb3d, roof: slate, door: navy, turn: .1, at: 0 },
  { x: -33.2, z: -19.6, w: 4.2, d: 4.6, h: 3, rise: 2.2, kind: 'gable', paint: 0x74cfa0, roof: rust, door: navy, turn: .08, at: .14 },
  { x: -26.2, z: -21.4, w: 4.1, d: 4.4, h: 4.6, rise: 1.8, kind: 'tall', paint: 0x4d93e0, roof: slate, door: 0xff9d47, turn: .07, at: .5 },
  { x: -20, z: -19.8, w: 4.4, d: 4.4, h: 2.6, rise: 2.3, kind: 'side', paint: 0xb18be0, roof: slate, door: 0x2d8f8b, turn: .06, at: 1.08, smoke: true },
  { x: -12.9, z: -20.4, w: 4.2, d: 4.6, h: 3.1, rise: 2.3, kind: 'gable', paint: 0xff9fbb, roof: slate, door: 0x2d8f8b, turn: .05, at: 1.7 },
  { x: 12.7, z: -19.8, w: 4.1, d: 4.4, h: 4.5, rise: 1.8, kind: 'tall', paint: 0x35bdb6, roof: slate, door: 0xff8a4a, turn: -.05, at: 2, smoke: true },
  { x: 19, z: -21.2, w: 5.2, d: 5.4, h: 3, rise: 2.4, kind: 'hall', paint: 0xfff3d6, roof: navy, door: navy, turn: -.06, at: 1.38 },
  { x: 26, z: -19.8, w: 4.4, d: 4.4, h: 2.6, rise: 2.2, kind: 'side', paint: 0xff9d47, roof: moss, door: 0x2d8f8b, turn: -.07, at: .78 },
  { x: 33, z: -20.8, w: 4.2, d: 4.6, h: 3, rise: 2.2, kind: 'gable', paint: 0xb7d957, roof: slate, door: navy, turn: -.08, at: .28 },
];

interface Pane { home: number; at: XYZ; w: number; h: number; warm: boolean; }

function house(p: Parts, s: Home, home: number, panes: Pane[], warm: () => boolean) {
  const W = s.w / 2, D = s.d / 2, base = .35, H = base + s.h, front = s.kind !== 'side';
  const line = darker(s.paint, .88);
  p.box(stone, [0, base / 2 - .1, 0], [s.w + .18, base + .2, s.d + .18]);
  p.box(s.paint, [0, base + s.h / 2, 0], [s.w, s.h, s.d]);
  for (let y = base + .42; y < H - .1; y += .42) {
    p.quad(line, [-W, y, D + .012], [W, y, D + .012], [W, y + .055, D + .012], [-W, y + .055, D + .012]);
    p.quad(line, [W + .012, y, D], [W + .012, y, -D], [W + .012, y + .055, -D], [W + .012, y + .055, D]);
    p.quad(line, [-W - .012, y, -D], [-W - .012, y, D], [-W - .012, y + .055, D], [-W - .012, y + .055, -D]);
  }
  for (const k of [-1, 1]) for (const j of [-1, 1]) p.box(trim, [k * (W - .06), base + s.h / 2, j * (D - .06)], [.2, s.h, .2]);

  // Roof: two fat slabs with bargeboards.
  const half = front ? W : D, run = half + .42, a = Math.atan2(s.rise, half), len = run / Math.cos(a) + .1;
  const mid = H + s.rise - run / 2 * Math.tan(a) + .1, long = (front ? s.d : s.w) + 1;
  for (const k of [-1, 1]) {
    if (front) {
      p.box(s.roof, [k * run / 2, mid, 0], [len, .26, long], [0, 0, -k * a]);
      p.box(trim, [k * run / 2, mid - .06, long / 2 + .02], [len, .3, .12], [0, 0, -k * a]);
      p.tri(s.paint, [-k * W, H, k * D], [k * W, H, k * D], [0, H + s.rise, k * D]);
    } else {
      p.box(s.roof, [0, mid, k * run / 2], [long, .26, len], [k * a, 0, 0]);
      for (const e of [-1, 1]) p.box(trim, [e * (long / 2 + .02), mid - .06, k * run / 2], [.12, .3, len], [k * a, 0, 0]);
      p.box(trim, [0, H + s.rise - run * Math.tan(a) + .02, k * (run + .02)], [long, .24, .12]);
      p.tri(s.paint, [k * W, H, k * D], [k * W, H, -k * D], [k * W, H + s.rise, 0]);
    }
  }

  const window = (x: number, y: number, w: number, h: number, z = D) => {
    p.box(trim, [x, y, z + .04], [w + .3, h + .3, .1]);
    p.box(trim, [x, y - h / 2 - .16, z + .1], [w + .42, .12, .24]);
    p.box(trim, [x, y, z + .155], [.07, h, .05]);
    p.box(trim, [x, y, z + .155], [w, .07, .05]);
    panes.push({ home, at: [x, y, z + .1], w, h, warm: warm() });
  };
  const door = (x: number, w = 1, h = 1.95) => {
    p.box(trim, [x, base + h / 2 + .04, D + .05], [w + .3, h + .24, .12]);
    p.box(s.door, [x, base + h / 2, D + .12], [w, h, .1]);
    p.box(darker(s.door, .78), [x, base + h * .3, D + .18], [w * .62, h * .3, .03]);
    p.rock(0xffe9a8, [x + w * .34, base + h * .48, D + .2], [.08, .08, .08], 0, true);
    p.box(stone, [x, .12, D + .5], [w + .5, .34, .9]);
  };
  const dormer = (x: number) => {
    const y = H + .22, z = D * .62;
    p.box(s.paint, [x, y + .4, z - .5], [1.22, 1.3, 1.5]);
    p.tri(s.paint, [x - .61, y + 1.05, z + .25], [x + .61, y + 1.05, z + .25], [x, y + 1.55, z + .25]);
    for (const k of [-1, 1]) p.box(s.roof, [x + k * .4, y + 1.36, z - .42], [1.06, .16, 1.75], [0, 0, -k * .68]);
    window(x, y + .5, .62, .74, z + .25);
  };

  const vent: XYZ = [0, 0, 0];
  switch (s.kind) {
    case 'gable':
      window(-1.12, base + 2.12, .92, 1.02); window(1.12, base + 2.12, .92, 1.02);
      door(0);
      p.tube(trim, [0, H + s.rise * .36, D], [0, H + s.rise * .36, D + .1], .42, .42, 14);
      p.tube(s.door, [0, H + s.rise * .36, D + .08], [0, H + s.rise * .36, D + .14], .29, .29, 14);
      break;
    case 'tall':
      window(-1.02, base + 3.5, .9, 1.12); window(1.02, base + 3.5, .9, 1.12);
      door(-.95); window(.95, base + 1.25, 1.2, 1.05);
      p.box(s.roof, [-.95, base + 2.36, D + .5], [1.7, .16, 1.15], [.24, 0, 0]);
      break;
    case 'side':
      dormer(-1.12); dormer(1.12);
      window(-1.38, base + 1.32, .86, .98); window(1.38, base + 1.32, .86, .98);
      door(0);
      break;
    case 'hall': {
      window(-1.72, base + 1.45, .82, 1.35); window(1.72, base + 1.45, .82, 1.35);
      door(0, 1.5, 2);
      // HALL, in blocks, on a board over the door.
      p.box(navy, [0, H + .32, D + .1], [2.7, .86, .12]);
      const bar = (x: number, y: number, w: number, h: number) => p.box(trim, [x, H + .32 + y, D + .19], [w, h, .06]);
      for (const x of [-.92, -.3]) { bar(x - .15, 0, .1, .54); bar(x + .15, 0, .1, .54); bar(x, 0, .3, .1); }
      bar(-.3, .22, .3, .1);
      for (const x of [.32, .92]) { bar(x - .15, 0, .1, .54); bar(x, -.22, .36, .1); }
      // A little belfry.
      const y = H + s.rise, z = D - 1.2;
      p.box(trim, [0, y + .1, z], [1.2, .8, 1.2]);
      for (const k of [-1, 1]) for (const j of [-1, 1]) p.box(trim, [k * .46, y + .95, z + j * .46], [.17, 1, .17]);
      p.tube(0xffc233, [0, y + .66, z], [0, y + 1.16, z], .33, .13, 10);
      p.shape(new T.ConeGeometry(1.02, .95, 4), s.roof, [0, y + 1.9, z], [1, 1, 1], [0, Math.PI / 4, 0]);
      break;
    }
  }

  // The vent stack that burps. It stands on the slope nearest the middle of the picture.
  const inward = s.x < 0 ? 1 : -1;
  const vx = front ? inward * W * .5 : inward * W * .06, vz = front ? .4 : D * .32;
  const foot = H + s.rise * (1 - (front ? .5 : .32));
  vent[0] = vx; vent[1] = foot + 1.3; vent[2] = vz;
  p.tube(0xdfe6e8, [vx, foot, vz], [vx, foot + 1.2, vz], .17, .17, 10);
  p.tube(steel, [vx, foot + 1.12, vz], [vx, foot + 1.3, vz], .25, .25, 10);
  const stack: XYZ = [-inward * W * .52, H + s.rise + .55, front ? -.5 : -.3];
  if (s.smoke) {
    p.box(0xb5654a, [stack[0], stack[1] - 1.1, stack[2]], [.72, 2.2, .72]);
    p.box(darker(0xb5654a, .75), [stack[0], stack[1], stack[2]], [.88, .2, .88]);
  }
  return { vent, stack };
}

// ---- Things in the yards ----------------------------------------------------------------------

const ball = new T.IcosahedronGeometry(1, 2), bead = new T.IcosahedronGeometry(1, 1);

function tree(p: Parts, x: number, z: number, size: number, turn: number, tone = 0, leaf: T.BufferGeometry = ball) {
  const y = land(x, z), g = [0x4aa04a, 0x57b04f, 0x3c8f52][tone % 3], top = [0x67bb55, 0x76c75c, 0x55a95c][tone % 3];
  const at = (a: number, r: number, h: number): XYZ => [x + Math.cos(turn + a) * r * size, y + h * size, z + Math.sin(turn + a) * r * size];
  p.tube(timber, [x, y - .3, z], [x, y + 1.7 * size, z], .19 * size, .13 * size, 7);
  p.shape(leaf, g, at(0, .1, 2.35), [1.3 * size, 1.15 * size, 1.25 * size]);
  p.shape(leaf, g, at(2.4, .75, 2.15), [.85 * size, .78 * size, .85 * size]);
  p.shape(leaf, top, at(5.1, .42, 3.1), [.92 * size, .85 * size, .9 * size]);
}

function fence(p: Parts, from: number, to: number, gates: number[]) {
  const z = -16.35, step = .44, open = (x: number) => gates.some(g => Math.abs(x - g) < .85);
  for (let x = from; x <= to; x += step) {
    if (open(x)) continue;
    const y = land(x, z);
    p.box(trim, [x, y + .36, z], [.2, .74, .07]);
    p.box(trim, [x, y + .73, z], [.142, .142, .068], [0, 0, Math.PI / 4]);
    if (!open(x + step) && x + step <= to) for (const h of [.2, .52]) p.box(0xe9e2d2, [x + step / 2, y + h, z - .06], [step + .02, .09, .05]);
  }
}

function mailbox(p: Parts, x: number, colour: number) {
  const z = -14.05, y = land(x, z);
  p.box(timber, [x, y + .5, z], [.13, 1.1, .13]);
  p.box(colour, [x, y + 1.13, z], [.62, .3, .36]);
  p.tube(colour, [x - .31, y + 1.28, z], [x + .31, y + 1.28, z], .18, .18, 10);
  p.box(0xff8a2b, [x + .2, y + 1.5, z + .2], [.05, .34, .04]); p.box(0xff8a2b, [x + .1, y + 1.6, z + .2], [.22, .14, .04]);
}

/** A round-topped wooden lobster trap. */
function trap(p: Parts, x: number, y: number, z: number, turn = 0, tone = 0) {
  const c = Math.cos(turn), n = Math.sin(turn);
  const at = (u: number, h: number, v: number): XYZ => [x + u * c + v * n, y + h, z - u * n + v * c];
  const wood = [0xc99a5b, 0xb58448, 0xd8ab6c][tone % 3];
  p.box(0x35564f, at(0, .3, 0), [1.12, .5, .6], [0, turn, 0]);
  p.box(wood, at(0, .05, 0), [1.3, .1, .78], [0, turn, 0]);
  for (const v of [-.37, .37]) for (const h of [.2, .38]) p.box(wood, at(0, h, v), [1.3, .08, .06], [0, turn, 0]);
  for (const [h, v] of [[.56, .29], [.67, .12], [.67, -.12], [.56, -.29]]) p.box(wood, at(0, h, v), [1.3, .07, .11], [0, turn, 0]);
  for (const u of [-.6, 0, .6]) {
    p.box(darker(wood, .82), at(u, .3, .4), [.1, .58, .05], [0, turn, 0]);
    p.box(darker(wood, .82), at(u, .3, -.4), [.1, .58, .05], [0, turn, 0]);
    p.box(darker(wood, .82), at(u, .7, 0), [.1, .06, .36], [0, turn, 0]);
  }
}

function buoy(p: Parts, x: number, y: number, z: number, colour: number, lean = 0) {
  const tip = (h: number): XYZ => [x + lean * h, y + h, z];
  p.tube(trim, tip(0), tip(.95), .045, .045, 6);
  p.tube(colour, tip(.12), tip(.42), .12, .2, 9);
  p.tube(trim, tip(.42), tip(.55), .2, .2, 9);
  p.tube(colour, tip(.55), tip(.75), .2, .09, 9);
}

function pickup(p: Parts, x: number, z: number) {
  const y = .02, paint = 0x4d9fe6, shade = darker(paint, .8);
  const b = (c: number, u: number, h: number, v: number, l: number, t: number, w: number) => p.box(c, [x + u, y + h, z + v], [l, t, w]);
  b(paint, -1.75, .86, 0, 1.35, .62, 1.75); b(paint, 0, .8, 0, 4.9, .5, 1.8); b(shade, 0, .5, 0, 4.7, .2, 1.7);
  b(paint, -.35, 1.4, 0, 1.55, .74, 1.62); b(trim, -.35, 1.84, 0, 1.66, .16, 1.68);
  b(glass, -.35, 1.42, 0, 1.2, .5, 1.68); b(glass, -.36, 1.42, 0, 1.62, .5, 1.36); b(paint, -.3, 1.4, 0, .1, .6, 1.7);
  for (const v of [-.84, .84]) b(paint, 1.5, 1.17, v, 1.95, .32, .13);
  b(paint, 2.43, 1.05, 0, .13, .55, 1.8);
  b(trim, -2.5, .6, 0, .16, .24, 1.86); b(trim, 2.52, .6, 0, .12, .2, 1.86); b(0xfff0b0, -2.44, .95, .62, .06, .24, .28);
  for (const u of [-1.55, 1.5]) for (const v of [-.8, .8]) {
    p.tube(0x23282a, [x + u, y + .42, z + v - .15], [x + u, y + .42, z + v + .15], .44, .44, 14);
    p.tube(trim, [x + u, y + .42, z + v + .13 * Math.sign(v)], [x + u, y + .42, z + v + .18 * Math.sign(v)], .2, .2, 10);
  }
  trap(p, x + 1.15, y + 1.02, z, .1, 0); trap(p, x + 1.72, y + 1.02, z - .1, 1.45, 1);
}

function linePosts(p: Parts, a: number, b: number, z: number) {
  const ya = land(a, z), yb = land(b, z);
  for (const [x, y] of [[a, ya], [b, yb]]) { p.box(timber, [x, y + 1.2, z], [.15, 2.6, .15]); p.box(timber, [x, y + 2.44, z], [.14, .13, .9]); }
  p.tube(0xf4efe2, [a, ya + 2.42, z], [b, yb + 2.42, z], .03, .03, 5);
}

// ---- The harbour --------------------------------------------------------------------------------

function wharf(p: Parts) {
  const deck = 1.05;
  p.box(plank, [11.3, deck, -31.6], [2.2, .22, 12]);
  p.box(plank, [11.6, deck, -38.4], [9, .22, 2.6]);
  p.box(darker(plank, .75), [11.6, deck - .2, -37.12], [9, .2, .12]);
  for (let x = 7.4; x <= 15.9; x += 1.4) p.box(darker(plank, .85), [x, deck + .115, -38.4], [.06, .02, 2.6]);
  const pile = (x: number, z: number, top: number) => {
    p.tube(0x7d6248, [x, -2, z], [x, top, z], .19, .17, 8);
    p.tube(trim, [x, top, z], [x, top + .1, z], .21, .21, 8);
  };
  for (const x of [7.3, 9.4, 13.8, 15.9]) for (const z of [-37.05, -39.75]) pile(x, z, deck + .65);
  for (const z of [-29, -32, -35]) for (const x of [10.15, 12.45]) pile(x, z, deck + .55);
  for (let i = 0; i < 2; i++) trap(p, 10 + i * 1.36, deck + .11, -38.1, 0, i);
  trap(p, 10.68, deck + .84, -38.1, 0, 2);
  // Bait shed.
  p.box(0xf3b63f, [14, deck + 1.1, -38.6], [2.5, 2, 1.9]);
  for (const k of [-1, 1]) p.box(slate, [14 + k * .72, deck + 2.5, -38.6], [1.75, .16, 2.3], [0, 0, -k * .58]);
  p.tri(0xf3b63f, [12.75, deck + 2.1, -37.65], [15.25, deck + 2.1, -37.65], [14, deck + 2.92, -37.65]);
  p.box(trim, [13.6, deck + .85, -37.62], [.85, 1.45, .08]); p.box(moss, [13.6, deck + .8, -37.58], [.65, 1.3, .08]);
}

function lighthouse(p: Parts, x: number, z: number) {
  const y = land(x, z) - .25, tall = 8.4, r = (t: number) => 1.55 - .6 * t, red = 0xe0483a;
  for (const [u, v, s] of [[-2, .9, 1], [-1.1, 1.8, .7], [1.6, 1.5, .85], [2.5, .6, .6]]) p.rock(0x9c9a95, [x + u, y + .1, z + v], [s * 1.3, s * .8, s], u);
  for (let i = 0; i < 5; i++) {
    const a = i / 5, b = (i + 1) / 5;
    p.tube(i % 2 ? red : trim, [x, y + tall * a, z], [x, y + tall * b, z], r(a), r(b), 16);
  }
  p.box(navy, [x, y + .85, z + 1.42], [.75, 1.5, .3]);
  for (const h of [3.5, 6.2]) p.box(glass, [x, y + h, z + r(h / tall)], [.42, .6, .12]);
  p.tube(black, [x, y + tall, z], [x, y + tall + .22, z], 1.45, 1.45, 16);
  p.ring(black, [x, y + tall + .8, z], 1.36, .05, [Math.PI / 2, 0, 0], 16);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU, u = x + Math.cos(a) * 1.36, v = z + Math.sin(a) * 1.36;
    p.tube(black, [u, y + tall + .2, v], [u, y + tall + .8, v], .04, .04, 5);
  }
  p.tube(red, [x, y + tall + 1.55, z], [x, y + tall + 2.3, z], 1.1, .12, 16);
  p.rock(red, [x, y + tall + 2.4, z], [.2, .2, .2], 0, true);
  return [x, y + tall + .88, z] as XYZ;
}

/** Side on, bow to +x. */
function boat(p: Parts, paint: number, cabin: number, load: boolean) {
  const ribs = [[-3.5, 1.2, .95, -.4], [-1, 1.4, .92, -.45], [1.4, 1.25, 1.12, -.4], [3, .66, 1.45, -.2], [4, .05, 1.8, .3]];
  for (const k of [-1, 1]) for (let i = 1; i < ribs.length; i++) {
    const [x0, b0, t0, u0] = ribs[i - 1], [x1, b1, t1, u1] = ribs[i];
    const band = (c: number, lo: number, hi: number) => {
      const at = (x: number, b: number, t: number, u: number, f: number): XYZ => [x, u + (t - u) * f, k * b * (.7 + .3 * f)];
      const q = [at(x0, b0, t0, u0, lo), at(x1, b1, t1, u1, lo), at(x1, b1, t1, u1, hi), at(x0, b0, t0, u0, hi)];
      if (k > 0) p.quad(c, q[0], q[1], q[2], q[3]); else p.quad(c, q[1], q[0], q[3], q[2]);
    };
    band(navy, 0, .42); band(paint, .42, .82); band(trim, .82, 1);
    p.tube(trim, [x0, t0, k * b0], [x1, t1, k * b1], .08, .08, 6);
    p.quad(plank, [x0, t0 - .2, k > 0 ? b0 : 0], [x1, t1 - .2, k > 0 ? b1 : 0], [x1, t1 - .2, k > 0 ? 0 : -b1], [x0, t0 - .2, k > 0 ? 0 : -b0]);
  }
  p.box(paint, [-3.5, .5, 0], [.1, .85, 2.2]);
  p.box(cabin, [.9, 1.65, 0], [2, 1.7, 1.7]);
  p.box(glass, [.95, 2, 0], [2.06, .62, 1.3]); p.box(glass, [.9, 2, 0], [1.5, .62, 1.76]); p.box(cabin, [.9, 2, 0], [.14, .7, 1.78]);
  p.box(paint, [.75, 2.6, 0], [2.7, .2, 2]);
  p.tube(steel, [.5, 2.6, 0], [.5, 4.2, 0], .05, .04, 6); p.box(paint, [.17, 3.95, 0], [.6, .38, .04]);
  if (load) { trap(p, -1.9, .8, 0, 0, 1); trap(p, -2, 1.52, 0, 0, 2); }
  for (const [x, c] of [[-2.7, 0xffc93c], [-1.4, 0xff9d47]] as const) p.rock(c, [x, .55, 1.42], [.22, .28, .16], 0, true);
}

function backdrop(p: Parts) {
  const dome = new T.SphereGeometry(1, 36, 9, 0, TAU, 0, Math.PI / 2);
  const hill = (c: number, x: number, z: number, w: number, h: number, d = 18) => p.shape(dome, c, [x, sea(z) - .6, z], [w, h, d]);
  // Far and hazy, then nearer and greener. Low and plain in the middle, behind the liner.
  hill(0xa9d8cf, -118, -160, 60, 25); hill(0xa9d8cf, -58, -165, 52, 18); hill(0xb2ddd6, 8, -170, 70, 12);
  hill(0xa9d8cf, 74, -165, 50, 19); hill(0xa9d8cf, 138, -160, 58, 27);
  hill(0x8ccb9c, -92, -132, 48, 15); hill(0x8ccb9c, -30, -138, 44, 8); hill(0x97d1a6, 22, -136, 38, 6.4);
  hill(0x8ccb9c, 62, -134, 36, 10.5); hill(0x8ccb9c, 112, -130, 46, 16);
  return dome;
}

function clouds(p: Parts) {
  const cloud = (x: number, y: number, z: number, s: number) => {
    for (const [u, v, r] of [[0, 0, 1], [-1.15, -.22, .74], [1.2, -.18, .8], [2.05, -.42, .5], [-1.95, -.44, .46], [.42, .42, .78]])
      p.shape(ball, 0xffffff, [x + u * s, y + v * s, z + u * .3], [r * s, r * s * .78, r * s * .7]);
  };
  cloud(-50, 24.5, -120, 5.2); cloud(-27, 33, -135, 3.4); cloud(35, 28.5, -125, 4.6); cloud(59, 20, -130, 3.6);
  cloud(-92, 31, -128, 6); cloud(96, 31, -128, 6.4); cloud(-135, 23, -125, 5); cloud(138, 24, -125, 5);
}

// ---- Small moving things ------------------------------------------------------------------------

/** One draw for many copies. Vertex colours are multiplied by each copy's own colour. */
function crowd(parent: T.Object3D, p: Parts, count: number, material: T.Material) {
  const made = p.make(parent, 'light', false);
  parent.remove(made);
  const m = new T.InstancedMesh(made.geometry, material, count);
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.frustumCulled = false;
  parent.add(m);
  return m;
}

// The jump, as height and stretch against seconds: crouch, spring, hang, splat, wobble, still.
const beat = [0, .17, .3, .46, .62, .74, .9, 1.04, 1.2];
const rise = [0, 0, .95, 1.9, 1.05, 0, .2, 0, 0];
const tall = [1, .66, 1.36, 1.06, 1.24, .64, 1.14, .95, 1];
const STILL = beat[beat.length - 1];
function key(values: number[], t: number) {
  if (t <= 0 || t >= STILL) return values[0];
  let i = 1;
  while (beat[i] < t) i++;
  return values[i - 1] + (values[i] - values[i - 1]) * ease(beat[i - 1], beat[i], t);
}
/** Everyone is calm again after this many seconds. */
const CALM = 6;

export function village(parent: T.Object3D): (time: number, s: VillageState) => void {
  const root = group(parent);
  root.name = 'Lower Puddle';
  const rnd = randomSequence(20816);
  const still = new Parts(), near = new Parts();

  terrain(root);
  roadway(still);
  backdrop(still);

  // Houses. Each is its own group, standing on its own drain.
  const panes: Pane[] = [];
  const built = homes.map((s, i) => {
    const y = land(s.x, s.z + s.d / 2), g = group(root, s.x, y, s.z), p = new Parts();
    g.rotation.y = s.turn;
    const { vent, stack } = house(p, s, i, panes, () => rnd() < .22);
    p.make(g, 'light', true);
    // Bare earth and a sewer pipe, seen only while the house is in the air.
    still.box(soil, [s.x, y - .04, s.z], [s.w * .94, .14, s.d * .94], [0, s.turn, 0]);
    still.tube(0x2f9e6e, [s.x, y - .2, s.z + s.d * .28], [s.x, y + 1.3, s.z + s.d * .28], .3, .3, 12);
    still.tube(0x2f9e6e, [s.x, y + 1.15, s.z + s.d * .28], [s.x, y + 1.45, s.z + s.d * .28], .42, .42, 12);
    return { g, y, s, vent, stack };
  });

  // Yards.
  const doors = homes.map(s => s.x + (s.kind === 'tall' ? -.95 : 0));
  homes.forEach((s, i) => track(still, 0xe2d2ab, [doors[i], -13.6], [doors[i], s.z + s.d / 2 + .3], 1.15));
  fence(near, -43, -10.4, doors); fence(near, 10.2, 36, doors);
  ([[-14.6, 0x35bdb6], [-23.4, 0xffc93c], [10.6, 0xffc93c], [21.2, 0xff9fbb], [28.2, 0x4d9fe6], [-30.4, 0xff9d47]] as const).forEach(([x, c]) => mailbox(still, x, c));
  pickup(near, 16.4, -12.35);
  linePosts(near, -17.35, -15.35, -18.8); linePosts(near, 21.95, 23.6, -18.8);
  ([[-16.6, -24.8, 1.25], [-23.4, -24.6, 1.4], [-30, -24.5, 1.2], [15.9, -25, 1.05], [22.7, -24.6, 1.3], [29.6, -23, 1.2]] as const)
    .forEach(([x, z, k], i) => tree(near, x, z, k, i * 1.9, i));
  for (let i = 0; i < 26; i++) {
    const left = i % 3 > 0;
    const x = left ? -26 - rnd() * 62 : 54 + rnd() * 48, z = left ? -36 - rnd() * 26 : -22 - rnd() * 30;
    if (land(x, z) > sea(z) + 1) tree(still, x, z, 1 + rnd() * .5, rnd() * TAU, i, bead);
  }
  for (let i = 0; i < 44; i++) {
    const s = homes[i % homes.length], k = i % 2 ? 1 : -1, x = s.x + k * (.95 + rnd() * .95), z = s.z + s.d / 2 + .3 + rnd() * .15;
    if (Math.abs(x - doors[i % homes.length]) < .75) continue;
    still.shape(bead, 0x4c9c4b, [x, land(x, z) + .16, z], [.3, .26, .24]);
    still.rock([0xff9fbb, 0xffd65a, 0xffffff, 0xb18be0][i % 4], [x, land(x, z) + .4, z + .1], [.12, .12, .12], i, true);
  }

  // Harbour.
  track(still, 0xe2d2ab, [7.3, -13.6], [7.5, -20.4], 1.9); track(still, 0xe2d2ab, [7.5, -20.2], [11.1, -26.4], 1.9);
  wharf(still);
  const lamp = lighthouse(still, 12, -62);
  for (const [x, turn, tone] of [[23, .1, 0], [24.35, -.06, 1]]) trap(near, x, .02, -14.1, turn, tone);
  trap(near, 23.65, .75, -14.1, .04, 2);
  buoy(near, 22, 0, -14, 0xffc93c, .16); buoy(near, 25.3, 0, -14, 0xff9d47, -.12);

  // The village sign, low enough to leave the houses clear.
  const signX = -18.6, signZ = -14.35, signY = 1.4;
  for (const k of [-1, 1]) near.box(timber, [signX + k * 2.9, 1.05, signZ - .12], [.24, 2.3, .24]);
  near.box(trim, [signX, signY, signZ], [6.5, 1.56, .14]);
  label(root, [signX, signY, signZ + .085], 6.3, 1.36, (c, w, h) => {
    c.fillStyle = '#17506b'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff7df'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = '900 74px "National Park", "Arial Black", Arial, sans-serif';
    c.fillText('LOWER PUDDLE', w / 2, h * .46, w * .93);
    c.strokeStyle = '#6fd3e0'; c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath();
    for (let x = w * .3; x <= w * .7; x += 4) { const y = h * .87 + Math.sin(x * .16) * 4; if (x === w * .3) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
  });

  still.make(root, 'light', false);
  near.make(root, 'light', true);

  const sky = group(root), puffy = new Parts();
  clouds(puffy);
  // A little light of their own, so clouds and steam stay white underneath.
  const fluff = () => new T.MeshLambertMaterial({ vertexColors: true, emissive: 0x9db0c0 });
  const drift = puffy.make(sky, 'light', false);
  drift.material = fluff(); drift.receiveShadow = false;

  // Pale streaks that slide on the water.
  const streaks = group(root), shine = new Parts();
  for (let i = 0; i < 90; i++) {
    const z = -30 - rnd() * 62, x = -46 + rnd() * 96, w = 1.2 + rnd() * 2.4;
    if (land(x, z) > sea(z) - 1.2 || land(x - 4, z) > sea(z) - 1.2 || land(x + 4, z) > sea(z) - 1.2) continue;
    const y = sea(z) + .05;
    shine.quad(z > -50 ? 0xb8ecee : 0x86cde3, [x - w, y, z], [x, y - .01, z + .5], [x + w, y, z], [x, y + .01, z - .5]);
  }
  shine.make(streaks, 'light', false);

  const fleet = ([[6.1, -33.2, .95, .06, 0xffc93c, trim, false], [3.2, -56, 1.05, Math.PI - .12, 0x35bdb6, trim, false],
    [-17, -49, 1.15, .1, 0xff9d47, trim, false], [22, -44, 1.1, Math.PI + .1, 0xffffff, 0x4d93e0, true]] as const)
    .map(([x, z, k, turn, paint, cabin, load], i) => {
      const g = group(root, x, sea(z), z), p = new Parts();
      g.rotation.set(0, turn, 0, 'YXZ'); g.scale.setScalar(k);
      boat(p, paint, cabin, load); p.make(g, 'light', false);
      return { g, y: sea(z), at: i * 1.7 };
    });

  // Copies: window panes (and the lighthouse lamp), puffs and smoke, washing, gulls, villagers.
  const matte = new T.MeshLambertMaterial({ vertexColors: true });
  const one = new Parts(), dot = new T.Matrix4(), turn = new T.Quaternion(), swing = new T.Euler();
  const place = new T.Vector3(), size = new T.Vector3(), ink = new T.Color(), gold = new T.Color(lit), dim = new T.Color(unlit), cosy = new T.Color(0xffd27a);
  const put = (m: T.InstancedMesh, i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) => {
    turn.setFromEuler(swing.set(rx, ry, rz, 'YXZ'));
    m.setMatrixAt(i, dot.compose(place.set(x, y, z), turn, size.set(sx, sy, sz)));
  };

  one.box(0xffffff, [0, 0, 0], [1, 1, 1]);
  const windows = crowd(root, one, panes.length + 1, new T.MeshBasicMaterial({ vertexColors: true }));
  put(windows, panes.length, lamp[0], lamp[1], lamp[2], 1.15, 1.35, 1.15, 0, Math.PI / 4);
  windows.setColorAt(panes.length, gold);
  const local = panes.map(q => new T.Vector3(...q.at));

  const BLOBS = 5, WISPS = 7, hearths = built.filter(b => b.s.smoke);
  one.shape(bead, 0xffffff, [0, 0, 0]);
  const steam = crowd(root, one, built.length * BLOBS + hearths.length * WISPS, fluff());
  for (let i = 0; i < steam.count; i++) steam.setColorAt(i, ink.setHex(i < built.length * BLOBS ? [0xffffff, 0xe3f6ff, 0xcdeefb][i % 3] : 0xf3f3f0));

  one.box(0xffffff, [0, -.46, 0], [.5, .8, .06]);
  for (const k of [-1, 1]) one.box(0xffffff, [k * .33, -.24, 0], [.34, .26, .06], [0, 0, k * -.45]);
  const shirts = crowd(root, one, 4, matte);
  for (const k of [-1, 1]) one.box(0xffffff, [k * .15, -.62, 0], [.23, 1, .06], [0, 0, k * .07]);
  one.box(0xffffff, [0, -.16, 0], [.54, .28, .07]);
  const trousers = crowd(root, one, 2, matte);
  const washing = ([[shirts, 0, -17, -18.8, 0xffffff], [trousers, 0, -16.35, -18.8, 0xffd65a], [shirts, 1, -15.72, -18.8, 0x5bb8f0],
    [shirts, 2, 22.28, -18.8, 0xff9fbb], [trousers, 1, 22.8, -18.8, 0xffffff], [shirts, 3, 23.3, -18.8, 0x74cfa0]] as const)
    .map(([m, i, x, z, c]) => { m.setColorAt(i, ink.setHex(c)); return { m, i, x, y: land(x, z) + 2.4, z }; });

  for (const k of [-1, 1]) {
    one.box(0xffffff, [k * .42, .13, 0], [.86, .07, .34], [0, 0, k * .32]);
    one.box(0x8f9ba3, [k * 1.02, .22, -.04], [.5, .06, .24], [0, 0, k * -.12]);
  }
  one.shape(ball, 0xffffff, [0, 0, .04], [.17, .15, .46]); one.box(0xffb21d, [0, -.02, .54], [.08, .08, .2]);
  const gulls = crowd(root, one, 6, matte);
  for (let i = 0; i < 6; i++) gulls.setColorAt(i, ink.setHex(0xffffff));

  // Villagers: [x, z, size, shirt, skin]. Small sizes are kids.
  const folk = ([[-22.9, -17, 1.05, 0xffc93c, 0xd9a07a], [-18.2, -17, .74, 0x35bdb6, 0x8c5a3c], [-14.6, -17.1, 1, 0xff8a5c, 0xf1c3a0], [-11.2, -17, .7, 0x4d93e0, 0xf1c3a0],
    [10.9, -17, .76, 0xffc93c, 0xa8714d], [14.5, -17, 1.05, 0xb18be0, 0xf1c3a0], [17.2, -17.2, 1, 0x57b04f, 0x6f4630], [21.3, -17, .72, 0xff8a5c, 0xd9a07a],
    [23.9, -17, 1.02, 0x4d93e0, 0xe5b48e], [-25.2, -17, .72, 0xff9fbb, 0xe5b48e]] as const)
    .map(([x, z, k, shirt, skin], i) => ({ x, y: land(x, z), z, k, shirt, skin, at: i * 2.39, pace: 6.4 + (i * 7 % 5) * .42, head: k < .9 ? 1.2 : 1 }));
  for (const k of [-1, 1]) one.box(0x5a5a66, [k * .15, .27, 0], [.21, .56, .24]);
  one.tube(0xffffff, [0, .48, 0], [0, 1.34, 0], .38, .24, 10);
  const bodies = crowd(root, one, folk.length, matte);
  one.shape(ball, 0xffffff, [0, 0, 0], [.33, .34, .32]);
  one.shape(ball, 0x4a3a34, [0, .1, -.07], [.36, .33, .33]);
  for (const k of [-1, 1]) one.rock(0x1a1512, [k * .13, .0, .3], [.045, .06, .04], 0, true);
  const heads = crowd(root, one, folk.length, matte);
  one.tube(0xffffff, [0, .05, 0], [0, -.55, 0], .11, .095, 7);
  one.rock(0xfff0dd, [0, -.62, 0], [.13, .13, .13], 0, true);
  const arms = crowd(root, one, folk.length * 2, matte);
  folk.forEach((f, i) => {
    bodies.setColorAt(i, ink.setHex(f.shirt)); arms.setColorAt(i * 2, ink); arms.setColorAt(i * 2 + 1, ink);
    heads.setColorAt(i, ink.setHex(f.skin));
  });

  return (time, s) => {
    const flushing = s.flush >= 0 && s.flush < CALM, t = flushing ? s.flush : -1, cheer = clamp(s.cheer);

    // The gag: each house crouches, springs off its drain, splats and wobbles, from the outside in.
    for (let i = 0; i < built.length; i++) {
      const b = built[i], own = t - b.s.at;
      const up = key(rise, own), tallness = key(tall, own), wide = 1 + (1 / Math.sqrt(tallness) - 1) * 1.15;
      b.g.position.y = b.y + up;
      b.g.scale.set(wide, tallness, wide);
      b.g.rotation.z = up * (i % 2 ? .055 : -.055);
      b.g.updateMatrix();
      const cx = b.g.position.x, cy = b.g.position.y, cz = b.g.position.z;
      for (let k = 0; k < BLOBS; k++) {
        const age = own - .3 - k * .06, life = 1.7 - k * .08;
        if (!flushing || age <= 0 || age >= life) { put(steam, i * BLOBS + k, cx, -50, cz, 0, 0, 0); continue; }
        const r = (1.02 - k * .1) * Math.min(1, age * 7) * (1 - ease(life * .5, life, age)), a = k * 2.4 + i;
        const climb = 3.1 * (1 - Math.exp(-3 * age)) * (1 - k * .13), spread = .8 * (1 - Math.exp(-4 * age)) * (k ? 1 : 0);
        put(steam, i * BLOBS + k, cx + b.vent[0] + Math.cos(a) * spread, cy + b.vent[1] * tallness + climb, cz + b.vent[2] + Math.sin(a) * spread, r, r * .92, r);
      }
    }

    // Windows ride on their house. They pop wide open as it jumps and go out one by one.
    for (let i = 0; i < panes.length; i++) {
      const q = panes[i], b = built[q.home], own = t - b.s.at;
      const on = flushing ? ease(.02, .16, own) * (1 - ease(4.9 + b.s.at * .35, 5.15 + b.s.at * .35, t)) : 0;
      const wide = 1 + on * (.2 + .22 * Math.exp(-3 * Math.max(0, own - .16)));
      place.copy(local[i]).applyMatrix4(b.g.matrix);
      turn.copy(b.g.quaternion);
      windows.setMatrixAt(i, dot.compose(place, turn, size.set(q.w * wide * b.g.scale.x, q.h * wide * b.g.scale.y, .06 + on * .2)));
      windows.setColorAt(i, ink.copy(q.warm ? cosy : dim).lerp(gold, on));
    }
    windows.setColorAt(panes.length, ink.copy(cosy).lerp(gold, .5 + .5 * Math.sin(time * 1.6)));
    windows.instanceMatrix.needsUpdate = true; windows.instanceColor!.needsUpdate = true;

    for (let i = 0; i < hearths.length; i++) for (let k = 0; k < WISPS; k++) {
      const b = hearths[i], u = (time * .13 + k / WISPS + i * .37) % 1, r = (.24 + .5 * u) * Math.min(1, u * 8) * (1 - ease(.55, 1, u));
      put(steam, built.length * BLOBS + i * WISPS + k, b.g.position.x + b.stack[0] + u * u * 1.7 + Math.sin(u * 7 + k) * .12,
        b.g.position.y + b.stack[1] + .2 + u * 2.6, b.g.position.z + b.stack[2], r, r, r);
    }
    steam.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < washing.length; i++) {
      const w = washing[i];
      put(w.m, w.i, w.x, w.y, w.z, 1, 1, 1, -.12 - .26 * Math.sin(time * 1.9 + w.x * 1.3), 0, .05 * Math.sin(time * 2.7 + w.x));
    }
    shirts.instanceMatrix.needsUpdate = true; trousers.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < fleet.length; i++) {
      const b = fleet[i];
      b.g.position.y = b.y + .13 * Math.sin(time * 1.25 + b.at);
      b.g.rotation.z = .035 * Math.sin(time * 1.02 + b.at * 2); b.g.rotation.x = .045 * Math.sin(time * 1.4 + b.at);
    }

    for (let i = 0; i < 6; i++) {
      const left = i > 3, a = time * (.24 + i * .013) * (i % 2 ? 1 : -1) + i * 1.9, r = 5 + (i % 3) * 2.2, way = i % 2 ? 1 : -1;
      put(gulls, i, (left ? -31 : 19) + Math.cos(a) * r * 1.5, 13.6 + (i % 4) * 1.25 + .5 * Math.sin(time * .7 + i), -52 + Math.sin(a) * r,
        1.15, 1.15 * (.55 + .75 * Math.sin(time * (5.2 + i * .3) + i * 2)), 1.15, 0, way > 0 ? -a + Math.PI : -a, way * .5);
    }
    gulls.instanceMatrix.needsUpdate = true;

    // Villagers shift about when it is quiet, and bounce with their arms up when it is not.
    for (let i = 0; i < folk.length; i++) {
      const f = folk[i], w = Math.abs(Math.sin(time * f.pace * .5 + f.at)), hop = cheer * .62 * w;
      const squat = 1 - cheer * .16 * (1 - w) ** 3, lean = (.03 + .07 * cheer) * Math.sin(time * (1.1 + cheer * 2) + f.at), y = f.y + hop;
      put(bodies, i, f.x, y, f.z, f.k, f.k * squat, f.k, 0, 0, lean);
      const neck = 1.6 * f.k * squat;
      put(heads, i, f.x - lean * neck, y + neck, f.z, f.k * f.head, f.k * f.head, f.k * f.head, -.12 * cheer, .3 * Math.sin(time * .6 + f.at) * (1 - cheer), lean);
      const lift = .22 + 2.5 * ease(.08, .6, cheer), wave = .34 * cheer * Math.sin(time * f.pace * 1.5 + f.at), shoulder = 1.24 * f.k * squat;
      for (let k = -1; k <= 1; k += 2)
        put(arms, i * 2 + (k > 0 ? 1 : 0), f.x - lean * shoulder + k * .27 * f.k, y + shoulder, f.z + .02, f.k, f.k, f.k, 0, 0, k * lift + wave);
    }
    bodies.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true; arms.instanceMatrix.needsUpdate = true;

    sky.position.x = 5 * Math.sin(time * .02);
    streaks.position.x = 1.6 * Math.sin(time * .35);
  };
}
