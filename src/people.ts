// The crew and the gull.
//
// The signaller's arms follow the standard mobile-crane chart: OSHA 29 CFR 1926 Subpart CC
// Appendix A, checked against IHSA Ontario's photographs. The figure faces the player, who is
// the crane operator, so its own right arm is at -x. A swing signal always uses the arm on the
// side it points to, and never crosses the body.
import * as THREE from 'three';
import { black, green, group, Parts, red, steel, white, yellow, type XYZ } from './art.ts';
import type { Signal } from './types.ts';

export type Role = 'signaller' | 'pipelayer' | 'electrician' | 'helper';
export interface Person { group: THREE.Group; pose(time: number, signal: Signal, mood: number): void }
export interface GullState {
  /** 0 to 1. Jumps to 1 on a bump and fades. */
  startled: number;
  /** 0 to 1. Wings going. */
  flap: number;
  /** Seconds since the hat blew off, or -1. */
  hat: number;
  /** -1 to 1. Where it looks: -1 is towards -x when the gull faces the player. */
  look: number;
}
export interface Gull { group: THREE.Group; hat: THREE.Object3D; pose(time: number, g: GullState): void }

const lime = 0xc9e83a, silver = 0xf1f3ea, ink = 0x1c1a1e, mouthRed = 0x8a1a26, tongue = 0xe8706a;

// Shapes used many times. Small ones have few sides: nothing here is ever more than a hand wide.
const ball = new THREE.IcosahedronGeometry(1, 1);
const smooth = new THREE.IcosahedronGeometry(1, 2);
const bead = new THREE.SphereGeometry(1, 7, 5);
const dome = new THREE.SphereGeometry(1, 14, 5, 0, 2 * Math.PI, 0, Math.PI / 2);
const ridge = new THREE.SphereGeometry(1, 8, 4, 0, 2 * Math.PI, 0, Math.PI / 2);
const drums = new Map<number, THREE.CylinderGeometry>();
/** An upright drum that is wider than it is deep. */
function drum(p: Parts, colour: number, y0: number, y1: number, r0: number, r1: number, depth: number) {
  const ratio = r1 / r0;
  let geo = drums.get(ratio);
  if (!geo) drums.set(ratio, geo = new THREE.CylinderGeometry(ratio, 1, 1, 14));
  p.shape(geo, colour, [0, (y0 + y1) / 2, 0], [r0, y1 - y0, r0 * depth]);
}

