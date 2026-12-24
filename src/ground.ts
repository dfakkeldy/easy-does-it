import * as T from 'three';
import { STATION } from './sim.ts';
import { black, dark, group, label, orange, Parts, randomSequence, shadow, steel, white, yellow, type XYZ } from './art.ts';

// A made-up station. Every size here was picked by eye for the picture. None comes from a real job or its drawings.
export const WELL = STATION.well, WALL = .28, BASE = STATION.floor;
const R = STATION.liner, H = STATION.tall;
export const TRENCH = { from: WELL+WALL, to: 7.5, floor: -1.5, back: -1.3 };
export const RAIL = -1.86;         // The guardrail stands this far back.
export const POURS = 5;            // How many goes the grout takes.
export const HUT = { x: 10.6, z: -2.1 };
/** Three pipes reach from the liner to `to`. The town's main starts at `main`, and a sleeve closes the gap last. */
export const PIPE = { y: -1.14, z: -.55, r: .18, from: 1.92, to: 6.51, main: 6.98, each: (6.51-1.92)/3 };
export const INLET = -2.8;        // The sewer coming in from the left.
const bricks = [0xc98f63,0xb87a52,0xd9a679,0xc58558,0xaf6f4a], mortar = 0xe9dcc4;

/** The slice through the ground: soil, the old well, the trench, and a few things people lost. */
export function ground(parent: T.Object3D) {
  const p = new Parts(), rnd = randomSequence(41);
  const hole = WELL+WALL, bottom = -60, wide = 150;

  // Top of the ground, back to z = -9. Gravel on the site, grass beside it.
  const flat = (colour: number, points: [number,number][], y: number) => {
    const s = new T.Shape(points.map(([x,z]) => new T.Vector2(x,-z)));
    const g = new T.ShapeGeometry(s,18);
    p.shape(g,colour,[0,y,0],[1,1,1],[-Math.PI/2,0,0]);
    g.dispose();
  };
  const arc: [number,number][] = Array.from({length:19},(_,i) => { const a = Math.PI-Math.PI*i/18; return [Math.cos(a)*hole,-Math.sin(a)*hole]; });
  const pad = 0xd9c49c, grass = 0x7cc04f;
  flat(pad,[[-11.5,0],[-hole,0],...arc.slice(1,-1),[hole,0],[TRENCH.from,TRENCH.back],[TRENCH.to,TRENCH.back],[TRENCH.to,0],[11.5,0],[11.5,-9],[-11.5,-9]].map(q => q as [number,number]),0);
  flat(grass,[[-wide,0],[-11.5,0],[-11.5,-9],[-wide,-9]],0);
  flat(grass,[[11.5,0],[wide,0],[wide,-9],[11.5,-9]],0);
  for (let i=0;i<330;i++) {
    const x = -11.2+rnd()*22.4, z = -8.8+rnd()*8.5;
    if (Math.hypot(x,z)<1.9 || (x>1 && x<7.9 && z>-1.7)) continue;
    p.rock(i%3 ? 0xc3ab80 : 0xefe0be,[x,.005,z],[.05+rnd()*.09,.03,.05+rnd()*.08],rnd()*3);
  }

  // The cut face. Everything in front of z = 0 is gone.
  const face = (colour: number, x0: number, x1: number, y0: number, y1: number) => {
    if (x1>x0 && y0>y1) p.quad(colour,[x0,y1,0],[x1,y1,0],[x1,y0,0],[x0,y0,0]);
  };
  const layers: [number,number,number][] = [[0x6a4a2c,0,-.3],[0xa8743f,-.3,-1.4],[0x8a5a34,-1.4,-2.75],[0x74492f,-2.75,-4.2],[0x5d4038,-4.2,-6.3],[0x4a3a3c,-6.3,bottom]];
  for (const [c,y0,y1] of layers) {
    face(c,-wide,-hole,y0,y1);
    face(c,TRENCH.to,wide,y0,Math.max(y1,TRENCH.floor));
    face(c,hole,wide,Math.min(y0,TRENCH.floor),y1);
    face(c,-hole,hole,Math.min(y0,BASE-.32),y1);
  }
  // Turf along the edge.
  for (let i=0;i<150;i++) {
    const x = (i-75)*.62+rnd()*.3;
    if (Math.abs(x)<11.6) continue;
    p.tri(i%2 ? 0x8fd15c : 0x68ad40,[x-.16,0,.02],[x+.16,0,.02],[x+(rnd()-.5)*.2,.18+rnd()*.16,.02]);
  }
  p.box(0x59a03a,[-wide/2-5.75,-.05,.01],[wide-11.5,.13,.04]); p.box(0x59a03a,[wide/2+5.75,-.05,.01],[wide-11.5,.13,.04]);
  // Stones and lines in the soil.
  const free = (x: number, y: number) => !(Math.abs(x)<1.85 && y>BASE-.6) && !(x>1 && x<7.9 && y>-1.85) && !(x<-1 && Math.abs(y-INLET)<.42);
  for (let i=0;i<420;i++) {
    const x = -24+rnd()*48, y = -.5-rnd()*9.5;
    if (!free(x,y)) continue;
    const s = .05+rnd()*rnd()*.26, tone = y<-5 ? [0x6d5f63,0x7d6d6c] : [0xc99a62,0x9d6c3e,0x7f5230];
    p.rock(tone[Math.floor(rnd()*tone.length)],[x,y,.005],[s*1.3,s*.8,.05],rnd()*3,s>.13);
  }

  // The old well, hand-laid in brick, sawn in half.
  const shell = new T.CylinderGeometry(WELL+.012,WELL+.012,-BASE,40,1,true,Math.PI/2,Math.PI);
  p.shape(shell,mortar,[0,BASE/2,0]); shell.dispose();
  const rows = 20, tall = -BASE/rows, across = 13, tones = randomSequence(17);
  const tone = () => bricks[Math.floor(tones()*bricks.length)];
  for (let r=0;r<rows;r++) for (let c=-1;c<across;c++) {
    const y0 = BASE+r*tall+.014, y1 = y0+tall-.028, a0 = Math.max(0,(c+(r%2)*.5)/across*Math.PI+.012), a1 = Math.min(Math.PI,(c+1+(r%2)*.5)/across*Math.PI-.012);
    if (a1<=a0) continue;
    const at = (a: number, y: number): XYZ => [Math.cos(a)*WELL,y,-Math.sin(a)*WELL];
    p.quad(tone(),at(a1,y0),at(a0,y0),at(a0,y1),at(a1,y1));
  }
  for (const s of [-1,1]) {
    p.box(mortar,[s*(WELL+WALL/2),BASE/2-.13,-.03],[WALL,-BASE+.26,.06]);
    for (let r=0;r<rows;r++) {
      const y = BASE+(r+.5)*tall, half = WALL/2-.02;
      if (r%2) p.box(tone(),[s*(WELL+WALL/2),y,.004],[WALL-.03,tall-.035,.03]);
      else for (const k of [-1,1]) p.box(tone(),[s*(WELL+WALL/2)+k*half/2,y,.004],[half-.015,tall-.035,.03]);
    }
  }
  p.box(0xcfc8b4,[0,BASE-.15,-.02],[2*(WELL+WALL),.3,.07]);
  const floor = new T.CircleGeometry(WELL,32,0,Math.PI);
  p.shape(floor,0xb8b09a,[0,BASE,0],[1,1,1],[-Math.PI/2,0,0]); floor.dispose();
  // A ring of stone at the top.
  const rim = new T.RingGeometry(WELL,WELL+WALL,40,1,0,Math.PI);
  p.shape(rim,0xf3efdf,[0,.03,0],[1,1,1],[-Math.PI/2,0,0]); rim.dispose();

  // The trench, held open by a steel trench box so nobody works beside loose soil.
  const {from,to,floor:deep,back} = TRENCH;
  p.quad(0x7d5230,[from,deep,back],[to,deep,back],[to,0,back],[from,0,back]);
  p.quad(0x8d5f38,[to,deep,back],[to,deep,0],[to,0,0],[to,0,back]);
  p.quad(0xcfc3a8,[from,deep,0],[to,deep,0],[to,deep,back],[from,deep,back]);
  for (let i=0;i<120;i++) p.rock(i%2 ? 0xb9ad92 : 0xe5dcc4,[from+.1+rnd()*(to-from-.2),deep+.02,back+.1+rnd()*(-back-.12)],[.05+rnd()*.05,.04,.05],rnd()*3);
  p.box(0xf2a81d,[(from+to)/2+.35,deep/2+.14,back+.07],[to-from-1.1,-deep+.28,.1]);
  for (let i=0;i<4;i++) p.box(0xc77f0c,[from+1.2+i*1.62,deep/2+.14,back+.14],[.1,-deep+.28,.08]);
  p.box(0xc77f0c,[(from+to)/2+.35,.24,back+.14],[to-from-1.1,.1,.12]);
  // Two spreaders overhead, cut at the face like everything else.
  for (const x of [from+1.2,from+1.2+1.62*3]) p.tube(steel,[x,.12,back+.1],[x,.12,-.05],.055);

  // The main the pipe has to reach, and the hole through the old wall.
  p.tube(0x3f8fbf,[PIPE.main,PIPE.y,PIPE.z],[to+.02,PIPE.y,PIPE.z],PIPE.r,PIPE.r,18);
  p.tube(0x17354a,[PIPE.main-.006,PIPE.y,PIPE.z],[PIPE.main,PIPE.y,PIPE.z],PIPE.r-.03,PIPE.r-.03,18);

  // The town's sewer arrives from the left, cut open so you can see what comes down it.
  p.box(0x6e7f86,[-wide/2-hole/2,INLET+.25,.02],[wide-hole,.07,.07]);
  p.box(0x6e7f86,[-wide/2-hole/2,INLET-.25,.02],[wide-hole,.07,.07]);
  p.quad(0x2f3b40,[-wide,INLET-.22,.012],[-hole,INLET-.22,.012],[-hole,INLET+.22,.012],[-wide,INLET+.22,.012]);

  // Things people lost.
  p.path(0xf4ecd8,[[-6.1,-5.9,.06],[-5.1,-5.72,.06]],.07);                          // a bone
  for (const [x,y] of [[-6.14,-5.83],[-6.12,-6.0],[-5.08,-5.63],[-5.04,-5.8]]) p.rock(0xf4ecd8,[x,y,.06],[.1,.1,.06],0,true);
  p.box(0x7a4a22,[10.6,-4.4,.05],[.95,.5,.1]); p.box(0x94602f,[10.6,-4.08,.05],[1.0,.2,.1],[0,0,.03]);   // a chest
  p.box(yellow,[10.6,-4.3,.11],[.16,.2,.04]); for (const x of [10.25,10.95]) p.box(0x4b4f55,[x,-4.4,.11],[.08,.52,.02]);
  p.box(0x3d6fb0,[4.6,-3.4,.05],[.26,.55,.08],[0,0,.22]); p.box(0x3d6fb0,[4.75,-3.66,.05],[.5,.2,.08],[0,0,.22]);  // one boot
  p.box(white,[4.78,-3.78,.06],[.54,.07,.08],[0,0,.22]);
  const spiral: XYZ[] = Array.from({length:26},(_,i) => { const a = i*.52, r = .05+i*.0145; return [-10.4+Math.cos(a)*r,-3.0+Math.sin(a)*r,.05]; });
  p.path(0xe8d6b0,spiral,.045,6);                                                    // a fossil
  p.make(parent,'both',false);

  // A guardrail behind the well and the trench, between the crew and the drop.
  const rail = new Parts();
  for (let i=0;i<9;i++) rail.tube(0xffc61e,[-2.05+i*1.25,0,RAIL],[-2.05+i*1.25,1.07,RAIL],.035,.035,6);
  for (const h of [.55,1.07]) rail.tube(0xffc61e,[-2.05,h,RAIL],[7.95,h,RAIL],.032,.032,6);
  rail.box(0xffc61e,[2.95,.07,RAIL],[10,.14,.04]);
  rail.make(parent);

  // Site fence, cones and a pile of what came out of the trench.
  const q = new Parts();
  for (let i=0;i<9;i++) {
    const x = -11+i*2.75;
    q.tube(steel,[x,0,-8.6],[x,1.25,-8.6],.045,.045,6);
    if (i<8) for (const h of [.45,1.05]) q.box(i%2 ? orange : white,[x+1.37,h,-8.6],[2.75,.2,.05]);
  }
  for (const [x,z] of [[-2.6,-.9],[8.9,-.35],[8.6,-1.7],[-2.8,-2.4]]) {
    q.box(black,[x,.03,z],[.46,.06,.46]);
    q.tube(orange,[x,.05,z],[x,.72,z],.17,.045,12);
    q.tube(white,[x,.32,z],[x,.46,z],.125,.095,12);
  }
  for (let i=0;i<46;i++) q.rock(i%3 ? 0x9b6a3b : 0x7d5230,[9.7+(rnd()-.5)*2.6,.1+rnd()*.75*(1-Math.abs(i-23)/34),-5.4+(rnd()-.5)*1.9],[.42+rnd()*.35,.32+rnd()*.25,.4+rnd()*.3],rnd()*3,true);
  // Pipe waiting its turn.
  for (let i=0;i<2;i++) q.tube(0x4aa3d6,[7.4,.2,-3.5-i*.42],[9.2,.2,-3.5-i*.42],.17,.17,14);
  // The control hut: a little clapboard shed of its own, across the site from the well.
  const hx = HUT.x, hz = HUT.z;
  q.box(0xc9c3b0,[hx,.05,hz],[2.3,.1,1.7]);
  q.box(0x2f9c8c,[hx,1.05,hz],[1.75,1.9,1.15]);
  for (let i=0;i<8;i++) q.box(i%2 ? 0x2a8d7e : 0x3bb09f,[hx,.22+i*.235,hz+.585],[1.77,.2,.03]);
  for (const s of [-1,1]) q.box(0xb23a2e,[hx,2.27,hz+s*.36],[2.1,.09,.95],[s*.62,0,0]);
  q.tri(0x3bb09f,[hx-.875,1.98,hz+.575],[hx-.875,1.98,hz-.575],[hx-.875,2.42,hz]); q.tri(0x3bb09f,[hx+.875,1.98,hz-.575],[hx+.875,1.98,hz+.575],[hx+.875,2.42,hz]);
  q.box(0xfff1d2,[hx-.3,.98,hz+.62],[.86,1.66,.04]); q.box(0x24505a,[hx-.3,.98,hz+.645],[.74,1.54,.03]);
  q.box(yellow,[hx+.5,1.3,hz+.62],[.5,.5,.03]); q.tri(black,[hx+.55,1.5,hz+.64],[hx+.36,1.27,hz+.64],[hx+.53,1.27,hz+.64]); q.tri(black,[hx+.45,1.1,hz+.64],[hx+.64,1.33,hz+.64],[hx+.47,1.33,hz+.64]);
  q.path(0x8fa3a6,[[hx-.95,1.2,hz+.3],[hx-1.1,1.2,hz+.3],[hx-1.1,-.02,hz+.3]],.06,8);
  q.make(parent);
  shadow(parent,[9.7,.03,-5.4],4.6,3.4,.4);
  // Only up for the flush, when they matter, and big enough to read then.
  return [label(parent,[-4.7,INLET+.8,.06],5.2,.54,(c,w,h) => sign(c,w,h,'FROM TOWN  ➜')),
    label(parent,[10.5,PIPE.y,.06],5.4,.54,(c,w,h) => sign(c,w,h,'TO TREATMENT  ➜'))];
}
function sign(c: CanvasRenderingContext2D, w: number, h: number, words: string) {
  c.fillStyle = '#fff3d6'; c.font = `800 ${h*.86}px "National Park", sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words,w/2,h*.55);
}

/** What appears inside and around the liner once it is down: grout, pipes, pumps and water. */
export function works(parent: T.Object3D) {
  const p = new Parts();
  const half = (r: number, h: number, c: number, y = 0) => {
    const g = new T.CylinderGeometry(r,r,h,36,1,true,Math.PI/2,Math.PI);
    p.shape(g,c,[0,y+h/2,0]); g.dispose();
  };
  // Grout: one metre tall, stretched to height.
  const inner = R+.02, outer = WELL-.01;
  half(inner,1,0xd6a838); half(outer,1,0xe8bb48);
  for (const s of [-1,1]) p.quad(0xffcf5c,[s*inner,0,-.012],[s*outer,0,-.012],[s*outer,1,-.012],[s*inner,1,-.012]);
  const top = new T.RingGeometry(inner,outer,36,1,0,Math.PI);
  p.shape(top,0xffdc82,[0,1,0],[1,1,1],[-Math.PI/2,0,0]); top.dispose();
  const grout = p.make(parent,'both',false);
  grout.position.y = BASE;
  // Lines between the pours.
  for (let i=1;i<POURS;i++) for (const s of [-1,1]) p.box(0xb98a22,[s*(inner+outer)/2,i*(-BASE-.06)/POURS,0],[outer-inner,.03,.02]);
  const lifts = p.make(parent,'light',false);
  lifts.position.y = BASE;

  // The stub through the wall, then three lengths of pipe. Each has its wide end, the bell, on the right.
  // The plain end of the next pipe is pushed into it until the white line meets the lip.
  p.tube(0x3f8fbf,[R-.2,PIPE.y,PIPE.z],[PIPE.from,PIPE.y,PIPE.z],PIPE.r,PIPE.r,18);
  p.tube(0x2c6d95,[WELL-.06,PIPE.y,PIPE.z],[WELL+.1,PIPE.y,PIPE.z],PIPE.r+.09,PIPE.r+.09,18);
  p.tube(0x2c78a6,[PIPE.from-.2,PIPE.y,PIPE.z],[PIPE.from+.1,PIPE.y,PIPE.z],PIPE.r+.065,PIPE.r+.065,20);
  p.tube(0x17354a,[PIPE.from+.1,PIPE.y,PIPE.z],[PIPE.from+.105,PIPE.y,PIPE.z],PIPE.r+.01,PIPE.r+.01,18);
  const stub = p.make(parent);
  const pipes = [0,1,2].map(() => {
    const g = group(parent), L = PIPE.each;
    p.tube(0x4fb0e6,[-L/2,0,0],[L/2-.05,0,0],PIPE.r,PIPE.r,20);
    p.tube(0x2c78a6,[L/2-.2,0,0],[L/2+.1,0,0],PIPE.r+.065,PIPE.r+.065,20);
    p.tube(0x17354a,[L/2+.1,0,0],[L/2+.105,0,0],PIPE.r+.01,PIPE.r+.01,18);
    p.tube(white,[-L/2+.11,0,0],[-L/2+.17,0,0],PIPE.r+.006,PIPE.r+.006,20);        // the push-to-here line
    p.make(g);
    return g;
  });
  p.tube(0x2c6d95,[PIPE.to-.14,PIPE.y,PIPE.z],[PIPE.main+.14,PIPE.y,PIPE.z],PIPE.r+.08,PIPE.r+.08,20);
  for (const x of [PIPE.to-.12,PIPE.main+.12]) p.tube(steel,[x-.04,PIPE.y,PIPE.z],[x+.04,PIPE.y,PIPE.z],PIPE.r+.12,PIPE.r+.12,20);
  const coupling = p.make(parent);

  // Pale inside, so you can see what is in there.
  half(R-.012,H-.08,0xfffdf4,BASE+.05);
  for (const s of [-1,1]) p.box(0xe23a2c,[s*R,BASE+H/2,.012],[.085,H,.05]);
  p.box(0x8a1f1c,[0,BASE+.07,.012],[2*R+.05,.14,.05]);
  const lining = p.make(parent,'both',false);
  // Two fat little pumps, one blue and one orange, feeding one pipe up the middle.
  const inside = group(parent,0,BASE,0), out = PIPE.y-BASE;
  for (const [s,body,shade] of [[-1,0x2f7fd0,0x1d5a9c],[1,0xf0852d,0xb85a14]] as const) {
    const x = s*.55;
    for (const a of [0,2.1,4.2]) p.tube(dark,[x+Math.sin(a)*.24,.13,-.12+Math.cos(a)*.18],[x+Math.sin(a)*.16,.34,-.12+Math.cos(a)*.12],.045);
    p.tube(shade,[x,.3,-.12],[x,.44,-.12],.33,.35,22);
    p.tube(body,[x,.44,-.12],[x,.86,-.12],.35,.33,22);
    p.rock(body,[x,.86,-.12],[.33,.27,.33],0,true);
    p.ring(yellow,[x,1.16,-.12],.1,.028,[0,0,0]);
    p.tube(0xa9b8bb,[x,1.25,-.12],[x,H-.1,-.3],.014,.014,5);
    p.path(0x8fb7c2,[[x-s*.28,.52,-.2],[s*.16,.52,-.42],[s*.16,1.2,-.5],[0,1.5,-.52]],.085,12);
  }
  p.path(0x8fb7c2,[[0,1.45,-.52],[0,out,-.52],[R-.05,out,PIPE.z]],.12,14);
  p.tube(0x5d8793,[0,1.42,-.52],[0,1.6,-.52],.17,.17,14);
  // The flood alarm: two balls on one cord. When the top one floats, it rings.
  p.path(black,[[.8,H-.1,-.35],[.8,1.5,-.2]],.016,5);
  p.rock(0xff4f6d,[.8,3.05,-.2],[.13,.13,.13],0,true); p.rock(0xffd23f,[.8,1.5,-.2],[.13,.13,.13],0,true);
  p.make(inside);
  const lamps = [-1,1].map(s => {
    const m = new T.Mesh(new T.SphereGeometry(.1,14,10),new T.MeshBasicMaterial({color:0x335a52}));
    m.position.set(s*.55,.68,.24); inside.add(m); return m;
  });
  const waterG = new T.CylinderGeometry(R-.03,R-.03,1,36,1,false,Math.PI/2,Math.PI);
  const water = new T.Mesh(waterG,new T.MeshLambertMaterial({color:0x7f8f3c,transparent:true,opacity:.62,depthWrite:false,side:T.DoubleSide}));
  water.renderOrder = 2; inside.add(water);
  const duck = group(inside,.12,1,.1);
  p.rock(yellow,[0,.09,0],[.19,.12,.13],0,true); p.rock(yellow,[.13,.25,0],[.1,.1,.095],0,true);
  p.box(orange,[.25,.24,0],[.1,.045,.09]); p.rock(black,[.17,.28,.08],[.02,.025,.02],0,true); p.tri(yellow,[-.17,.13,.05],[-.17,.13,-.05],[-.29,.25,0]);
  p.make(duck,'both');
  // What comes down the sewer and goes out the pipe.
  const blob = new T.SphereGeometry(1,10,8);
  const flow = (n: number, colour: number, size: XYZ) => Array.from({length:n},() => {
    const m = new T.Mesh(blob,new T.MeshBasicMaterial({color:colour})); m.scale.set(...size); m.visible = false; parent.add(m); return m;
  });
  const incoming = flow(14,0x9db04a,[.34,.15,.05]), outgoing = flow(8,0x9ff0ff,[.16,.09,.09]);
  // The burp.
  const puffs = Array.from({length:7},(_,i) => {
    const m = new T.Mesh(blob,new T.MeshLambertMaterial({color:i%2 ? 0xc9e48a : 0xe4f3b4,transparent:true,opacity:.92})); m.visible = false; parent.add(m); return m;
  });
  return {lining,puffs,grout,lifts,stub,pipes,coupling,inside,lamps,water,duck,incoming,outgoing};
}
