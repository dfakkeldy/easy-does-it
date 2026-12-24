import type { Act, EventName, Input, Signal } from './types.ts';

// The whole game, with no picture, sound or browser in it. Everything is in metres and seconds.
/** Lower Puddle's station, made up for this game: round numbers picked by eye, not measured from any job. */
export const STATION = { floor: -4.4, well: 1.3, liner: 1.05, tall: 4.6 };
export const FLOOR = STATION.floor;  // Where the liner lands.
export const GAP = STATION.well - STATION.liner;   // Room on each side. Generous, so it can be seen from across a hall.
export const START = { x: -2.3, y: 2.5 };
export const HOVER = .5;           // The signaller holds the load here until it is over the hole.
export const SLOW_ZONE = -3.65;    // The last bit, done in taps.
export const SOFT = .24, FIRM = .3;  // Landing speeds, metres a second.
export const STOPS = [-.8, -1.9, -2.95];   // Gust, somebody shouts, the signaller checks the gap.
export const JOINTS = 3;
export const STRAIGHT = 1.7;       // Degrees.
export const CABLES = [2, 0, 1];   // Which socket each cable belongs in, in the order they are handed over.
export const HELPED = 60;
export const READ = 5.5;           // Mashing the button can't skip the score and the fact.
const TILTS = [11, -9.5, 8];
const NEAR = .5;                   // Let go this close to the middle and the boom finishes the job.
const RED = .205;                  // Closer to the wall than this and it rubs.

export const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const toward = (a: number, b: number, d: number) => a + clamp(b - a, -d, d);

export type Trade = 'crane' | 'pipe' | 'electric';
export const TRADES: Trade[] = ['crane', 'pipe', 'electric'];
export type Prompt =
  | 'right' | 'left' | 'settle' | 'lower' | 'overfirst' | 'stop' | 'tap' | 'touchleft' | 'touchright' | 'landed'
  | 'slings' | 'ballast' | 'grout'
  | 'pipe-in' | 'tilt-left' | 'tilt-right' | 'push' | 'pushing' | 'joined' | 'jammed'
  | 'lock' | 'locked' | 'cable' | 'wrong' | 'plugged' | 'power'
  | 'flush' | 'flushing' | 'pump1' | 'pump2' | 'burp' | 'done' | 'none';

export class Crane {
  tip = START.x; tipV = 0;
  sway = 0; swayV = 0;
  y = START.y; vy = 0;
  hop = 0;                 // Seconds left of the bounce off the rim.
  stop = 0;                // Seconds left of a STOP call. Counts down only once the load is still.
  stopAge = 0;
  stopNo = 0;
  gust = 0;                // -1..1, for the wind sock and the picture.
  ran = false;
  rub = 0;                 // Cooling down between scrapes.
  touching = false;
  down = false;
  landing: '' | 'soft' | 'firm' | 'hard' = '';
  helped = false;          // The crew finished it. That still counts, but not for the best score.
  bonks = 0; scrapes = 0; ranstops = 0; goodstops = 0;
  heldFor = 0;
  held = false;            // The signaller is holding the load at hover.
  caught = 0;              // Which way the player was pushing when the boom stopped itself over the hole.
  flips = 0; lastSide = 0; // Each change of mind makes the boom creep a little slower.
  lowered = -1;            // When it first moved down, for the 20 second promise.
  get x() { return this.tip + this.sway; }
  get inHole() { return this.y < 0; }
  /** The first STOP is wind. By the later ones most of the liner is out of it. */
  get windy() { return this.stopNo === 1; }
  /** Over the hole and quiet enough to lower. Fussier near the ground. */
  get ready() { const high = this.y > 1.1; return Math.abs(this.x) < (high ? .22 : .13) && Math.abs(this.tip) < (high ? .2 : .1) && Math.abs(this.swayV) + Math.abs(this.tipV) < (high ? .34 : .16); }
  get centred() { return Math.abs(this.x) < .13; }
  get still() { return Math.abs(this.swayV) + Math.abs(this.tipV) < .16 && Math.abs(this.sway) < .09; }
  get points() {
    return Math.min(this.helped ? HELPED : 100, Math.max(40, 100 - 6*Math.min(4,this.bonks) - 4*Math.min(6,this.scrapes) - 8*this.ranstops
      - (this.landing === 'hard' ? 14 : this.landing === 'firm' ? 6 : 0)));
  }
}

