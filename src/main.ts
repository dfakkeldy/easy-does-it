import { Controls } from './input.ts';
import { World } from './scene.ts';
import { pilot, Sim, type Rules } from './sim.ts';
import { renderTrack, Sound } from './sound.ts';
import type { EventName, Input } from './types.ts';
import { Hud } from './ui.ts';

const query = new URLSearchParams(location.search);
const cap = +(query.get('fps') ?? 0);       // ?fps=30 is easier on a shared or battery-powered computer.
const manual = query.has('manual');          // Tests move time themselves.
const stage = document.getElementById('stage')!, canvas = document.getElementById('view') as HTMLCanvasElement;
const store = {
  get(k: string) { try { return localStorage.getItem('booth-' + k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem('booth-' + k, v); } catch { /* No storage. The game does not need it. */ } },
};
/** Start again from a clean page, but never in a tight loop. */
let going = false;
function restart(why: string) {
  if (going) return;
  going = true;
  // A page less than 20 seconds old waits out the difference. This needs no clock and no storage.
  setTimeout(() => { store.set('why', why); location.reload(); }, Math.max(0, 20_000 - performance.now()));
}

const rules: Partial<Rules> = {};
const sim = new Sim(rules), hud = new Hud(stage), controls = new Controls(stage, sim, +(query.get('board') ?? 0), query.has('window')), sound = new Sound();
const today = () => new Date().toDateString();
let day = today();
if (store.get('day') === today()) sim.best = +(store.get('best') ?? 0) || 0;
sound.muted = store.get('muted') === '1' || query.has('mute');

let world: World;
try { world = new World(canvas); } catch (e) {
  stage.innerHTML = '<div id="broken"><b>This computer can’t draw the game.</b><span>It needs an up-to-date web browser with WebGL 2 switched on.</span></div>';
  setTimeout(() => location.reload(), 30_000);     // Often it is only the graphics card waking up. Keep trying.
  throw e;
}
const sharp = Math.min(devicePixelRatio || 1, 2);
let target = sharp, adapt = true, cuts = 0, cutAt = 0, firstSlow = 0, warming = true;
const pixels = () => {
  // About two million pixels is plenty at arm's length and keeps an ordinary laptop smooth.
  const cap = Math.sqrt(2_400_000/Math.max(1, innerWidth*innerHeight));
  world.scale = Math.min(target, Math.max(.5, cap));
  hud.resize(); world.resize(innerWidth, innerHeight);
};
pixels();
addEventListener('resize', pixels);

const full = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); };
let wantsFull = false;
controls.onRelease = () => { sound.unlock(); if (wantsFull) { wantsFull = false; full(); } };
controls.onPress = gesture => {
  sound.unlock();
  if (!sim.playing && gesture && !query.has('window') && !manual) { wantsFull = true; full(); }
  // Clear what the last player left held down now, not a frame later, or it would eat this player's first move.
  if (!sim.playing) controls.drop();
  sim.press();
};
controls.onStaff = key => {
  if (key === 'mute') { sound.muted = !sound.muted; store.set('muted', sound.muted ? '1' : '0'); }
  if (key === 'reset') sim.reset();
  if (key === 'full') { if (document.fullscreenElement) void document.exitFullscreen(); else full(); }
};

// ---------------------------------------------------------------- one frame
const beds: [number, number, number, number, number, number, string][] = [];
const log: { t: number; name: EventName; data?: number }[] = [];
const speaker = () => sim.act === 'pipe' ? 'pipelayer' as const : sim.act === 'electric' || sim.act === 'flush' ? 'electrician' as const : 'signaller' as const;
const STEP = 1/60;
let owed = 0;
function simulate(dt: number, input: Input) {
  owed = Math.min(owed + dt, .12);
  while (owed >= STEP - 1e-6) {
    sim.step(STEP, input); owed -= STEP;
    for (const e of sim.events) {
      world.event(e.name, sim); sound.play(e.name, e.data);
      if (manual) log.push({ t: sim.clock, name: e.name, data: e.data });
      if (e.name === 'reset' && sim.act === 'attract') controls.drop();
      if (e.name === 'score') { store.set('best', String(sim.best)); day = today(); store.set('day', day); }
    }
    sim.events.length = 0;
  }
}
const bed = { winch: 0, slew: 0, wind: 0, pump: 0 as 0 | 1 | 2, water: 0, act: sim.act };
function present(dt: number) {
  hud.update(sim, controls, dt, sound.muted);
  world.draw(sim, dt, hud.layout, sim.playing ? speaker() : null);
  const k = sim.crane, live = sim.act === 'crane';
  bed.winch = live ? Math.min(1, Math.abs(k.vy)/.7) : 0; bed.slew = live ? Math.min(1, Math.abs(k.tipV)) : 0;
  bed.wind = live ? Math.abs(k.gust) : 0; bed.pump = sim.pump; bed.water = sim.act === 'flush' && sim.flushAt >= 0 && sim.flushAt < 8 ? 1 : 0; bed.act = sim.act;
  sound.bed(bed);
}

