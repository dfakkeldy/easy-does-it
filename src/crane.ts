import * as T from 'three';
import { STATION } from './sim.ts';
import { beacon, black, dark, glass, group, orange, Parts, red, rubber, shadow, span, steel, strut, TAU, white, yellow, type XYZ } from './art.ts';

// An ordinary boom truck, and a liner made up for this game.
const chrome = 0xbfcac7, gold = 0xffae16, light = 0xf6ecd2, teal = 0x177b82;
export const LINER = { body: 0xe23a2c, foot: 0x8a1f1c, rib: 0xf59a86, groove: 0x8a1f1c, seam: 0xea6552 };
export const CRANE = { x: -6.1, z: -5.3 };
const LIFT = .14;                 // The jacks take the weight, so the tires hang clear of the ground.
export const TIP = 12.1;           // Height of the boom tip.
export const HOOK = STATION.tall+1.95;   // Hook above the foot of the liner.
const R = STATION.liner, H = STATION.tall;
/** Four lifting lugs, evenly round the rim. */
const EYES: XYZ[] = [[-.71,H+.16,-.71],[.71,H+.16,-.71],[-.71,H+.16,.71],[.71,H+.16,.71]];

function wheel(p: Parts, x: number, z: number, size = .53) {
  const side = Math.sign(x);
  p.tube(rubber,[x-.18,size,z],[x+.18,size,z],size,size,18);
  p.tube(steel,[x,size,z],[x+side*.194,size,z],size*.585,size*.585,14);
  p.tube(chrome,[x+side*.2,size,z],[x+side*.245,size,z],size*.215);
  for (let i=0;i<8;i++) {
    const a = TAU*i/8;
    p.tube(light,[x+side*.2,size+.18*Math.cos(a),z+.18*Math.sin(a)],[x+side*.212,size+.18*Math.cos(a),z+.18*Math.sin(a)],.032,.032,5);
  }
}

function chassis(root: T.Group) {
  const p = new Parts(), colour = gold;
  p.box(black,[0,.81,.06],[1.73,.44,8.46]);
  p.box(colour,[0,1.18,-3.14],[2.31,.92,2.26]);
  p.box(colour,[0,2.11,-3.04],[2.39,1.68,2.12]);
  p.box(colour,[0,3.02,-3.03],[2.45,.19,2.24]);
  p.box(black,[0,2.42,-4.104],[2.29,.965,.105],[-.072,0,0]);
  p.box(glass,[0,2.42,-4.132],[2.19,.828,.09],[-.072,0,0]);
  p.box(black,[0,1.33,-4.283],[1.33,.88,.1]);
  for (let i=0;i<6;i++) p.box(chrome,[0,1.02+i*.127,-4.351],[1.29,.046,.035]);
  p.box(chrome,[0,.68,-4.27],[2.46,.36,.29]);
  p.box(steel,[0,.92,4.13],[2.4,.33,.25]);
  for (const side of [-1,1]) {
    for (const z of [-3.23,-1.66,2.05,3.4]) wheel(p,side*1.065,z);
    p.box(rubber,[side*1.017,1.12,2.7],[.55,.127,2.59]);
    p.box(colour,[side*1.01,1.16,-2.47],[.52,.145,2.92]);
    p.box(black,[side*1.192,2.442,-3.135],[.05,.944,1.595]);
    p.box(glass,[side*1.221,2.45,-3.135],[.022,.828,1.5]);
    p.box(black,[side*1.208,1.8,-2.57],[.045,.085,.245]);
    p.box(teal,[side*1.204,1.565,-3.051],[.04,.22,2.08]);
    p.box(white,[side*.874,1.08,-4.314],[.32,.18,.075]);
    p.tube(steel,[side*.97,.74,-.95],[side*.97,.74,.55],.321,.321,14);
    for (let i=0;i<9;i++) p.box(i%2 ? white : red,[side*1.16,1.279,-.89+i*.59],[.08,.08,.55]);
    p.box(red,[side*.91,.97,4.264],[.34,.15,.061]);
  }
  p.box(gold,[0,1.39,1.02],[2.53,.41,6.08]);
  for (const s of [-1,1]) for (let i=0;i<11;i++) p.box(i%2 ? black : yellow,[s*1.273,1.39,-1.47+i*.454],[.09,.265,.441]);
  p.tube(dark,[0,1.39,0],[0,1.93,0],1.079,1.083,22);
  // Outriggers out, jacks down, each foot on a wide pad.
  for (const side of [-1,1]) for (const z of [-2.13,2.96]) {
    p.box(dark,[side*1.155,1.28,z],[2.33,.301,.34]);
    p.box(gold,[side*1.104,1.29,z],[1.66,.34,.4]);
    const x = side*2.31;
    p.tube(gold,[x,.65,z],[x,1.85,z],.187);
    for (let j=0;j<3;j++) p.tube(black,[x,.84+j*.24,z],[x,.93+j*.24,z],.191);
    p.tube(chrome,[x,.13-LIFT,z],[x,1.05,z],.115);
    p.box(0xa87b4a,[x,.05-LIFT,z],[1.15,.1,1.15]);
    p.box(black,[x,.16-LIFT,z],[.62,.12,.62]);
  }
  p.make(root);
}