export class Pipes {
  n = 0;                   // Joints finished.
  drop = 0;                // 0..1, the next pipe coming down into the trench.
  tilt = TILTS[0]; tiltV = 0;
  push = 0;
  jam = 0;                 // Seconds of shaking left.
  rest = 0;
  jams = 0;
  helped = false;
  miss = 0;                // Degrees off when pushed, added up.
  get straight() { return Math.abs(this.tilt) < STRAIGHT; }
  get points() { return Math.min(this.helped ? HELPED : 100, Math.max(40, Math.round(100 - 7*Math.min(6,this.jams) - 3*this.miss))); }
}

export class Panel {
  locked = false;
  n = 0;                   // Cables plugged.
  at = 1;                  // The socket under the cable in hand.
  plugged = [false, false, false];
  wrong = 0;               // Seconds of "wrong one" left.
  rest = 0;
  wrongs = 0;
  helped = false;
  live = false;
  get cable() { return CABLES[Math.min(this.n, 2)]; }
  get points() { return Math.min(this.helped ? HELPED : 100, Math.max(40, 100 - 8*this.wrongs)); }
}

export interface Rules { idleWarn: number; idleReset: number; scoreFor: number }
export const RULES: Rules = { idleWarn: 18, idleReset: 28, scoreFor: 28 };

export class Sim {
  act: Act = 'attract';
  t = 0;                   // Seconds in this act.
  played = 0;              // Seconds since START.
  clock = 0;               // Seconds since the page opened.
  crane = new Crane();
  pipes = new Pipes();
  panel = new Panel();
  idle = 0;                // Seconds since anybody touched anything.
  plays = 0;
  best = 0;
  newBest = false;
  grout = 0;               // 0..1
  flushAt = -1;            // Seconds since the flush, or -1.
  water = .12;             // 0..1
  pump: 0 | 1 | 2 = 0;
  card = 0;                // Seconds left of the "next trade" card.
  events: { name: EventName; data?: number }[] = [];
  readonly rules: Rules;
  private last: Input = { side: 0, main: 0, up: 0 };
  private unchanged = 0;
  private wasMain = false;
  private wasSide = 0;
  private demoWait = 0;
  private fired = new Set<string>();

  constructor(rules: Partial<Rules> = {}) { this.rules = { ...RULES, ...rules }; }

  private say(name: EventName, data?: number) { this.events.push({ name, data }); }
  private once(key: string, name: EventName, data?: number) {
    if (this.fired.has(key)) return;
    this.fired.add(key);
    this.say(name, data);
  }
  private enter(act: Act) { this.act = act; this.t = 0; this.wasMain = true; this.fired.clear(); }

  get playing() { return this.act !== 'attract' && this.act !== 'score'; }
  /** Nobody there: count down on screen before resetting. */
  get leaving() { return this.playing && this.idle > this.rules.idleWarn ? Math.max(0, this.rules.idleReset - this.idle) : -1; }
  get points() { return { crane: this.crane.points, pipe: this.pipes.points, electric: this.panel.points }; }
  get total() { const p = this.points; return p.crane + p.pipe + p.electric; }
  get bestTrade(): Trade {
    const p = this.points, top = Math.max(p.crane, p.pipe, p.electric);
    const tied = TRADES.filter(k => p[k] === top);
    return tied[this.plays % tied.length];
  }

