import * as T from 'three';
import { shadow, span, strut, type XYZ } from './art.ts';
import { boomTruck, HOOK, liner } from './crane.ts';
import { ground, HUT, INLET, PIPE, POURS, RAIL, WELL, works } from './ground.ts';
import { gull, person, type Person } from './people.ts';
import { clamp, FLOOR, JOINTS, type Sim } from './sim.ts';
import type { EventName, Signal } from './types.ts';
import { village } from './village.ts';

const mix = T.MathUtils.lerp;
const ease = (t: number) => { t = clamp(t,0,1); return t*t*(3-2*t); };
/** Pixels of the screen that the words and the buttons cover. */
export interface Layout { w: number; h: number; top: number; bottom: number; face: HTMLCanvasElement | null; faceSize: number }
type Shot = { x: number; y: number; h: number; w: number };
type Speaker = 'signaller' | 'pipelayer' | 'electrician';

const sky = (parent: T.Object3D) => {
  const g = new T.SphereGeometry(230,24,16), pos = g.getAttribute('position'), c = new Float32Array(pos.count*3);
  const low = new T.Color(0xf4f3d8), mid = new T.Color(0x9fdcf2), high = new T.Color(0x3fa6e0), out = new T.Color();
  for (let i=0;i<pos.count;i++) {
    const h = pos.getY(i)/230;
    if (h<.13) out.copy(low).lerp(mid,clamp(h/.13,0,1)); else out.copy(mid).lerp(high,clamp((h-.13)/.5,0,1));
    out.toArray(c,i*3);
  }
  g.setAttribute('color',new T.BufferAttribute(c,3));
  const m = new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,fog:false,depthWrite:false}));
  m.renderOrder = -1; parent.add(m);
};
const light = (scene: T.Scene, shadows: boolean) => {
  scene.add(new T.HemisphereLight(0xf2fbff,0xcaa877,1.75));
  const sun = new T.DirectionalLight(0xfff0d2,2.5);
  sun.position.set(-13,24,20); sun.target.position.set(1,0,-3);
  if (shadows) {
    sun.castShadow = true; sun.shadow.mapSize.set(2048,2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
    const c = sun.shadow.camera; c.left = -19; c.right = 19; c.top = 16; c.bottom = -15; c.near = 1; c.far = 80;
  }
  scene.add(sun,sun.target);
};

export class World {
  readonly renderer: T.WebGLRenderer;
  private scene = new T.Scene();
  private cam = new T.PerspectiveCamera(28,16/9,1,420);
  private faces = new T.Scene();
  private faceCam = new T.PerspectiveCamera(24,1,.1,20);
  private cut = new T.Plane(new T.Vector3(0,0,-1),1);
  private load: T.Group;
  private crane: ReturnType<typeof boomTruck>;
  private works: ReturnType<typeof works>;
  private town: ReturnType<typeof village>;
  private bird: ReturnType<typeof gull>;
  private faceInk: CanvasRenderingContext2D | null = null;
  private crew: Record<Speaker,Person>;
  private heads: Record<Speaker,Person>;
  private helper: Person;
  private signs: T.Mesh[];
  private rope: T.Mesh[] = [];
  private dots: T.Mesh[] = [];
  private ring: T.Mesh;
  private guide: T.Mesh;
  private wind: T.Mesh[] = [];
  private chips: { m: T.Mesh; v: T.Vector3; life: number }[] = [];
  private loadShadow: T.Mesh;
  private view: Shot = {x:0,y:2.6,h:18,w:15};
  private tip = 0; private hookY = 0;
  private startle = 0; private shake = 0; private open = 0; private cheer = 0;
  private lastAct = ''; private chip = 0; private tall = false;
  scale = 1;                 // Pixel ratio in use; main.ts lowers it on slow computers.
  calm = false;
  draws = 0; triangles = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    const r = this.renderer;
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.localClippingEnabled = true; r.autoClear = false; r.info.autoReset = false;
    this.scene.fog = new T.Fog(0xcfe9ee,60,250);
    light(this.scene,true); light(this.faces,false); sky(this.scene);
    this.signs = ground(this.scene);
    this.works = works(this.scene);
    this.town = village(this.scene);
    this.load = liner(this.scene,this.cut);
    this.crane = boomTruck(this.scene,this.load);
    this.bird = gull(this.scene);
    this.crew = {signaller:person(this.scene,'signaller'),pipelayer:person(this.scene,'pipelayer'),electrician:person(this.scene,'electrician')};
    this.heads = {signaller:person(this.faces,'signaller'),pipelayer:person(this.faces,'pipelayer'),electrician:person(this.faces,'electrician')};
    // A guide rope keeps the liner from spinning, held from well outside the swing.
    this.helper = person(this.scene,'helper'); this.helper.group.position.set(5.1,0,-3.4); this.helper.group.rotation.y = -.7;
    for (let i=0;i<5;i++) this.rope.push(strut(this.scene,.03,0xffe27a,5));
    this.loadShadow = shadow(this.scene,[0,.04,0],3.2,3.2,.42);

    // Where the load will go: a dotted line down to the floor, and a ring on the hole.
    const cube = new T.BoxGeometry(.11,.2,.02);
    const dotted = new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthTest:false});
    for (let i=0;i<20;i++) { const m = new T.Mesh(cube,dotted); m.renderOrder = 5; this.scene.add(m); this.dots.push(m); }
    this.ring = new T.Mesh(new T.TorusGeometry(WELL-.06,.06,8,48),new T.MeshBasicMaterial({color:0xffffff,transparent:true,depthTest:false,opacity:.9}));
    this.ring.rotation.x = Math.PI/2; this.ring.position.y = .06; this.ring.renderOrder = 5; this.scene.add(this.ring);
    this.guide = new T.Mesh(new T.BoxGeometry(PIPE.main-PIPE.from+.3,.045,.01),new T.MeshBasicMaterial({color:0x58ff9a,transparent:true,opacity:.85,depthTest:false}));
    const edge = new T.Mesh(new T.BoxGeometry(PIPE.main-PIPE.from+.34,.1,.01),new T.MeshBasicMaterial({color:0x12303f,transparent:true,opacity:.9,depthTest:false}));
    edge.position.z = -.01; edge.renderOrder = 4; this.guide.add(edge);
    this.guide.position.set((PIPE.main+PIPE.from)/2,PIPE.y,.02); this.guide.renderOrder = 5; this.scene.add(this.guide);
    const streak = new T.PlaneGeometry(2.6,.05), air = new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.75,depthWrite:false});
    for (let i=0;i<9;i++) { const m = new T.Mesh(streak,air); m.visible = false; this.scene.add(m); this.wind.push(m); }
    const bit = new T.TetrahedronGeometry(.13), colours = [0xffd34d,0xffffff,0xff6a4d].map(c => new T.MeshBasicMaterial({color:c}));
    for (let i=0;i<18;i++) { const m = new T.Mesh(bit,colours[i%3]); m.visible = false; this.scene.add(m); this.chips.push({m,v:new T.Vector3(),life:0}); }
  }

  event(name: EventName, s: Sim) {
    if (name==='bonk' || name==='touchdown-hard') { this.startle = 1; this.shake = .5; this.burst(Math.sign(s.crane.x || 1)*WELL,name==='bonk' ? .1 : FLOOR+.1,9); }
    if (name==='scrape') { this.startle = Math.max(this.startle,.6); this.shake = .18; this.burst(Math.sign(s.crane.x)*WELL,Math.max(FLOOR+.4,s.crane.y+.6),6); }
    if (name==='ranstop' || name==='gust' || name==='flush') this.startle = 1;
    if (name==='jam') this.shake = .16;
    if (name==='touchdown-firm') this.shake = .2;
    if (name==='joined') this.burst(PIPE.from+(s.pipes.n-1)*PIPE.each,PIPE.y+.2,4);
  }
  private burst(x: number, y: number, n: number) {
    for (let i=0;i<n;i++) {
      const c = this.chips[this.chip = (this.chip+1)%this.chips.length], a = i*2.4+this.chip;
      c.m.position.set(x,y,.35); c.v.set(Math.cos(a)*2.1,2.4+Math.abs(Math.sin(a*1.7))*2.2,.6); c.life = .8; c.m.visible = true;
    }
  }

  private shot(s: Sim): Shot {
    const k = s.crane, wide: Shot = {x:.4,y:1.6,h:13.6,w:11.5};
    switch (s.act) {
      case 'crane': case 'attract': {
        if (s.act==='attract') return {x:.4,y:1.3,h:12.2,w:11.5};
        if (!k.inHole) { const f = ease((2.4-k.y)/2); return {x:mix(-.2,0,f),y:mix(1.6,-.3,f),h:mix(13.6,10.2,f),w:mix(8.5,6,f)}; }
        const f = ease(k.y/FLOOR);
        return {x:0,y:mix(-.75,-2.35,f),h:mix(9.6,6.5,f),w:5.4};
      }
      case 'grout': return s.t<2.2 ? {x:0,y:-1.0,h:9.2,w:5.4} : {x:0,y:-1.9,h:6.8,w:5.4};
      case 'pipe': { const x = 2.6+s.pipes.n*1.3; return {x:Math.min(x,5.6),y:-.5,h:4.2,w:5.6}; }
      case 'electric': return {x:this.tall ? HUT.x+.4 : HUT.x-3.9,y:.95,h:4.4,w:4.6};     // The hut stands beside the panel it belongs to.
      case 'flush': {
        const f = s.flushAt;
        if (f<0) return {x:.3,y:-.8,h:9.4,w:6};
        if (f<2.6) return {x:0,y:1.2,h:13.4,w:11};
        if (f<7.7) return {x:.4,y:-1.2,h:8.6,w:7};
        if (f<10) return {x:-.3,y:1.0,h:3.2,w:3.6};
        return wide;
      }
      default: return {x:0,y:1.5,h:15,w:12};
    }
  }

  draw(s: Sim, dt: number, layout: Layout, speaker: Speaker | null) {
    this.tall = layout.h>layout.w;
    const time = s.clock, k = s.crane, p = s.pipes, w = this.works, r = this.renderer;
    const fresh = s.act!==this.lastAct; const from = this.lastAct; this.lastAct = s.act;
    const slide = (rate: number) => 1-Math.exp(-rate*dt);
    const lifting = s.act==='crane' || s.act==='attract';

    // --- liner, hook and boom
    const roll = lifting ? clamp(k.sway*(k.inHole ? .05 : .13),-.14,.14) : 0;
    this.load.position.set(lifting ? k.x : 0,lifting ? k.y : FLOOR,0);
    this.load.rotation.set(0,lifting && !k.inHole ? .05*Math.sin(time*.7) : 0,roll);
    const attached = lifting || (s.act==='grout' && s.t<.5);
    let hook: XYZ, pipeHold: XYZ[] | null = null;
    const joint = Math.min(p.rest>0 ? Math.max(0,p.n-1) : p.n,JOINTS-1), current = PIPE.from+PIPE.each*(joint+.5);
    const dropping = s.act==='pipe' && p.rest<=0;
    const px = current+(1-ease(p.push))*.42, py = PIPE.y+(1-ease(p.drop))*3.1;
    if (attached) {
      this.tip = k.tip;
      hook = [k.x-Math.sin(roll)*HOOK,this.load.position.y+Math.cos(roll)*HOOK,0];
      this.hookY = hook[1];
    } else {
      const fresh = dropping && s.card<=0 && p.drop<.06;     // The next pipe arrives already hanging straight.
      const goal = s.act==='pipe' && s.card<=0 ? [px,py+1.5] : s.act==='grout' ? [this.tip,Math.min(8.4,HOOK+FLOOR+.4+Math.max(0,s.t-.9)*3)] : [-3.2,8.8];
      if (fresh) { this.tip = goal[0]; this.hookY = goal[1]; }
      this.tip += (goal[0]-this.tip)*slide(dropping ? 9 : 2); this.hookY += (goal[1]-this.hookY)*slide(dropping ? 9 : 3);
      hook = [this.tip,this.hookY,s.act==='pipe' ? PIPE.z*slide(1e9) : 0];
    }
    const tilt = p.tilt*Math.PI/180+(p.jam>0 ? .05*Math.sin(p.jam*60) : 0);
    w.pipes.forEach((g,i) => {
      const x = PIPE.from+PIPE.each*(i+.5), done = s.act!=='pipe' ? s.act==='electric' || s.act==='flush' || s.act==='score' : i<p.n;
      g.visible = done || (s.act==='pipe' && i===p.n && s.card<=0 && p.rest<=0);
      g.position.set(done ? x : px,done ? PIPE.y : py,PIPE.z);
      g.rotation.z = done ? 0 : tilt;
      if (!done && g.visible && !attached) {
        const c = Math.cos(tilt)*.55, d = Math.sin(tilt)*.55;
        pipeHold = [[px-c,py-d+PIPE.r,PIPE.z],[px+c,py+d+PIPE.r,PIPE.z]];
      }
    });
    w.stub.visible = !lifting && !(s.act==='grout' && s.t<5.4);
    w.coupling.visible = p.n>=JOINTS;
    this.crane(time,{tip:this.tip,hook,slings:attached,pipe:pipeHold});
    this.guide.visible = s.act==='pipe' && s.card<=0 && p.n<JOINTS;
    this.guide.position.z = .02;

    // --- slicing the liner open once it is down
    const openGoal = lifting || (s.act==='grout' && s.t<1.2) ? 0 : 1;
    this.open = lifting ? 0 : Math.min(openGoal,this.open+dt/1.1);
    this.cut.constant = mix(1.3,0,ease(this.open));     // Starts clear of the barrel, then slides back to its middle.
    w.inside.visible = this.open>0;

    // --- grout, water, pumps
    const layer = s.grout*POURS, filled = (Math.floor(layer)+ease((layer%1)*1.6))/POURS;
    w.grout.visible = w.lifts.visible = s.grout>0 && !lifting;
    w.grout.scale.y = Math.max(.001,Math.min(1,filled)*(-FLOOR-.06));
    w.lifts.visible = s.grout>=1;
    const deep = .22+s.water*3.7;
    w.water.scale.y = deep; w.water.position.y = deep/2+.06;
    w.duck.position.y = deep+.02+.03*Math.sin(time*2.1); w.duck.rotation.set(0,.5*Math.sin(time*.6),.09*Math.sin(time*2.6));
    w.lamps.forEach((m,i) => { const on = s.pump===i+1; (m.material as T.MeshBasicMaterial).color.setHex(on ? 0x7dffb0 : 0x335a52); m.scale.setScalar(on ? 1.5+.3*Math.sin(time*14) : 1); });
    const f = s.flushAt;
    w.lining.visible = this.open>.45;
    w.puffs.forEach((m,i) => {
      const u = (f-8.1-i*.09)/1.5; m.visible = u>0 && u<1;
      if (m.visible) { m.position.set(-1.15-u*(.25+.22*(i%3)),1.3+u*(1.0+.3*i),.4+.1*(i%2)); m.scale.setScalar((.1+.34*Math.sqrt(u))*(1-u*u*u)); }
    });
    w.incoming.forEach((m,i) => {
      const on = f>=0 && f<6.2, u = ((time*.75+i/14)%1);
      m.visible = on && f>u*.9; m.position.set(mix(-13,-1.35,u),INLET-.06+.05*Math.sin(i*3+time*9),.03);
    });
    w.outgoing.forEach((m,i) => {
      const u = (time*.8+i/8)%1; m.visible = s.pump>0;
      m.position.set(mix(1.5,12,u),PIPE.y,u<.55 ? PIPE.z+PIPE.r+.02 : .04); m.visible &&= m.position.x<7.5;
    });

    // --- helpers on screen
    const aim = lifting && !k.down, col = (k.inHole ? k.centred : k.ready) ? 0x3dff8f : 0xffffff;
    for (const [i,m] of this.dots.entries()) {
      const y = k.y-.35-i*.42-((time*.7)%1)*0;
      m.visible = aim && y>FLOOR+.1; m.position.set(k.x,y,.9);
    }
    (this.dots[0].material as T.MeshBasicMaterial).color.setHex(col);
    this.ring.visible = aim && !k.inHole; (this.ring.material as T.MeshBasicMaterial).color.setHex(col);
    this.ring.scale.setScalar(k.ready ? 1 : 1+.05*Math.sin(time*5));
    this.loadShadow.visible = lifting && k.y>.2; this.loadShadow.position.x = k.x;
    const gust = Math.abs(k.gust);
    this.wind.forEach((m,i) => {
      m.visible = lifting && gust>.15;
      const u = (time*1.3+i*.37)%1, d = Math.sign(k.gust)||1;
      m.position.set(d*mix(-9,9,u),.6+(i*1.31)%3.4,.7+(i%3)*.3); m.scale.x = Math.sin(u*Math.PI)*gust;
    });
    for (const c of this.chips) if (c.life>0) {
      c.life -= dt; c.v.y -= 9*dt; c.m.position.addScaledVector(c.v,dt); c.m.rotation.x += dt*9; c.m.rotation.y += dt*7;
      c.m.visible = c.life>0; c.m.scale.setScalar(clamp(c.life*2,0,1));
    }

    // --- people, bird, town
    const sig = s.signal, happy = s.act==='score' || f>9 || (s.act==='grout') ? 1 : 0;
    const done: Signal = happy ? 'thumbs' : 'none';
    this.crew.signaller.pose(time,sig,sig==='stop' ? -1 : happy);
    const pl = this.crew.pipelayer.group, el = this.crew.electrician.group;
    const working = s.act==='pipe';
    // While pipes are swinging in, everyone but the pipe layer stands well back.
    this.crew.signaller.group.position.set(working ? 3.5 : 3.6,0,working ? -5.2 : -2.6);
    // The rope hand stands behind the well, so the rope never crosses the signaller.
    const roping = lifting || s.act==='grout';
    this.helper.group.position.set(working ? 5.05 : roping ? 1.4 : 5.1,0,working ? -5.4 : roping ? -4.2 : -3.4);
    this.helper.group.rotation.y = roping ? -.35 : -.7;
    for (const m of this.signs) m.visible = s.act==='flush' && f<7.7;
    pl.position.set(working ? 9.0 : 6.5,0,working ? -1.0 : -2.7); pl.rotation.y = working ? -.75 : -.15;
    const wiring = s.act==='electric' || (s.act==='flush' && f<0);
    el.position.set(wiring ? HUT.x+1.35 : 8.0,0,wiring ? HUT.z+.9 : working ? -5.0 : -3.4); el.rotation.y = wiring ? -.5 : -.25;
    this.crew.pipelayer.pose(time+3,done,happy); this.crew.electrician.pose(time+5,done,happy);
    const piping = dropping && s.card<=0 && p.n<JOINTS, roped = piping || (lifting && k.y>.35);
    this.helper.pose(time+7,happy ? 'thumbs' : 'none',happy);
    // The guide rope is on whatever is hanging: the liner's foot, or the far end of the pipe.
    let a: XYZ = piping ? [px+Math.cos(tilt)*PIPE.each/2,py+Math.sin(tilt)*PIPE.each/2,PIPE.z] : [k.x+1.05,this.load.position.y+.7,0];
    const hand: XYZ = piping ? [8.75,1.0,-.85] : [1.3,.8,-3.95], foot = a;
    this.rope.forEach((part,i) => {
      part.visible = roped; if (!roped) return;
      const u = (i+1)/this.rope.length, b: XYZ = [mix(foot[0],hand[0],u),mix(foot[1],hand[1],u)-1.1*4*u*(1-u)*.35,mix(foot[2],hand[2],u)];
      span(part,a,b); a = b;
    });
    // The gull watches from the edge of the trench, then claims the new station as its own.
    const perched = !lifting && !(s.act==='grout' && s.t<1.4);
    this.bird.group.position.set(perched ? .3 : 2.5,perched ? .38 : 1.1,perched ? .1 : RAIL);
    this.bird.group.scale.setScalar(1.25); this.bird.group.rotation.y = perched ? 0 : -.35;
    this.startle *= Math.exp(-1.7*dt); this.shake *= Math.exp(-7*dt);
    const hatOff = f>8.1 ? f-8.1 : -1;
    this.bird.pose(time,{startled:clamp(this.startle,0,1),flap:clamp(this.startle*1.3-.3,0,1)+(hatOff>=0 && hatOff<1.4 ? 1-hatOff/1.4 : 0),hat:s.act==='score' ? 9 : hatOff,look:Math.sin(time*.45)});
    this.cheer += ((f>8.6 || s.act==='score' ? 1 : k.down && lifting && s.act==='crane' ? .7 : 0)-this.cheer)*slide(3);
    this.town(time,{cheer:this.cheer,flush:s.act==='flush' ? f : -1});

    // --- camera
    const goal = this.shot(s), quick = fresh && (from==='' || (s.act==='attract')) ? 1 : slide(s.act==='flush' ? 3.2 : this.calm ? 6 : 2.4);
    for (const key of ['x','y','h','w'] as const) this.view[key] += (goal[key]-this.view[key])*quick;
    const {w:W,h:H} = layout, clear = Math.max(80,H-layout.top-layout.bottom), v = this.view, tan = Math.tan(this.cam.fov*Math.PI/360);
    const metresHigh = Math.max(v.h*H/clear,v.w*H/W), dist = metresHigh/(2*tan), perPixel = metresHigh/H;
    const cy = v.y+(layout.top-layout.bottom)/2*perPixel, jolt = this.calm ? 0 : this.shake*.14;
    this.cam.aspect = W/H; this.cam.updateProjectionMatrix();
    this.cam.position.set(v.x+dist*.06+jolt*Math.sin(time*71),cy+dist*.115+jolt*Math.cos(time*83),dist);
    this.cam.lookAt(v.x+jolt*Math.sin(time*71),cy,0);

    r.info.reset();
    if (layout.face && speaker) {
      // The speaker's face is drawn first in a corner, then copied into its round frame.
      const size = layout.faceSize;
      for (const key of Object.keys(this.heads) as Speaker[]) { const h = this.heads[key]; h.group.visible = key===speaker; }
      const sg: Signal = speaker==='signaller' ? sig : done, h = this.heads[speaker];
      h.pose(time+(speaker==='signaller' ? 0 : speaker==='pipelayer' ? 3 : 5),sg,sig==='stop' && speaker==='signaller' ? -1 : happy || .3);
      this.faceCam.position.set(0,1.32,4.9); this.faceCam.lookAt(0,1.13,0);
      r.setScissorTest(true); r.setScissor(0,H-size,size,size); r.setViewport(0,H-size,size,size);
      r.setClearColor(0x8fd3ef,1); r.clear(); r.render(this.faces,this.faceCam); r.setScissorTest(false);
      const px = Math.round(size*this.scale);
      if (layout.face.width!==px) { layout.face.width = layout.face.height = px; this.faceInk = null; }
      this.faceInk ??= layout.face.getContext('2d');
      this.faceInk?.drawImage(r.domElement,0,0,px,px,0,0,px,px);
    }
    r.setViewport(0,0,W,H); r.clear(); r.render(this.scene,this.cam);
    this.draws = r.info.render.calls; this.triangles = r.info.render.triangles;
  }
  resize(w: number, h: number) { this.renderer.setPixelRatio(this.scale); this.renderer.setSize(w,h,false); }
  /** Compile everything while START is showing, so nothing stutters later. */
  warm() {
    const hidden: T.Object3D[] = [];
    this.scene.traverse(o => { if (!o.visible) { o.visible = true; hidden.push(o); } });
    this.renderer.compile(this.scene,this.cam); this.renderer.compile(this.faces,this.faceCam);
    for (const o of hidden) o.visible = false;
  }
}