/** The liner stands with its foot at the group's origin. `barrel` alone gets sliced open once it is set. */
export function liner(parent: T.Object3D, cut: T.Plane) {
  const root = group(parent), p = new Parts();
  // A wide, short barrel with upright ribs, two hoops and a cream band, like the lighthouse.
  p.tube(LINER.body,[0,.03,0],[0,H,0],R,R,44,true);
  p.tube(0xfff1d2,[0,1.75,0],[0,2.65,0],R+.008,R+.008,44,true);
  for (let i=0;i<14;i++) {
    const a = (i+.5)*TAU/14;
    p.box(i%2 ? LINER.rib : LINER.seam,[Math.sin(a)*R,.88,Math.cos(a)*R],[.1,1.4,.06],[0,a,0]);
    p.box(i%2 ? LINER.rib : LINER.seam,[Math.sin(a)*R,3.5,Math.cos(a)*R],[.1,1.4,.06],[0,a,0]);
  }
  for (const y of [1.7,2.7]) p.ring(LINER.foot,[0,y,0],R+.01,.045,undefined,44);
  p.tube(LINER.foot,[0,0,0],[0,.16,0],R+.03,R+.03,44,true);
  p.ring(steel,[0,H,0],R,.05,undefined,44);
  const barrel = p.make(root);
  barrel.material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .8, side: T.DoubleSide, clippingPlanes: [cut] });
  // A flat lid with a round hatch, and a tall gooseneck vent. The vent gets the last word.
  p.tube(0xd7dedb,[0,H,0],[0,H+.1,0],R+.07,R+.03,44);
  p.tube(0x5f7a80,[.3,H+.1,.12],[.3,H+.17,.12],.46,.44,30);
  p.path(dark,[[.12,H+.17,.36],[.12,H+.24,.36],[.48,H+.24,.36],[.48,H+.17,.36]],.025,6);
  for (let i=0;i<10;i++) { const a = i*TAU/10; p.tube(steel,[Math.sin(a)*.98,H+.1,Math.cos(a)*.98],[Math.sin(a)*.98,H+.135,Math.cos(a)*.98],.04,.04,6); }
  for (const eye of EYES) p.ring(orange,eye,.1,.032,[0,0,0]);
  p.path(0x3f8f86,[[-.66,H+.05,.1],[-.66,H+1.2,.1],[-.7,H+1.4,.11],[-.86,H+1.52,.13],[-1.03,H+1.44,.15],[-1.08,H+1.24,.15]],.115,12);
  p.tube(0x2f6f68,[-.66,H+.1,.1],[-.66,H+.2,.1],.19,.17,14);
  p.make(root);
  return root;
}