  start() {
    this.crane = new Crane(); this.pipes = new Pipes(); this.panel = new Panel();
    this.grout = 0; this.flushAt = -1; this.water = .12; this.pump = 0; this.idle = 0; this.played = 0; this.newBest = false;
    this.plays++;
    this.enter('crane');
    this.card = 2.6;
    this.say('start');
  }
  reset() {
    if (this.act !== 'attract') this.say('reset');
    this.crane = new Crane(); this.pipes = new Pipes(); this.panel = new Panel();
    this.grout = 0; this.flushAt = -1; this.water = .12; this.pump = 0; this.idle = 0; this.demoWait = 0; this.card = 0;
    this.enter('attract');
  }

  /** The Start button, or any button on a controller. */
  press() {
    if (this.card > 0 && this.card < 1.9) { this.card = 0; this.wasMain = true; }   // Tapping the card itself puts it away, and does nothing else.
    if (this.playing) this.idle = 0;     // Any touch or key at all means somebody is here.
    if (this.act === 'attract' || (this.act === 'score' && this.t > READ)) this.start();
  }
  /** Dragging the plug over a socket. */
  hover(socket: number) { const p = this.panel; if (this.act === 'electric' && p.locked && p.n < 3 && p.rest <= 0 && !p.wrong) p.at = clamp(socket, 0, 2); }
  /** A finger lifted on a socket, whether it was tapped or the plug was dragged there. */
  pick(socket: number) {
    const p = this.panel;
    if (this.act !== 'electric' || !p.locked || p.n >= 3 || p.rest > 0 || p.wrong > 0) return;
    this.idle = 0; p.at = clamp(socket, 0, 2); this.plug();
  }

  step(dt: number, input: Input) {
    dt = Math.min(dt, .05);
    this.clock += dt; this.t += dt;
    if (this.playing) this.played += dt;
    const busy = Math.abs(input.side) > .02 || input.main > .02 || input.up > .02;   // The gentlest touch counts.
    // A stuck key or a bag on the button is not a player. Holding still too long counts as leaving.
    const same = Math.abs(input.side - this.last.side) + Math.abs(input.main - this.last.main) + Math.abs(input.up - this.last.up) < .08;
    this.unchanged = same ? this.unchanged + dt : 0;
    if (!same) { this.last.side = input.side; this.last.main = input.main; this.last.up = input.up; }
    this.idle = busy && this.unchanged < 30 ? 0 : this.idle + dt;
    let tapped = input.main > .5 && !this.wasMain;
    this.wasMain = input.main > .5;
    this.card = Math.max(0, this.card - dt);
    if (tapped && this.card > 0) { if (this.card < 1.9) this.card = 0; tapped = false; }  // That press was for the card.
    if (this.playing && this.idle > this.rules.idleReset) { this.reset(); return; }
    switch (this.act) {
      case 'attract': this.demo(dt); break;
      case 'crane':
        this.lift(dt, input, clamp((this.t - 70) / 20, 0, 1));
        if (this.crane.down && this.fired.has('landed') && this.t - this.landedAt > 2.6) this.enter('grout');
        break;
      case 'grout':
        if (this.t > .5) this.once('slings', 'slings-off');
        if (this.t > 2.6) this.once('pour', 'grout');
        // Water goes in first to hold the liner down, then the grout comes up around it.
        this.water = .12 + .6*clamp((this.t - 1.3) / 1.3, 0, 1);
        this.grout = clamp((this.t - 2.8) / 3.2, 0, 1);
        if (this.t > 6.9) { this.water = .12; this.enter('pipe'); this.card = 3; }
        break;
      case 'pipe': this.lay(dt, input, tapped); break;
      case 'electric': this.wire(dt, input, tapped); break;
      case 'flush': this.test(dt, tapped); break;
      case 'score':
        for (let i = 0; i < 3; i++) if (this.t > .7 + i*.55) this.once('star' + i, 'star', i*2);
        if (this.t > 2.6) this.once('sting', 'score');
        if (tapped && this.t > READ) { this.start(); break; }
        if (busy && !this.idle && this.t > READ) this.t = Math.min(this.t, this.rules.scoreFor - 6);
        if (this.t > this.rules.scoreFor) this.reset();
        break;
    }
  }