let before = 0, frames = 0, spent = 0, drawn = 0, seen = -1, stalls = 0;
const opened = performance.now();
const pace: number[] = [];
function frame(now: number) {
  requestAnimationFrame(frame);
  drawn++;
  if (cap && before && now - before < 1000/cap - 4) return;
  const dt = before ? Math.min((now - before)/1000, .25) : STEP;
  before = now;
  if (manual) return;
  try { simulate(dt, controls.read()); present(Math.min(dt, .05)); } catch (e) { console.error(e); restart('error: ' + e); }
  // Slow computer? Draw fewer pixels rather than fewer frames.
  frames++; spent += dt;
  if (spent >= 3 && warming) { warming = false; frames = spent = 0; }     // The first few seconds are always slow.
  if (spent >= 3) {
    const ms = spent/frames*1000;
    pace.push(+ms.toFixed(1)); if (pace.length > 40) pace.shift();
    const slow = ms > Math.max(21, cap ? 1200/cap : 0);
    if (slow && adapt && world.scale > .55 && !document.hidden) {
      // If two cuts bought nothing, the screen itself is slow. Put the sharpness back and leave it.
      if (cuts === 0) firstSlow = ms;
      if (cuts >= 2 && ms > firstSlow*.92) { adapt = false; target = sharp; } else { target = world.scale*.82; cuts++; cutAt = now; }
      pixels();
    } else if (cuts && adapt && sim.act === 'attract' && now - cutAt > 600_000) { cuts = 0; target = sharp; pixels(); }   // Try again ten minutes later.
    frames = spent = 0;
  }
}

canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => restart('graphics reset'), 800); });
addEventListener('error', e => restart('error: ' + e.message));
setInterval(() => {
  // Frozen means six checks in a row with not one frame between them. A computer that is only busy still manages a few.
  stalls = document.hidden || manual || drawn !== seen ? 0 : stalls + 1;
  seen = drawn;
  if (stalls >= 6) restart('stopped drawing');
  // Twice a day, when nobody is playing, start from a clean page.
  if (performance.now() - opened > 12*3600e3 && sim.act === 'attract' && sim.t > 60) restart('daily refresh');
  if (sim.act === 'attract' && day !== today()) { day = today(); sim.best = 0; }
}, 5000);

// A booth is not a web page: no menus, no selecting, no zooming, and the screen stays awake.
for (const type of ['contextmenu', 'selectstart', 'dragstart', 'gesturestart', 'dblclick']) addEventListener(type, e => e.preventDefault());
addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
addEventListener('touchmove', e => e.preventDefault(), { passive: false });
let still = 0;
const awake = () => { document.body.classList.remove('nocursor'); clearTimeout(still); still = window.setTimeout(() => document.body.classList.add('nocursor'), 3500); };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse') awake(); }); awake();
const wake = () => { if (!document.hidden) void (navigator as Navigator & { wakeLock?: { request(k: string): Promise<unknown> } }).wakeLock?.request('screen').catch(() => {}); };
document.addEventListener('visibilitychange', wake); wake();
world.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const booth = {
  sim, world, sound, log, beds, controls, renderTrack,
  /** Move time by hand: the tests, the cold players and the video all use this. */
  advance(seconds: number, input?: Input | 'pilot') {
    for (let t = 0; t < seconds - 1e-6; t += STEP) {
      const c = input === 'pilot' ? pilot(sim) : input ?? controls.read();
      if (input) { controls.down.left = c.side < -.2; controls.down.right = c.side > .2; controls.down.main = c.main > .2; }
      simulate(STEP, c);
      if (manual) beds.push([sim.clock, bed.winch, bed.slew, bed.wind, bed.pump, bed.water, sim.act]);
    }
    present(Math.min(seconds, .05));
    return booth.state();
  },
  state: () => ({ act: sim.act, prompt: sim.prompt, played: +sim.played.toFixed(2), t: +sim.t.toFixed(2), x: +sim.crane.x.toFixed(3), y: +sim.crane.y.toFixed(3), points: sim.points, total: sim.total,
    plays: sim.plays, best: sim.best, idle: +sim.idle.toFixed(1), scale: world.scale, draws: world.draws, triangles: world.triangles, pace: pace.slice(-5), why: store.get('why') }),
};
(window as unknown as { booth: typeof booth }).booth = booth;

void document.fonts.ready.then(() => { pixels(); world.warm(); present(STEP); document.body.classList.add('ready'); requestAnimationFrame(frame); });