export interface CranePose { tip: number; hook: XYZ; slings: boolean; pipe: XYZ[] | null }
export function boomTruck(parent: T.Object3D, load: T.Group) {
  const truck = group(parent,CRANE.x,LIFT,CRANE.z);
  truck.rotation.y = Math.PI/2;
  chassis(truck);
  shadow(parent,[CRANE.x,.03,CRANE.z],12.5,4.2,.5);
  const lamps = [-.9,.9].map(x => beacon(truck,[x,3.2,-2.7]));
  const platform = group(parent,CRANE.x,0,CRANE.z), p = new Parts();
  p.box(gold,[0,2.09,0],[2.49,.56,2.03]);
  p.box(dark,[-1.35,2.365,0],[.76,.99,2.31]);
  p.box(gold,[-1.35,2.925,0],[.72,.13,2.28]);
  for (const i of [-2,-1,0,1,2]) p.box(black,[-1.743,2.35,i*.39],[.04,.66,.18],[.39,0,0]);
  p.box(gold,[.5,2.59,.812],[1.9,.765,.91]);
  p.box(glass,[.61,3.385,.812],[1.51,1.2,.84]);
  p.box(gold,[.59,3.99,.812],[1.65,.11,.98]);
  for (const x of [-.18,.62,1.35]) p.box(black,[x,3.39,1.24],[.054,1.21,.054]);
  p.tube(black,[0,2.42,-.48],[0,2.42,.48],.415);
  p.make(platform);
  const boom = group(platform,0,2.42,0);
  for (const [i,length] of [4.85,3.5,3.2,2.25].entries()) {
    const off = [0,4.72,8.1,11.05][i], h = .79-.13*i;
    p.box(i%2 ? dark : gold,[off+length*.5,0,0],[length,h,h*.895]);
    p.box(black,[off+length-.165,0,0],[.24,h+.1,h]);
    p.box(white,[off+length-.34,0,0],[.081,h+.03,h*.95]);
  }
  p.box(black,[13.24,0,0],[.41,.63,.51]);
  p.tube(yellow,[13.27,0,-.29],[13.27,0,.29],.253);
  p.make(boom);
  const ram = strut(platform,.146,dark), piston = strut(platform,.098,chrome);
  const cables = [-.09,.09].map(() => strut(parent,.028,black,6));
  const hook = group(parent);
  p.box(yellow,[0,.38,0],[.4,.48,.34]);
  for (let i=0;i<3;i++) p.box(black,[0,.223+i*.146,0],[.42,.069,.36]);
  p.ring(dark,[0,.03,0],.14,.05,[0,0,0]);
  p.make(hook);
  const slings = EYES.map(() => strut(parent,.04,orange,6));
  const pipeSlings = [0,1].map(() => strut(parent,.035,orange,6));
  const at = new T.Vector3();
  return (time: number, s: CranePose) => {
    lamps.forEach((m,i) => { m.material.emissiveIntensity = .5+1.6*Math.max(0,Math.sin(3.2*time+i*Math.PI)); });
    const dx = s.tip-CRANE.x, dz = -CRANE.z, reach = Math.hypot(dx,dz), rise = TIP-2.42;
    platform.rotation.y = Math.atan2(-dz,dx);
    boom.rotation.z = Math.atan2(rise,reach);
    boom.scale.x = Math.hypot(reach,rise)/13.27;
    const knee: XYZ = [reach*.23+.46,2.42+rise*.178,0];
    span(ram,[1.11,2.18,0],knee); span(piston,knee,[reach*.34,2.42+rise*.34,0]);
    hook.position.set(...s.hook);
    cables.forEach((c,i) => { const o = i ? .09 : -.09; span(c,[s.tip+o,TIP,0],[s.hook[0]+o,s.hook[1]+.6,s.hook[2]]); });
    slings.forEach((line,i) => {
      line.visible = s.slings;
      if (!s.slings) return;
      at.set(...EYES[i]).applyQuaternion(load.quaternion).add(load.position);
      span(line,[at.x,at.y,at.z],s.hook);
    });
    pipeSlings.forEach((line,i) => {
      line.visible = !!s.pipe;
      if (s.pipe) span(line,s.pipe[i],s.hook);
    });
  };
}