  // ---------------------------------------------------------------- crane
  private landedAt = 0;
  private lift(dt: number, c: Input, help: number) {
    const k = this.crane;
    if (k.down) { k.sway *= Math.exp(-6*dt); k.tip *= Math.exp(-6*dt); k.vy = 0; k.gust *= Math.exp(-2*dt); return; }
    // Nobody is left stuck. After 70 seconds the crew starts helping, after 100 they finish the job.
    const auto = help >= 1;
    if (auto) k.helped = true;
    const side = auto ? 0 : c.side, deep = k.inHole;

    // Boom.
    // It creeps near the hole, so an on-off button is as good as a joystick. Let go close by and it eases in.
    const near = Math.abs(k.tip) < .95 && side*k.tip < 0;
    if (side && Math.sign(side) === -k.lastSide) k.flips++;
    if (side) k.lastSide = Math.sign(side);
    const top = (deep ? .24 : near ? .5 : 1.35)*Math.max(.4, .78**Math.max(0, k.flips - 1));
    const was = k.tipV;
    // Overshot once already? On the way back the boom stops itself over the hole until the player lets go.
    if (Math.sign(side) !== k.caught) k.caught = 0;
    if (!deep && side && k.flips && Math.abs(k.tip) < .06 && k.tipV*side > 0) k.caught = Math.sign(side);
    const want0 = k.caught ? clamp(-k.tip*3, -.35, .35) : side ? side*top : !deep && Math.abs(k.tip) < NEAR ? clamp(-k.tip*2, -.35, .35) : 0;
    if (side && !k.caught && k.tipV*Math.sign(side) < (deep ? .06 : .16)*Math.abs(side)) k.tipV = side*(deep ? .06 : .16);
    k.tipV = toward(k.tipV, want0, dt*(deep ? 1.1 : k.caught ? 4 : Math.abs(want0) > Math.abs(k.tipV) ? 1.5 : 2.6));
    // Only pressing the button? The operator's mate swings it over for you.
    if (k.heldFor > 8 && !side) k.tipV = toward(k.tipV, clamp(-k.tip, -.6, .6), dt*3);
    if (help > 0 && !side) k.tipV = toward(k.tipV, clamp(-k.tip*1.4, -.5, .5), dt*2.6*help);
    k.tip = clamp(k.tip + k.tipV*dt, deep ? -GAP*1.05 : -4.4, deep ? GAP*1.05 : 3.4);
    // The load hangs under it and lags behind.
    const w = 2.15, damp = (deep ? .42 : .2) + .5*help;
    const push = k.gust*(deep ? .32 : .5);
    k.swayV += (-w*w*k.sway - 2*damp*w*k.swayV - .72*(k.tipV-was)/dt + push)*dt;
    k.sway += k.swayV*dt;

    // STOP calls. A gust catches the top, which is still up in the wind.
    if (k.stopNo < STOPS.length && k.y < STOPS[k.stopNo] && !k.stop) {
      k.stop = 1.7; k.stopAge = 0; k.ran = false; k.stopNo++;
      this.say('stopcall'); if (k.windy) this.say('gust');
    }
    if (k.stop > 0) {
      const dir = k.stopNo === 1 ? 1 : -1;
      k.stopAge += dt;
      if (k.windy) k.gust = toward(k.gust, dir, dt*2.4);
      if (k.windy && k.stopAge > .5) k.tip = clamp(k.tip + dir*.12*dt, -.215, .215);
      const grace = k.stopNo === 1 ? 1.25 : .95;
      if (k.stopAge > grace && k.vy > .07 && !k.ran && !auto) { k.ran = true; k.ranstops++; this.say('ranstop'); }
      if (k.vy < .03 || auto) k.stop -= dt;
      if (k.stopAge > 7) k.stop = 0;
      if (k.stop <= 0) { k.stop = 0; if (!k.ran) { k.goodstops++; this.say('goodstop'); } }
    } else k.gust = toward(k.gust, 0, dt*1.1);

    // Winch. Holding winds it up slowly and letting go stops it quickly, so short taps are gentle ones.
    const lowering = auto ? (k.y < SLOW_ZONE ? .4 : 1) : c.main > .02 ? .35 + .65*c.main : 0;   // Even the lightest push gets somewhere.
    const fast = deep ? .33 : .6;
    let want = lowering*fast - (auto ? 0 : c.up*.5);
    if (auto && k.stop > 0) want = 0;
    k.held = false;
    if (k.hop > 0) { k.hop -= dt; want = -.75; }
    else if (want > 0 && !deep && k.y < HOVER + .25 && Math.abs(k.x) > .62) {
      k.held = true; k.heldFor += dt;
      want = Math.max(0, Math.min(want, (k.y - HOVER)*2));
    }
    // The first touch always moves it a little, so a tiny tap is never ignored.
    if (want > .1 && k.vy < .1) k.vy = .1;
    k.vy = toward(k.vy, want, dt*(want > k.vy ? .62 : 3));
    if (k.hop > 0) k.vy = want;
    const before = k.y;
    k.y = Math.min(START.y + .6, k.y - k.vy*dt);
    if (k.lowered < 0 && k.vy > .05) k.lowered = this.t;

    // The rim.
    if (before >= 0 && k.y < 0 && Math.abs(k.x) > GAP - .03) {
      k.y = 0; k.hop = .55; k.bonks++; k.touching = true; this.say('bonk');
    } else if (before >= 0 && k.y < 0) { this.say('inhole'); k.sway *= .5; k.swayV *= .5; }

    // The wall.
    k.rub = Math.max(0, k.rub - dt);
    k.touching = false;
    if (k.inHole) {
      if (Math.abs(k.x) > GAP) { k.sway = Math.sign(k.x)*GAP - k.tip; k.swayV *= -.25; }
      k.touching = Math.abs(k.x) > RED;
      if (k.touching && k.vy > .08 && !k.rub) { k.rub = 1.3; k.scrapes++; this.say('scrape'); }
    }

    if (k.y <= FLOOR) {
      k.y = FLOOR; k.down = true;
      k.landing = k.vy < SOFT ? 'soft' : k.vy < FIRM ? 'firm' : 'hard';
      this.landedAt = this.t;
      this.once('landed', k.landing === 'soft' ? 'touchdown-soft' : k.landing === 'firm' ? 'touchdown-firm' : 'touchdown-hard');
    }
  }