// One copy of each part on the graphics card, however many people use it. Every part that casts a
// shadow is drawn twice, so only legs, trunks, heads and the gull's body do.
const stock = new Map<string, THREE.Mesh>();
function part(parent: THREE.Object3D, key: string, build: (p: Parts) => void, cast = true) {
  const kept = stock.get(key);
  if (!kept) {
    const p = new Parts();
    build(p);
    const first = p.make(parent, 'light', cast);
    stock.set(key, first);
    return first;
  }
  const mesh = new THREE.Mesh(kept.geometry, kept.material);
  mesh.castShadow = cast; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const clamp = (v: number, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const ease = (v: number) => { const u = clamp(v); return u * u * (3 - 2 * u); };
/** A quick move that goes a touch too far and settles: toys, not robots. */
const snap = (v: number) => { const u = clamp(v) - 1; return 1 + 2.1 * u * u * u + 1.1 * u * u; };
/** A smooth bump from 0 to 1 and back, `long` seconds in every `every`. */
const beat = (time: number, every: number, at: number, long: number) => {
  const u = (((time - at) % every) + every) % every / long;
  return u < 1 ? Math.sin(Math.PI * u) ** 2 : 0;
};

// ---------------------------------------------------------------- people

interface Look {
  /** Whole-figure scale, and how wide and deep the trunk is. */
  tall: number; wide: number; deep: number;
  skin: number; hair: number; hat: number; vest: number; trim: number;
  sleeve: number; trousers: number; boot: number; sole: number; glove: number; cuff: number;
}
const LOOKS: Record<Role, Look> = {
  signaller: {
    tall: 1.03, wide: 1, deep: .8, skin: 0xa4683f, hair: 0x241a1c, hat: white, vest: lime, trim: 0x6d9a1f,
    sleeve: 0x24405f, trousers: 0x3b5878, boot: 0x9a6538, sole: ink, glove: 0xff6a12, cuff: 0xd94c06,
  },
  pipelayer: {
    tall: 1, wide: 1.2, deep: .95, skin: 0xf2b58e, hair: 0xb4532a, hat: yellow, vest: 0xff6420, trim: lime,
    sleeve: 0x3f74a6, trousers: 0x3a4d63, boot: 0x3f7a4a, sole: 0xf0d9a0, glove: 0x3d4a52, cuff: 0x2b363d,
  },
  electrician: {
    tall: 1.09, wide: .9, deep: .78, skin: 0xe0a873, hair: 0x1d1a20, hat: 0x2277d4, vest: lime, trim: 0x22324b,
    sleeve: 0x2a3550, trousers: 0x2a3550, boot: 0x23282a, sole: 0x11161a, glove: 0xd9281f, cuff: 0xf4c542,
  },
  helper: {
    tall: .96, wide: 1.02, deep: .84, skin: 0x74452c, hair: 0x1b1416, hat: green, vest: 0xff6420, trim: lime,
    sleeve: 0x99a4a8, trousers: 0x7d5e40, boot: 0x4a3526, sole: ink, glove: 0x4b5b63, cuff: 0x35424a,
  },
};

const HIP = .62;             // the trunk turns about here
const UPPER = .25, FORE = .23; // shoulder to elbow, elbow to wrist
const SHOULDER = .455;       // above the hip
const HEAD = .735;           // above the hip

function legs(p: Parts, k: Look, tallBoots: boolean) {
  for (const s of [-1, 1]) {
    const x = s * .118 * k.wide, top = tallBoots ? .4 : .25;
    p.tube(k.trousers, [x, top - .03, -.003], [s * .098 * k.wide, .66, 0], .09, .118 * k.wide, 9);
    if (!tallBoots) p.tube(silver, [s * .115 * k.wide, .36, 0], [s * .111 * k.wide, .41, 0], .108 * k.wide, .11 * k.wide, 9, true);
    p.tube(k.boot, [x, .05, -.01], [x, top, -.004], .104, tallBoots ? .12 : .112, 9);
    if (tallBoots) p.tube(k.sole, [x, top - .035, -.004], [x, top + .004, -.004], .126, .126, 9);
    p.shape(ball, k.boot, [x + s * .016, .092, .08], [.108, .092, .172], [0, s * .16, 0]);
    p.box(k.sole, [x + s * .014, .02, .062], [.208, .042, .352], [0, s * .16, 0]);
  }
}

function trunk(p: Parts, role: Role, k: Look) {
  const w = k.wide, d = k.deep;
  drum(p, k.trousers, -.09, .06, .15 * w, .21 * w, d);
  drum(p, k.vest, .035, .29, .222 * w, .238 * w, d);
  drum(p, k.vest, .29, .47, .238 * w, .2 * w, d);
  p.shape(ball, k.vest, [0, .462, 0], [.222 * w, .085, .19 * d]);
  if (role === 'pipelayer') p.shape(ball, k.vest, [0, .15, .03], [.255, .19, .255]);
  const belly = role === 'pipelayer' ? .028 : 0;
  drum(p, k.trim, .118, .236, .243 * w + belly, .246 * w + belly, d);
  drum(p, silver, .146, .208, .249 * w + belly, .25 * w + belly, d);
  drum(p, black, .012, .066, .224 * w + belly * .6, .226 * w + belly * .6, d);
  p.box(steel, [0, .04, (.226 * w + belly * .6) * d + .004], [.075, .05, .022]);
  for (const s of [-1, 1]) for (const face of [1, -1]) {
    const x = s * .122 * w, z = face * (.19 * w * d + .012);
    p.box(k.trim, [x, .345, z], [.074, .25, .03], [face * -.2, s * face * .42, 0]);
    p.box(silver, [x, .345, z + face * .008], [.034, .25, .03], [face * -.2, s * face * .42, 0]);
  }
  // The shirt in the neck of the vest, and the zip.
  const out = w * d / .8;
  p.quad(k.sleeve, [-.055, .465, .186 * out], [0, .365, .212 * out], [.055, .465, .186 * out], [0, .47, .19 * out]);
  p.quad(k.sleeve, [-.085, .54, .122 * out], [-.055, .465, .186 * out], [.055, .465, .186 * out], [.085, .54, .122 * out]);
  p.box(k.trim, [0, .3, .238 * w * d + .002], [.014, .13, .012]);
  p.tube(k.skin, [0, .47, 0], [0, .64, 0], .082, .082, 9, true);

  if (role === 'signaller') {
    // The braid comes forward over the shoulder, where the player can see it.
    p.shape(bead, k.hair, [.13, .58, .03], [.06, .06, .06]);
    p.shape(bead, k.hair, [.152, .505, .125], [.054, .054, .05]);
    p.shape(bead, k.hair, [.156, .425, .175], [.05, .052, .045]);
    p.shape(bead, k.hair, [.15, .348, .2], [.045, .05, .04]);
    p.tube(red, [.147, .315, .208], [.146, .292, .21], .034, .034, 7);
    p.shape(bead, k.hair, [.143, .262, .213], [.036, .044, .03]);
    // A radio on the belt.
    p.box(ink, [-.13, .06, .19], [.075, .13, .05]);
    p.tube(ink, [-.152, .12, .19], [-.152, .22, .19], .009, .009, 5);
  } else if (role === 'pipelayer') {
    // A big red pipe wrench stuck through the belt.
    p.tube(red, [.215, -.225, .275], [.135, .055, .3], .026, .03, 7);
    p.box(red, [.126, .09, .303], [.075, .1, .045], [0, 0, .28]);
    p.box(steel, [.108, .152, .304], [.085, .035, .05], [0, 0, .28]);
    p.box(steel, [.062, .2, .306], [.13, .04, .05], [0, 0, .28]);
    p.box(steel, [.133, .175, .306], [.032, .1, .04], [0, 0, .28]);
  } else if (role === 'electrician') {
    // Tool pouch with a few handles showing.
    p.box(0xa86a35, [.155, -.055, .165], [.145, .17, .085], [0, .5, 0]);
    p.box(0x7c4a22, [.163, .0, .178], [.152, .05, .09], [0, .5, 0]);
    p.tube(yellow, [.112, .02, .185], [.105, .115, .19], .019, .016, 6);
    p.tube(red, [.155, .02, .165], [.158, .105, .168], .019, .016, 6);
    p.tube(0x2277d4, [.197, .02, .142], [.21, .095, .142], .017, .015, 6);
  } else {
    // The tag line, coiled at the belt.
    p.ring(0xf6d33c, [-.17, -.055, .185], .1, .021, [0, -.55, 0], 12);
    p.ring(0xdf9f1e, [-.165, -.075, .206], .1, .02, [0, -.5, .5], 12);
    p.box(0x2277d4, [-.155, .04, .216], [.05, .075, .055], [0, -.5, 0]);
    p.tube(0xf6d33c, [-.23, -.11, .17], [-.255, -.27, .16], .018, .015, 6);
  }
}

function skull(p: Parts, role: Role, k: Look) {
  p.shape(smooth, k.skin, [0, 0, 0], [.2, .205, .19]);
  for (const s of [-1, 1]) p.shape(bead, k.skin, [s * .197, -.015, 0], [.034, .05, .04]);
  p.shape(bead, k.skin, [0, -.035, .195], [.034, .031, .034]);
  // Hair shows below the hat, round the back and in front of the ears.
  p.shape(ball, k.hair, [0, .025, -.028], [.207, .19, .185]);
  if (role === 'pipelayer') {
    p.shape(smooth, k.hair, [0, -.122, .03], [.186, .122, .15]);
    p.shape(bead, k.hair, [0, -.2, .05], [.125, .095, .115]);
    for (const s of [-1, 1]) {
      p.shape(bead, k.hair, [s * .158, -.07, .06], [.05, .09, .07]);
      p.shape(bead, k.hair, [s * .046, -.064, .19], [.056, .02, .026], [0, 0, s * -.22]);
    }
  }
  if (role === 'electrician' || role === 'helper') {
    // Clear safety glasses: a pale lens right across, in a dark frame.
    for (const s of [-1, 1]) {
      p.box(0x23364a, [s * .084, .0, .168], [.142, .098, .03], [0, s * .42, 0]);
      p.box(0xd4f2f7, [s * .084, .0, .177], [.12, .074, .03], [0, s * .42, 0]);
      p.box(0x23364a, [s * .184, .012, .075], [.018, .026, .15], [0, s * -.1, 0]);
    }
  }
  // The hard hat sits back a little, so the peak never hides the eyes from a camera above.
  const tip = -.12, y = .092;
  p.shape(dome, k.hat, [0, y, -.012], [.236, .232, .25], [tip, 0, 0]);
  p.shape(ridge, k.hat, [0, y, -.012], [.04, .25, .262], [tip, 0, 0]);
  for (const s of [-1, 1]) p.shape(ridge, k.hat, [s * .088, y, -.012], [.026, .234, .238], [tip, 0, 0]);
  p.tube(k.hat, [0, y - .014, -.01], [0, y + .018, -.013], .264, .254, 16);
  p.shape(ball, k.hat, [0, y + .016, .175], [.175, .022, .135], [tip - .05, 0, 0]);
}

type Mood = 'calm' | 'blink' | 'alarm' | 'grin';
const MOODS: Mood[] = ['calm', 'blink', 'alarm', 'grin'];
const faceZ = (x: number, y: number) => .19 * Math.sqrt(Math.max(0, 1 - (x / .2) ** 2 - (y / .205) ** 2));
function features(p: Parts, mood: Mood) {
  const brow = 0x2a1a17;
  for (const s of [-1, 1]) {
    const x = s * .076, z = faceZ(x, 0);
    if (mood === 'alarm') {
      p.shape(bead, 0xffffff, [x, .0, z - .002], [.05, .058, .022], [0, s * .35, 0]);
      p.shape(bead, ink, [x, .0, z + .018], [.02, .023, .012]);
      p.box(brow, [x * 1.05, .073, z + .012], [.075, .02, .022], [0, s * .35, s * -.32]);
    } else if (mood === 'blink') {
      p.box(ink, [x, -.006, z + .006], [.064, .014, .016], [0, s * .35, 0]);
      p.box(brow, [x, .055, z + .004], [.07, .017, .02], [0, s * .35, s * -.06]);
    } else {
      p.shape(bead, ink, [x, .0, z + .003], [.029, .036, .017]);
      p.shape(bead, 0xffffff, [x + .01, .013, z + .018], [.009, .01, .006]);
      const lift = mood === 'grin' ? .01 : 0;
      p.box(brow, [x, .056 + lift, z + .004], [.07, .017, .02], [0, s * .35, s * (mood === 'grin' ? -.22 : -.06)]);
    }
  }
  const at = (x: number, y: number, out: number): XYZ => [x, y, faceZ(x, y) + out];
  if (mood === 'calm' || mood === 'blink') {
    p.path(ink, [at(-.054, -.088, .01), at(-.02, -.103, .01), at(.02, -.103, .01), at(.054, -.088, .01)], .0095, 5);
  } else if (mood === 'alarm') {
    p.shape(bead, mouthRed, [0, -.112, faceZ(0, -.112) + .004], [.06, .066, .024], [.35, 0, 0]);
    p.box(0xffffff, [0, -.073, faceZ(0, -.073) + .02], [.07, .02, .014], [.3, 0, 0]);
    p.shape(bead, tongue, [0, -.143, faceZ(0, -.143) + .018], [.038, .022, .014], [.35, 0, 0]);
  } else {
    // A big half-moon: teeth above, tongue below.
    const steps = 8;
    for (let i = 0; i < steps; i++) {
      const a = Math.PI * i / steps, b = Math.PI * (i + 1) / steps;
      p.tri(mouthRed, at(0, -.075, .02), at(-.09 * Math.cos(a), -.075 - .083 * Math.sin(a), .016), at(-.09 * Math.cos(b), -.075 - .083 * Math.sin(b), .016));
    }
    for (const s of [-1, 1]) p.box(0xffffff, [s * .035, -.086, faceZ(.035, -.086) + .018], [.072, .024, .012], [.2, s * .2, 0]);
    p.shape(bead, tongue, [0, -.138, faceZ(0, -.138) + .012], [.035, .016, .014], [.4, 0, 0]);
  }
}

/** Hands hang along -y with the palm towards +z. `s` is the side: -1 is the figure's own right. */
type Hand = 'rest' | 'point' | 'dip' | 'flat' | 'thumb';
function forearm(p: Parts, k: Look, hand: Hand, s: number, long: boolean) {
  p.shape(bead, k.sleeve, [0, 0, 0], [.079, .079, .079]);
  p.tube(k.sleeve, [0, -FORE, 0], [0, 0, 0], .07, .079, 8, true);
  p.tube(k.cuff, [0, -FORE - .015, 0], [0, -FORE + (long ? .1 : .045), 0], .074, .093, 8);
  const y = -FORE - .085, g = k.glove;
  if (hand === 'flat') {
    p.shape(ball, g, [0, y + .01, 0], [.086, .085, .048]);
    for (let i = 0; i < 4; i++) {
      const x = -s * (i - 1.5) * .043, end = y - [.15, .178, .172, .135][i];
      p.tube(g, [x, y, 0], [x * 1.12, end, 0], .026, .025, 6);
      p.shape(bead, g, [x * 1.12, end, 0], [.025, .025, .025]);
    }
    p.tube(g, [s * .06, y + .03, .005], [s * .135, y - .05, .012], .028, .025, 6);
    p.shape(bead, g, [s * .135, y - .05, .012], [.027, .027, .027]);
    return;
  }
  // A mitt of a fist, with the knuckles just showing.
  p.shape(ball, g, [0, y, 0], [.088, .1, .08]);
  const curled = hand === 'point' ? 3 : 4;
  for (let i = 0; i < curled; i++) p.shape(bead, g, [-s * (i - (hand === 'point' ? .75 : 1.5)) * .043, y - .062, .03], [.028, .043, .05]);
  if (hand === 'thumb') {
    // Short and fat. A long one would read as the finger pointing up, which is the HOIST signal.
    p.tube(g, [s * .04, y - .01, .0], [s * .142, y - .036, .0], .05, .046, 7);
    p.shape(bead, g, [s * .15, y - .038, 0], [.054, .05, .05]);
    return;
  }
  p.shape(bead, g, [s * .075, y - .015, .04], [.036, .06, .036], [0, 0, s * .3]);
  if (hand === 'point') {
    p.tube(g, [s * .042, y - .03, 0], [s * .03, y - .255, 0], .043, .038, 7);
    p.shape(bead, g, [s * .03, y - .255, 0], [.039, .042, .039]);
  } else if (hand === 'dip') {
    p.tube(g, [0, y - .03, .03], [0, y - .045, .265], .043, .038, 7);
    p.shape(bead, g, [0, y - .045, .265], [.039, .039, .042]);
  }
}

interface Arm {
  s: number;
  shoulder: THREE.Vector3;
  upper: THREE.Object3D; fore: THREE.Object3D;
  hands: Partial<Record<Hand, THREE.Mesh>>;
  want: Hand;
  /** Where the wrist should be, which way the elbow sticks out, and where the palm faces. */
  wrist: THREE.Vector3; pole: THREE.Vector3; palm: THREE.Vector3;
  upperFrom: THREE.Quaternion; foreFrom: THREE.Quaternion;
}

// Working space for the arms, so that posing never allocates.
const down = new THREE.Vector3(0, -1, 0);
const reach = new THREE.Vector3(), side = new THREE.Vector3(), elbow = new THREE.Vector3();
const ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3();
const basis = new THREE.Matrix4(), upperTo = new THREE.Quaternion(), foreTo = new THREE.Quaternion();

/** Two-bone reach from the shoulder to arm.wrist, blended from where the arm was. */
function bend(arm: Arm, blend: number) {
  reach.subVectors(arm.wrist, arm.shoulder);
  const far = clamp(reach.length(), .08, (UPPER + FORE) * .998);
  reach.normalize();
  const cos = clamp((UPPER * UPPER + far * far - FORE * FORE) / (2 * UPPER * far), -1, 1);
  side.copy(arm.pole).addScaledVector(reach, -arm.pole.dot(reach)).normalize();
  elbow.copy(reach).multiplyScalar(cos).addScaledVector(side, Math.sqrt(1 - cos * cos));
  upperTo.setFromUnitVectors(down, elbow);
  // From the elbow to the wrist, with the palm turned the way it was asked.
  ay.copy(elbow).multiplyScalar(UPPER).addScaledVector(reach, -far).normalize();
  az.copy(arm.palm).addScaledVector(ay, -arm.palm.dot(ay)).normalize();
  ax.crossVectors(ay, az);
  foreTo.setFromRotationMatrix(basis.makeBasis(ax, ay, az));
  arm.upper.quaternion.slerpQuaternions(arm.upperFrom, upperTo, blend);
  arm.fore.quaternion.slerpQuaternions(arm.foreFrom, foreTo, blend);
  arm.fore.position.copy(down).multiplyScalar(UPPER).applyQuaternion(arm.upper.quaternion).add(arm.shoulder);
}

/** Aim an arm. The wrist is given from the shoulder, and x is outwards on either side. */
function aim(arm: Arm, hand: Hand, x: number, y: number, z: number, px: number, py: number, pz: number, nx: number, ny: number, nz: number) {
  arm.want = hand;
  arm.wrist.set(arm.shoulder.x + arm.s * x, arm.shoulder.y + y, arm.shoulder.z + z);
  arm.pole.set(arm.s * px, py, pz);
  arm.palm.set(arm.s * nx, ny, nz);
}

// The body's own moves, blended as plain numbers.
const LEAN = 0, SWAY = 1, SINK = 2, NOD = 3, TURN = 4, TILT = 5, MOVES = 6;

export function person(parent: THREE.Object3D, role: Role): Person {
  const k = LOOKS[role];
  const root = group(parent), rig = group(root);
  rig.scale.setScalar(k.tall);
  part(rig, role + '/legs', p => legs(p, k, role === 'pipelayer'));
  const body = group(rig, 0, HIP, 0);
  part(body, role + '/trunk', p => trunk(p, role, k));
  const head = group(body, 0, HEAD, 0);
  part(head, role + '/head', p => skull(p, role, k));
  const faces = {} as Record<Mood, THREE.Mesh>;
  for (const mood of MOODS) {
    const mesh = faces[mood] = part(head, 'face/' + mood, p => features(p, mood), false);
    mesh.position.z = role === 'electrician' || role === 'helper' ? .02 : role === 'pipelayer' ? .026 : 0;
    mesh.visible = mood === 'calm';
  }

  const signals = role === 'signaller';
  const make = (s: number): Arm => {
    const shoulder = new THREE.Vector3(s * (.2 * k.wide + .045), SHOULDER, 0);
    const upper = group(body, shoulder.x, shoulder.y, shoulder.z), fore = group(body);
    part(upper, role + '/upper', p => {
      p.shape(ball, k.sleeve, [0, 0, 0], [.096, .096, .096]);
      p.tube(k.sleeve, [0, -UPPER, 0], [0, 0, 0], .079, .092, 8, true);
      p.tube(silver, [0, -.17, 0], [0, -.125, 0], .089, .092, 8, true);
    }, false);
    const hands: Arm['hands'] = {};
    const kinds: Hand[] = !signals ? (role === 'pipelayer' ? ['rest', 'flat', 'thumb'] : ['rest', 'thumb'])
      : s < 0 ? ['rest', 'point', 'dip', 'flat', 'thumb'] : ['rest', 'point', 'flat', 'thumb'];
    for (const kind of kinds) {
      const mesh = hands[kind] = part(fore, `${role}/${kind}${s}`, p => forearm(p, k, kind, s, role === 'electrician'), false);
      mesh.visible = kind === 'rest';
    }
    return {
      s, shoulder, upper, fore, hands, want: 'rest',
      wrist: new THREE.Vector3(), pole: new THREE.Vector3(), palm: new THREE.Vector3(),
      upperFrom: new THREE.Quaternion(), foreFrom: new THREE.Quaternion(),
    };
  };
  const right = make(-1), left = make(1); // the figure's own right and left
  const from = new Float64Array(MOVES), to = new Float64Array(MOVES), now = new Float64Array(MOVES);
  let doing: Signal = 'none', since = -1e9, last = 1e9;
  // Everyone keeps their own time, so the crew never breathe in step.
  const off = { signaller: 0, pipelayer: 1.7, electrician: 3.1, helper: 4.6 }[role];

  const hang = (arm: Arm, t: number) =>
    aim(arm, 'rest', .085 + .008 * Math.sin(t * 1.7), -.425, .07 + .014 * Math.sin(t * .9 + arm.s), .5, 0, -1, -1, 0, .35);

  function idle(t: number) {
    if (role === 'pipelayer') {
      // Hand on hip. The other hand shows "a hair this way": is it level yet?
      const tip = .3 * Math.sin(t * 1.5) * (.35 + .65 * beat(t, 6, 0, 4.4));
      aim(right, 'flat', -.02, -.21 + .012 * Math.sin(t * 1.5), .32, .7, -1, -.2, tip, -1, -.35);
      aim(left, 'rest', .02, -.33, .12, 1, .1, -.25, -.7, 0, -.7);
      to[NOD] = .1; to[TILT] = tip * .35;
    } else if (role === 'electrician') {
      // Holds one end and turns a screw: three twists, then a rest to look at it.
      const turn = beat(t, 4, 0, 2.8) * Math.sin(t * 9);
      aim(right, 'rest', -.1, -.2, .3, .9, -1, -.1, -.8, -.7 + turn, .1);
      aim(left, 'rest', -.05, -.25, .26, .9, -1, -.1, -1, .2, 0);
      to[NOD] = .16 - .16 * beat(t, 8, 5.4, 2.4); to[TILT] = .08 * Math.sin(t * .8);
    } else if (role === 'helper') {
      // Keeps the tag line running through both hands.
      const pull = Math.sin(t * 2.1) * (.4 + .6 * beat(t, 7, 0, 5));
      aim(right, 'rest', -.05, -.27 + .05 * pull, .26, .9, -1, 0, -1, 0, 0);
      aim(left, 'rest', -.08, -.2 - .05 * pull, .28, .9, -1, 0, -1, 0, 0);
      to[NOD] = .05; to[TURN] = .3 * Math.sin(t * .45);
    } else {
      hang(right, t); hang(left, t + 1);
      to[TURN] = .16 * Math.sin(t * .5); to[TILT] = .05 * Math.sin(t * .7);
    }
  }

  function pose(time: number, asked: Signal, mood: number) {
    // Only the signaller gives crane signals. One person signals; the rest of the crew do not.
    const signal: Signal = signals || asked === 'thumbs' ? asked : 'none';
    if (time < last - .001) { doing = signal; since = time - 9; } // a new round: no blend from the old one
    if (signal !== doing) {
      doing = signal; since = time;
      from.set(now);
      right.upperFrom.copy(right.upper.quaternion); right.foreFrom.copy(right.fore.quaternion);
      left.upperFrom.copy(left.upper.quaternion); left.foreFrom.copy(left.fore.quaternion);
    }
    last = time;
    const t = time + off, held = time - since, blend = snap(held / .24);

    to.fill(0);
    to[SWAY] = .02 * Math.sin(t * .8);
    if (signal === 'left' || signal === 'right') {
      // SWING. Arm out level, index finger pointing the way the load should go. A push every beat.
      const arm = signal === 'left' ? right : left, other = signal === 'left' ? left : right;
      const push = .5 + .5 * Math.sin(held * 7.5 - 1);
      aim(arm, 'point', .4 + .072 * push, .02, .07, 0, -.12, -1, 0, -1, .5);
      hang(other, t);
      to[SWAY] = arm.s * (.03 + .02 * push);
      to[TURN] = arm.s * .42 * (1 - .8 * beat(held, 3.2, 1.6, 1.1)); // looks at the load, then back at the operator
      to[TILT] = arm.s * -.05;
    } else if (signal === 'lower') {
      // LOWER. Arm and index finger point down, the hand makes small circles.
      const a = held * 8.5;
      aim(right, 'point', .235 + .085 * Math.cos(a), -.315, .13 + .085 * Math.sin(a), 1, .1, -.2, .2, 0, 1);
      hang(left, t);
      to[SWAY] = -.018; to[TILT] = .06; to[NOD] = .05 + .05 * Math.sin(held * 4.2);
    } else if (signal === 'slow') {
      // MOVE SLOWLY. The lower signal again, small and slow, with the other hand held still over it.
      const a = held * 4.6;
      aim(right, 'dip', -.13 + .055 * Math.cos(a), -.255, .29 + .055 * Math.sin(a), .7, -1, -.3, 0, -1, 0);
      aim(left, 'flat', -.17, .015, .33, 1, -.35, .1, 0, -1, -.35);
      to[NOD] = .1; to[SINK] = .03; to[SWAY] = 0;
    } else if (signal === 'stop') {
      // STOP, with both arms: the chart's EMERGENCY STOP. Arms out level, palms down, swung back and forth.
      const a = .4 + .5 * Math.sin(held * 10.5 - 1.2), out = .474;
      aim(right, 'flat', out * Math.cos(a), .03, out * Math.sin(a), 0, -1, -.3, 0, -1, -.45);
      aim(left, 'flat', out * Math.cos(a), .03, out * Math.sin(a), 0, -1, -.3, 0, -1, -.45);
      to[LEAN] = .1; to[SINK] = .045; to[SWAY] = 0;
      to[TURN] = .2 * Math.sin(held * 10.5); // shakes their head, too
    } else if (signal === 'thumbs') {
      const pump = Math.sin(held * 8);
      aim(right, 'thumb', .15, -.02 + .035 * pump, .3, .8, -1, 0, -1, 0, 0);
      aim(left, 'thumb', .15, -.02 - .035 * pump, .3, .8, -1, 0, -1, 0, 0);
      to[TILT] = .1 * Math.sin(held * 4); to[NOD] = -.06; to[SWAY] = .025 * Math.sin(held * 4);
      to[SINK] = .018 + .018 * Math.cos(held * 8);
    } else idle(t);

    for (let i = 0; i < MOVES; i++) now[i] = from[i] + (to[i] - from[i]) * blend;
    for (let i = 0; i < 2; i++) {
      const arm = i ? left : right;
      bend(arm, blend);
      if (held > .09) for (const kind in arm.hands) arm.hands[kind as Hand]!.visible = kind === arm.want;
    }

    const breath = Math.sin(t * 1.9);
    body.position.set(now[SWAY], HIP - now[SINK] + .004 * breath, 0);
    body.rotation.set(now[LEAN], 0, -now[SWAY] * 1.6);
    head.position.y = HEAD + .005 * breath;
    head.rotation.set(now[NOD] - now[LEAN] * .8, now[TURN], now[TILT] + now[SWAY] * 1.2);
    // A jump the instant they call stop.
    const jump = signal === 'stop' && held < .34 ? Math.sin(Math.PI * held / .34) : 0;
    rig.position.y = .13 * jump;

    const feel: Mood = signal === 'stop' || mood < -.35 ? 'alarm'
      : mood > .35 || signal === 'thumbs' ? 'grin'
      : beat(t, 3.7, 1, .16) > .3 || beat(t, 9.1, 4, .16) > .3 ? 'blink' : 'calm';
    for (const m of MOODS) faces[m].visible = m === feel;
  }
  pose(0, 'none', 0);
  return { group: root, pose };
}

// ---------------------------------------------------------------- the gull

const mantle = 0x9fb0ba, bill = 0xffbc0d, toyHat = 0xffdc2e, leg = 0xf59a9c, feather = 0xfffdf4, wingtip = 0x2b3238;

type Stare = 'grumpy' | 'blink' | 'wide';
const STARES: Stare[] = ['grumpy', 'blink', 'wide'];
function gullHead(p: Parts, stare: Stare) {
  p.shape(ball, feather, [0, 0, 0], [.105, .098, .105]);
  const open = stare === 'wide';
  if (open) {
    p.tube(bill, [0, .0, .085], [0, .028, .2], .034, .02, 7);
    p.shape(bead, bill, [0, .018, .205], [.02, .026, .02]);
    p.tube(bill, [0, -.035, .08], [0, -.085, .175], .028, .014, 7);
    p.shape(bead, red, [0, -.084, .163], [.022, .017, .02]);
    p.shape(bead, mouthRed, [0, -.022, .098], [.027, .032, .04]);
  } else {
    p.tube(bill, [0, -.018, .08], [0, -.026, .21], .037, .022, 7);
    p.shape(bead, bill, [0, -.036, .213], [.022, .03, .02]);
    p.shape(bead, red, [0, -.053, .194], [.027, .017, .024]);
  }
  for (const s of [-1, 1]) {
    if (open) {
      p.shape(bead, 0xffffff, [s * .056, .036, .073], [.047, .05, .034]);
      p.shape(bead, ink, [s * .058, .036, .106], [.013, .014, .007]);
      p.box(0x59666e, [s * .064, .098, .068], [.062, .015, .024], [0, s * .3, s * -.35]);
    } else {
      if (stare === 'blink') p.shape(bead, 0xd5dcdd, [s * .055, .022, .078], [.036, .034, .028]);
      else {
        p.shape(bead, 0xffe88a, [s * .055, .022, .078], [.036, .034, .028]);
        p.shape(bead, ink, [s * .054, .017, .1], [.017, .018, .011]);
      }
      // Flat, heavy and unimpressed.
      p.box(0x59666e, [s * .056, .046, .086], [.076, .021, .034], [0, s * .42, s * .1]);
    }
  }
}

export function gull(parent: THREE.Object3D): Gull {
  const root = group(parent), rig = group(root);
  const body = group(rig);
  part(body, 'gull/body', p => {
    for (const s of [-1, 1]) {
      p.tube(leg, [s * .052, .01, .005], [s * .05, .14, -.01], .013, .016, 6, true);
      p.shape(bead, leg, [s * .06, .01, .035], [.042, .011, .055], [0, s * .25, 0]);
      for (let i = -1; i < 2; i++) p.box(0xe07f84, [s * .06 + i * .026 + s * .008, .01, .08], [.018, .018, .034], [0, s * .25 + i * .3, 0]);
    }
    p.shape(smooth, feather, [0, .225, .01], [.15, .132, .187], [-.18, 0, 0]);
    p.shape(ball, mantle, [0, .263, -.045], [.132, .102, .17], [-.05, 0, 0]);
    p.shape(ball, feather, [0, .22, -.2], [.066, .028, .1], [.12, 0, 0]);
  });
  // The neck runs from the chest to wherever the head has got to.
  const neck = part(rig, 'gull/neck', p => p.tube(feather, [0, 0, 0], [0, 1, 0], .088, .078, 10, true), false);
  const head = group(rig);
  const stares = {} as Record<Stare, THREE.Mesh>;
  for (const stare of STARES) stares[stare] = part(head, 'gull/' + stare, p => gullHead(p, stare));

  const tuft = group(head, 0, .082, -.012);
  part(tuft, 'gull/tuft', p => {
    // Five feathers, no two agreeing.
    for (const [x, z, tall, lean, back] of [[0, 0, .15, .05, -.1], [-.02, .005, .115, .55, .1], [.022, 0, .125, -.5, -.05], [.008, -.022, .1, -.95, -.5], [-.012, -.02, .09, 1.05, -.4]])
      p.shape(bead, lean > .9 ? mantle : feather, [x + Math.sin(-lean) * tall * .5, Math.cos(lean) * tall * .5, z + back * tall * .4], [.016, tall * .56, .01], [back, 0, lean]);
  }, false);
  tuft.visible = false;

  const hat = group(rig);
  part(hat, 'gull/hat', p => {
    p.shape(dome, toyHat, [0, 0, 0], [.076, .074, .084]);
    p.shape(bead, toyHat, [0, .004, 0], [.014, .077, .087]);
    p.tube(toyHat, [0, -.007, 0], [0, .006, 0], .089, .085, 12);
    p.shape(bead, toyHat, [0, .0, .062], [.06, .009, .05], [-.08, 0, 0]);
  }, false);

  const wing = (s: number) => {
    const w = group(body, s * .122, .26, .05);
    part(w, 'gull/wing' + s, p => {
      p.shape(bead, feather, [s * .16, .0, -.07], [.17, .011, .072], [0, s * .06, 0]);
      p.shape(ball, mantle, [s * .125, .002, -.015], [.145, .02, .09]);
      p.shape(bead, mantle, [s * .285, .002, -.035], [.12, .016, .074], [0, s * .16, 0]);
      p.shape(bead, wingtip, [s * .4, .002, -.065], [.105, .013, .05], [0, s * .26, 0]);
      p.shape(bead, feather, [s * .465, .002, -.085], [.02, .015, .018]);
    }, false);
    return w;
  };
  const wings = [wing(-1), wing(1)];
  // Folded: top side out, tip to the tail, leaning in over the back.
  const folded = [-1, 1].map(s => new THREE.Quaternion().setFromEuler(new THREE.Euler(-.12, s * .1, s * .3))
    .multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 0, -s), new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, -1, 0)))));
  const spread = new THREE.Quaternion(), forward = new THREE.Vector3(0, 0, 1), across = new THREE.Vector3(1, 0, 0);
  const chest = new THREE.Vector3(0, .24, .035), throat = new THREE.Vector3(), above = new THREE.Vector3(0, 1, 0);

  const puff = group(rig);
  part(puff, 'gull/puff', p => {
    for (let i = 0; i < 9; i++) {
      // Out to the two sides, never across the face.
      const a = (i % 2) * Math.PI + .28 * ((i * 4) % 9 - 4), r = .18 + .04 * (i % 3), y = .05 * ((i * 5) % 7 - 3);
      p.shape(bead, i % 3 === 1 ? mantle : feather, [r * Math.cos(a), y, r * Math.sin(a)], [.034, .007, .015], [a * .7, a, .5 * Math.sin(a * 3)]);
    }
  }, false);
  puff.visible = false;

  const crown = new THREE.Vector3(), tip = new THREE.Quaternion(), jaunty = new THREE.Quaternion().setFromEuler(new THREE.Euler(-.1, 0, -.13));

  function pose(time: number, g: GullState) {
    const fright = clamp(g.startled), flap = clamp(g.flap), gone = g.hat;
    const bare = gone >= 0;
    // Losing the hat: up goes the neck, the eyes follow the hat, then a long look at the player.
    const shock = bare ? 1 - ease((gone - 1.9) / .5) : 0;
    const watch = bare ? ease(gone / .15) * (1 - ease((gone - 1.35) / .3)) : 0;
    const alarm = Math.max(fright, shock * .8), calm = 1 - Math.max(alarm, flap);
    const stretch = Math.pow(alarm, .55);

    // Idle: weight from foot to foot, a sidestep now and then, and a tilt of the head to think.
    const step = beat(time, 7.3, 2, 1.5) * calm;
    const waddle = step * Math.sin(time * 14);
    const thought = (beat(time, 5.9, .4, 1.9) - beat(time, 8.7, 4.6, 1.6)) * calm;
    const bump = fright > .72 ? Math.sin(Math.PI * (1 - fright) / .28) : 0;
    const shake = alarm * Math.sin(time * 47);
    rig.position.set(.03 * step * Math.sin(time * 3.5), .07 * bump + .035 * flap * (.5 + .5 * Math.sin(time * 25 + 1.4)), 0);
    rig.rotation.set(0, 0, .09 * waddle);
    body.rotation.set(-.07 * stretch - .05 * flap, 0, .012 * shake);
    body.scale.set(1 + .1 * fright, 1 + .012 * Math.sin(time * 2.3) * calm, 1); // breathing, and puffed up with alarm

    const rise = .165 * stretch;
    head.position.set(0, .4 + rise + .004 * Math.sin(time * 2.3) + .008 * waddle, .085 + .012 * thought - .03 * stretch);
    head.rotation.set(
      .05 - .1 * stretch - .55 * watch + .06 * Math.abs(thought),
      clamp(g.look, -1, 1) * 1.05 * (1 - watch) + .55 * watch + .03 * shake,
      .42 * thought + .02 * shake, 'YXZ');

    throat.subVectors(head.position, chest);
    neck.position.copy(chest);
    neck.scale.y = throat.length();
    neck.quaternion.setFromUnitVectors(above, throat.normalize());

    const blink = beat(time, 3.1, .6, .17) > .25 || beat(time, 7.7, 3.4, .17) > .25 || (bare && beat(gone, 2.6, 2.75, .5) > .2 && gone < 5.2);
    const stare: Stare = alarm > .22 ? 'wide' : blink ? 'blink' : 'grumpy';
    for (const s of STARES) stares[s].visible = s === stare;

    // Wings: folded, half out in a fright, or beating.
    const out = Math.max(flap, .55 * Math.min(1, fright * 1.6), .5 * shock);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const up = .25 + .3 * fright + flap * .85 * Math.sin(time * 25) + (1 - flap) * alarm * .16 * Math.sin(time * 38);
      // Turned to show their tops to the front, or from here they would be two thin lines.
      spread.setFromAxisAngle(forward, s * up).multiply(tip.setFromAxisAngle(across, .95 - .35 * flap));
      wings[i].quaternion.slerpQuaternions(folded[i], spread, out);
      wings[i].scale.x = .72 + .28 * out;
    }

    // The hat rides on the head until it doesn't.
    crown.set(0, .078, -.004).applyQuaternion(head.quaternion);
    hat.visible = gone < 2.5;
    if (!bare) {
      hat.position.copy(head.position).add(crown);
      hat.quaternion.copy(head.quaternion).multiply(jaunty);
      // It hops on a bump and lands again.
      hat.position.y += .06 * bump;
      hat.scale.setScalar(1);
    } else {
      const h = Math.min(gone, 2.5), away = h * h;
      hat.position.set(.24 * h + .34 * away, .5 + 3.7 * h - 1.95 * away, .06 - .16 * away);
      tip.setFromAxisAngle(forward, -h * 5.5);
      hat.quaternion.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, h * 24).premultiply(tip);
      hat.scale.setScalar(1 - .999 * ease((h - 2.1) / .4));
    }

    // What the hat was hiding springs up, wobbles, and stays up.
    tuft.visible = bare;
    if (bare) {
      const spring = 1 - Math.exp(-gone * 5) * Math.cos(gone * 26);
      tuft.scale.set(1, .2 + .8 * spring, 1);
      tuft.rotation.z = .5 * Math.exp(-gone * 1.6) * Math.sin(gone * 21) + .05 * Math.sin(time * 2.6);
    }

    // A few feathers: thrown out by the fright, then drifting down as it fades.
    const scatter = bare && gone < 1.3 ? gone / 1.3 : 1 - fright;
    puff.visible = scatter > .02 && scatter < .94;
    if (puff.visible) {
      const wide = .7 + 1.1 * Math.sqrt(scatter);
      puff.position.set(0, .42 + .2 * Math.sin(Math.min(1, scatter * 1.7) * Math.PI * .6) - .3 * scatter * scatter, .03);
      puff.scale.set(wide, wide, wide).multiplyScalar(1 - ease((scatter - .7) / .24) * .95);
      puff.rotation.x = -.5 * scatter;
    }
  }
  pose(0, { startled: 0, flap: 0, hat: -1, look: 0 });
  return { group: root, hat, pose };
}
