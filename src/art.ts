import * as T from 'three';

export type XYZ = [number, number, number];
export const TAU = 2 * Math.PI;
export const steel = 0x89979b, black = 0x202c34, rubber = 0x23282a, white = 0xfff7df;
export const yellow = 0xffb21d, orange = 0xfa561e, red = 0xd13826, glass = 0x204354;
export const green = 0x28ae85, pale = 0xdde3db, dark = 0x44555b;
// The liner's paint. Red stands clear of the sea and the hills.
export const LINER = { body: 0xd8362a, foot: 0x8a1f1c, rib: 0xf59a86, groove: 0x8a1f1c, seam: 0xea6552, cut: 0x7d211d, cutEdge: 0xff8f78 };
export function randomSequence(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

const cube = new T.BoxGeometry(1, 1, 1);
const pebble = new T.IcosahedronGeometry(1, 0);
const sphere = new T.IcosahedronGeometry(1, 1);
const tubes = new Map<string, T.CylinderGeometry>();
const up = new T.Vector3(0, 1, 0);
const paint = new T.MeshStandardMaterial({ vertexColors: true, roughness: .83 });
const lightPaint = new T.MeshLambertMaterial({ vertexColors: true });
const doublePaint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });

/** Collect rigid parts in local space. A building, a whole roadside or a moving joint takes one draw. */
export class Parts {
  private pos: number[] = [];
  private norm: number[] = [];
  private tint: number[] = [];
  private index: number[] = [];
  /** How far each vertex moves in the wind. Only blades fill it in. */
  private wind: number[] = [];
  private q = new T.Quaternion();
  private p = new T.Vector3();
  private n = new T.Vector3();
  private color = new T.Color();

  shape(geo: T.BufferGeometry, colour: number, at: XYZ, size: XYZ = [1, 1, 1], rot?: XYZ | T.Quaternion) {
    const c = this.color.setHex(colour);
    const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), k = this.pos.length / 3;
    if (rot instanceof T.Quaternion) this.q.copy(rot);
    else if (rot) this.q.setFromEuler(new T.Euler(...rot, 'YXZ'));
    else this.q.identity();
    for (let i = 0; i < p.count; i++) {
      const v = this.p.set(p.getX(i) * size[0], p.getY(i) * size[1], p.getZ(i) * size[2]).applyQuaternion(this.q);
      this.pos.push(v.x + at[0], v.y + at[1], v.z + at[2]);
      const normal = this.n.set(n.getX(i) / size[0], n.getY(i) / size[1], n.getZ(i) / size[2]).normalize().applyQuaternion(this.q);
      this.norm.push(normal.x, normal.y, normal.z);
      this.tint.push(c.r, c.g, c.b);
    }
    const idx = geo.getIndex();
    if (idx) for (let i = 0; i < idx.count; i++) this.index.push(k + idx.getX(i));
    else for (let i = 0; i < p.count; i++) this.index.push(k + i);
  }

  box(colour: number, at: XYZ, size: XYZ, rot?: XYZ) { this.shape(cube, colour, at, size, rot); }
  rock(colour: number, at: XYZ, size: XYZ, turn = 0, round = false) {
    this.shape(round ? sphere : pebble, colour, at, size, [0, turn, 0]);
  }
  tube(colour: number, a: XYZ, b: XYZ, r: number, top = r, sides = 10, open = false) {
    const dir = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = dir.length();
    if (len < .00001) return;
    const key = [top / r, sides, open].join('/');
    let geo = tubes.get(key);
    if (!geo) {
      geo = new T.CylinderGeometry(top / r, 1, 1, sides, 1, open);
      tubes.set(key, geo);
    }
    this.shape(geo, colour, [(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],
      [r, len, r], this.q.setFromUnitVectors(up, dir.normalize()));
  }
  path(colour: number, points: XYZ[], r: number, sides = 8) {
    for (let i = 1; i < points.length; i++) this.tube(colour, points[i-1], points[i], r, r, sides);
  }
  ring(colour: number, at: XYZ, r: number, thickness: number, rot: XYZ = [Math.PI / 2, 0, 0], segments = 36) {
    const g = new T.TorusGeometry(r, thickness, 6, segments);
    this.shape(g, colour, at, [1, 1, 1], rot);
    g.dispose();
  }
  tri(colour: number, a: XYZ, b: XYZ, c: XYZ) {
    const i = this.pos.length / 3;
    this.pos.push(...a, ...b, ...c);
    this.index.push(i, i + 1, i + 2);
    const n = this.n.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
      .cross(this.p.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize();
    const t = this.color.setHex(colour);
    for (let j = 0; j < 3; j++) { this.norm.push(n.x, n.y, n.z); this.tint.push(t.r, t.g, t.b); }
  }
  /** A blade of grass, rooted at a and b. Its tip c is `height` above the ground and moves in the wind. */
  blade(colour: number, a: XYZ, b: XYZ, c: XYZ, height: number) {
    this.tri(colour,a,b,c);
    this.wind[this.pos.length/3-1] = height;
  }
  quad(colour: number, a: XYZ, b: XYZ, c: XYZ, d: XYZ) {
    this.tri(colour, a,b,c); this.tri(colour, a,c,d);
  }
  make(parent: T.Object3D, shade: 'matte' | 'light' | 'both' = 'matte', cast = true) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.tint, 3));
    if (this.wind.length) g.setAttribute('sway', new T.Float32BufferAttribute(Float32Array.from({length:this.pos.length/3},(_,i) => this.wind[i] ?? 0), 1));
    g.setIndex(this.index);
    const m = new T.Mesh(g, shade === 'matte' ? paint : shade === 'both' ? doublePaint : lightPaint);
    m.castShadow = cast; m.receiveShadow = true;
    parent.add(m);
    this.pos = []; this.tint = []; this.norm = []; this.index = []; this.wind = [];
    return m;
  }
}