  // ---------------------------------------------------------------- the game playing itself behind START
  private demo(dt: number) {
    const k = this.crane;
    if (k.down) {
      this.demoWait += dt;
      if (this.demoWait > 3.5) { this.crane = new Crane(); this.demoWait = 0; this.fired.clear(); }
      return;
    }
    const real = this.events; this.events = [];
    this.lift(dt, pilot(this), 0);
    this.events = real;       // The demo makes no noise.
  }

  // ---------------------------------------------------------------- pipe
  private lay(dt: number, c: Input, tapped: boolean) {
    const p = this.pipes;
    if (this.card > 0) { this.t = 0; return; }
    if (p.rest > 0) {
      p.rest -= dt;
      if (p.rest <= 0) {
        if (p.n >= JOINTS) { this.enter('electric'); this.card = 3; return; }
        p.drop = 0; p.push = 0; p.tilt = TILTS[p.n]; p.tiltV = 0;
      }
      return;
    }
    if (p.drop < 1) { p.drop = Math.min(1, p.drop + dt/.8); return; }
    const help = clamp((this.t - 22) / 10, 0, 1), auto = help >= 1;
    p.jam = Math.max(0, p.jam - dt);
    if (!p.push) {
      const near = Math.abs(p.tilt) < 4.5 && c.side*p.tilt > 0;
      p.tiltV = toward(p.tiltV, c.side*(near ? 4.5 : 13), dt*46);
      p.tilt = clamp(p.tilt - p.tiltV*dt, -14, 14);   // RIGHT brings the right-hand end down.
      // Let go close and it settles into line.
      if (!c.side && Math.abs(p.tilt) < 3.4) p.tilt *= Math.exp(-4*dt);
      if (help > 0) p.tilt *= Math.exp(-2*help*dt);
      if (p.straight) this.once('level' + p.n, 'level');
    }
    if (tapped && !p.push && Math.abs(p.tilt) > 3.4 && !p.jam) { p.jam = .8; p.jams++; this.say('jam'); }
    if ((c.main > .5 && !p.jam && (p.straight || p.push > 0)) || auto) {
      if (auto) p.helped = true;
      if (!p.push) p.miss += Math.max(0, Math.abs(p.tilt) - 1.2);
      p.push = Math.min(1, p.push + dt/1.25);
      p.tilt *= Math.exp(-6*dt);
      if (p.push >= 1) { p.n++; p.rest = p.n < JOINTS ? .75 : 1.6; this.say('joined', p.n); }
    }
  }

  // ---------------------------------------------------------------- electric
  private wire(dt: number, c: Input, tapped: boolean) {
    const p = this.panel;
    if (this.card > 0) { this.t = 0; return; }
    p.wrong = Math.max(0, p.wrong - dt);
    if (p.rest > 0) { p.rest -= dt; if (p.rest <= 0 && p.live) this.enter('flush'); return; }
    if (!p.locked) {
      if (tapped || this.t > 12) { p.helped ||= !tapped; p.locked = true; p.rest = 2.3; this.say('lock'); }
      return;
    }
    if (p.n < 3) {
      // One press moves one socket, however long it is held.
      const dir = Math.abs(c.side) > .5 ? Math.sign(c.side) : Math.abs(c.side) > .25 ? this.wasSide : 0;
      if (dir && dir !== this.wasSide) { p.at = clamp(p.at + dir, 0, 2); this.say('tick'); }
      this.wasSide = dir;
      if (this.t > 26) { p.helped = true; p.at = p.cable; this.plug(); }
      else if (tapped && !p.wrong) this.plug();
      return;
    }
    if (tapped || this.t > 32) { p.helped ||= !tapped; p.live = true; p.locked = false; p.rest = 1.5; this.say('power'); }
  }
  private plug() {
    const p = this.panel;
    if (p.at !== p.cable) { p.wrong = .9; p.wrongs++; this.say('wrong'); return; }
    p.plugged[p.at] = true; p.n++; p.rest = .6; this.say('plug', p.n);
    // The next cable never starts over its own socket, so there is always a choice to make.
    if (p.n < 3) p.at = p.cable === 1 ? 0 : 1;
  }

  // ---------------------------------------------------------------- flush
  private test(dt: number, tapped: boolean) {
    if (this.flushAt < 0) {
      if (tapped || this.t > 7) { this.flushAt = 0; this.idle = 0; this.say('flush'); }
      return;
    }
    const f = this.flushAt += dt;
    const ramp = (a: number, b: number) => clamp((f - a) / (b - a), 0, 1);
    if (f > 2.9) this.once('p1', 'pump1');
    if (f > 5.9) this.once('p2', 'pump2');
    if (f > 8.1) this.once('burp', 'burp');
    if (f > 9) this.once('cheer', 'cheer');
    this.pump = f > 2.9 && f < 5 ? 1 : f > 5.9 && f < 8 ? 2 : 0;
    this.water = .12 + .62*ramp(1, 2.9) - .5*ramp(3.1, 5) + .5*ramp(4.9, 5.9) - .6*ramp(6.1, 8);
    if (f > 11.6) {
      this.newBest = this.total > this.best;
      this.best = Math.max(this.best, this.total);
      this.enter('score');
    }
  }