export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export function label(parent: T.Object3D, at: XYZ, width: number, height: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, yaw = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round(512 * height / width);
  draw(canvas.getContext('2d')!, canvas.width, canvas.height);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map, transparent: true, alphaTest: .25 }));
  mesh.position.set(...at); mesh.rotation.y = yaw;
  parent.add(mesh);
  return mesh;
}

export function beacon(parent: T.Object3D, at: XYZ, radius = .115, colour = 0xff9b18) {
  const m = new T.Mesh(new T.CylinderGeometry(radius * .83, radius, radius * 1.5, 10), new T.MeshStandardMaterial({
    color: colour, emissive: colour, emissiveIntensity: 1.4,
  }));
  m.position.set(...at);
  parent.add(m);
  return m;
}

const vertical = new T.Vector3(0, 1, 0);
export function strut(parent: T.Object3D, r: number, colour: number, sides = 14) {
  const part = new T.Mesh(new T.CylinderGeometry(r, r, 1, sides), new T.MeshStandardMaterial({ color: colour }));
  parent.add(part);
  part.castShadow = r > .045;
  return part;
}
export function span(part: T.Object3D, a: XYZ, b: XYZ) {
  const [x, y, z] = a;
  const dir = new T.Vector3(b[0] - x, b[1] - y, b[2] - z);
  part.position.set((x + b[0]) / 2, (y + b[1]) / 2, (z + b[2]) / 2);
  part.scale.y = dir.length();
  part.quaternion.setFromUnitVectors(vertical, dir.normalize());
}

export function shadow(parent: T.Object3D, at: XYZ, w: number, d: number, opacity = .37) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  // A cool shadow glows against the violet road at sunset.
  const ink = '#142129';
  grad.addColorStop(0, ink); grad.addColorStop(.55, ink+'c0'); grad.addColorStop(1, ink+'00');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 64, 64);
  const mat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false, opacity });
  const m = new T.Mesh(new T.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2;
  m.position.set(...at); m.renderOrder = 1;
  parent.add(m);
  return m;
}