  // ---------------------------------------------------------------- what to say
  get prompt(): Prompt {
    const k = this.crane, p = this.pipes, e = this.panel;
    switch (this.act) {
      case 'attract':
      case 'crane': {
        if (k.down) return 'landed';
        if (k.stop > 0) return 'stop';
        if (k.hop > 0) return 'overfirst';
        if (k.inHole) {
          if (k.x < -.15) return 'touchright';
          if (k.x > .15) return 'touchleft';
          return k.y < SLOW_ZONE + .15 ? 'tap' : 'lower';
        }
        // Where it will hang once it stops swinging decides which way to steer.
        if (k.tip < -NEAR) return 'right';
        if (k.tip > NEAR) return 'left';
        return k.ready || k.vy > .2 && k.y > 1.1 ? 'lower' : 'settle';
      }
      case 'grout': return this.t < 1.3 ? 'slings' : this.t < 2.8 ? 'ballast' : 'grout';
      case 'pipe':
        if (p.rest > 0) return 'joined';
        if (p.drop < 1) return 'pipe-in';
        if (p.jam > 0) return 'jammed';
        if (p.push > 0) return 'pushing';
        return Math.abs(p.tilt) < 3 ? 'push' : p.tilt > 0 ? 'tilt-right' : 'tilt-left';
      case 'electric':
        if (!e.locked && !e.live) return 'lock';
        if (e.wrong > 0) return 'wrong';
        if (e.rest > 0) return e.n ? 'plugged' : e.locked ? 'locked' : 'lock';
        return e.n < 3 ? 'cable' : 'power';
      case 'flush': {
        const f = this.flushAt;
        return f < 0 ? 'flush' : f < 2.9 ? 'flushing' : f < 5.4 ? 'pump1' : f < 8.1 ? 'pump2' : f < 9.4 ? 'burp' : 'done';
      }
      default: return 'none';
    }
  }
  get signal(): Signal {
    if (this.act !== 'crane' && this.act !== 'attract') return (this.act === 'grout' && this.t > 1) || this.flushAt > 9 ? 'thumbs' : 'none';
    switch (this.prompt) {
      case 'stop': case 'settle': return 'stop';
      case 'overfirst': return this.crane.x < 0 ? 'right' : 'left';
      case 'left': case 'touchleft': return 'left';
      case 'right': case 'touchright': return 'right';
      case 'lower': return 'lower';
      case 'tap': return 'slow';
      default: return 'thumbs';
    }
  }
}

/** Plays by following the prompts, the way a person would. The demo and the tests use it. */
export function pilot(s: Sim): Input {
  const out: Input = { side: 0, main: 0, up: 0 }, beat = s.clock % 1;
  switch (s.prompt) {
    case 'right': out.side = s.crane.tip < -.75 ? 1 : .35; break;
    case 'left': out.side = s.crane.tip > .75 ? -1 : -.35; break;
    case 'touchright': out.side = .5; break;
    case 'touchleft': out.side = -.5; break;
    case 'lower': out.main = 1; break;
    case 'tap': out.main = beat < .2 ? 1 : 0; break;
    case 'tilt-left': out.side = -1; break;
    case 'tilt-right': out.side = 1; break;
    case 'push': case 'pushing': out.main = beat < .05 && s.prompt === 'push' ? 0 : 1; break;
    case 'lock': case 'power': case 'flush': out.main = beat < .3 ? 1 : 0; break;
    case 'cable': {
      const d = s.panel.cable - s.panel.at;
      if (d) out.side = beat < .3 ? Math.sign(d) : 0; else out.main = beat < .3 ? 1 : 0;
    }
  }
  return out;
}
