// Every sound in the game, made from oscillators and noise. No files.
// shot() schedules one moment, BedGraph is the endless harbour and machinery underneath, Sound
// plays both live, and renderTrack() renders both to a buffer for a video soundtrack.
import type { Act, EventName } from './types';

export interface Bed {
  /** 0..1 lowering speed */ winch: number;
  /** 0..1 boom moving */ slew: number;
  /** 0..1 */ wind: number;
  /** which pump runs */ pump: 0 | 1 | 2;
  /** 0..1 */ water: number;
  act: Act;
}

/** Most one-shots sounding together. One more fades the oldest out. */
const CAP = 24;
/** Sample rate of the baked buffers. Nothing in the game needs more than 16 kHz. */
const NOISE_RATE = 32000, HARBOUR_RATE = 16000;
/** Level of each one-shot, set from measured loudness (test/sound-check.mjs prints it). */
const LEVEL: Record<EventName, number> = {
  start: .38, bonk: .89, scrape: .86, gust: .44, stopcall: .29, goodstop: .27, ranstop: .81, inhole: .68,
  'touchdown-soft': .84, 'touchdown-firm': .74, 'touchdown-hard': .82, 'slings-off': .31, grout: .73,
  level: .23, jam: .95, joined: .61, lock: .71, plug: .8, wrong: .38, power: .3, flush: .8,
  pump1: .53, pump2: .4, burp: 1.2, cheer: .88, star: .56, score: .42, reset: .54, tick: .19,
};
/** How loud the harbour is in each act. Low while the game waits, for the sake of the booth staff. */
const HARBOUR: Record<Act, number> = {
  attract: .5, crane: 1, grout: 1, pipe: .75, electric: .65, flush: .9, score: .65,
};
const PUMP_HZ = [98, 98, 131];

// ---- Baked samples -------------------------------------------------------------------------

function sequence(seed: number) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}
const unit = (x: number) => x > 0 ? (x < 1 ? x : 1) : 0;

/** A curve for a WaveShaper: `f` over -1..1. Anything beyond comes out as f(1). */
function curve(f: (x: number) => number) {
  const c = new Float32Array(1025);
  for (let i = 0; i < c.length; i++) c[i] = f(i / 512 - 1);
  return c;
}
/** Thickens a sound and rounds off its peaks. */
const FAT = curve(x => Math.tanh(2 * x));

let baked: { noise: Float32Array; harbour: Float32Array } | undefined;
/** Seven seconds of white noise and a 67 second loop of far-off gulls and a bell buoy. Made once. */
function samples() {
  if (baked) return baked;
  const next = sequence(1971), noise = new Float32Array(7 * NOISE_RATE);
  for (let i = 0; i < noise.length; i++) noise[i] = next() * 2 - 1;

  const harbour = new Float32Array(67 * HARBOUR_RATE);
  const bell = (at: number, level: number) => {
    for (const [hz, amp, fade] of [[392, 1, 1.1], [784, .55, .8], [941, .4, .6], [1176, .3, .45], [1568, .12, .3]]) {
      const from = Math.round(at * HARBOUR_RATE), n = Math.round(fade * 6 * HARBOUR_RATE);
      for (let i = 0; i < n; i++) {
        const t = i / HARBOUR_RATE;
        harbour[from + i] += level * amp * Math.min(1, t / .006) * Math.exp(-t / fade) * Math.sin(2 * Math.PI * hz * t);
      }
    }
  };
  const gull = (at: number, level: number, calls: number) => {
    for (let c = 0; c < calls; c++) {
      const long = .3 - c * .03, n = Math.round(long * HARBOUR_RATE), from = Math.round((at + c * .4) * HARBOUR_RATE);
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const k = i / n, hz = 760 + 420 * Math.sin(Math.PI * Math.pow(k, .6)) - 160 * k - c * 25;
        phase += 2 * Math.PI * hz / HARBOUR_RATE;
        const cry = (Math.sin(phase) + .4 * Math.sin(2 * phase) + .12 * Math.sin(3 * phase)) * Math.sin(Math.PI * k) ** 1.5;
        // The call, then the same call coming back off the hills.
        harbour[from + i] += level * cry;
        harbour[from + i + 5200] += level * .3 * cry;
      }
    }
  };
  bell(6, .5); bell(7.7, .3);
  gull(16, .5, 3);
  bell(31, .4);
  gull(43, .35, 2);
  bell(51, .5); bell(52.5, .35);
  gull(61, .4, 4);
  return baked = { noise, harbour };
}

// ---- One-shots -----------------------------------------------------------------------------

interface Kit { noise: AudioBuffer; harbour: AudioBuffer; voices: Voice[] }
const kits = new WeakMap<BaseAudioContext, Kit>();
function kitOf(ctx: BaseAudioContext): Kit {
  let kit = kits.get(ctx);
  if (!kit) {
    const s = samples();
    const noise = ctx.createBuffer(1, s.noise.length, NOISE_RATE); noise.copyToChannel(s.noise, 0);
    const harbour = ctx.createBuffer(1, s.harbour.length, HARBOUR_RATE); harbour.copyToChannel(s.harbour, 0);
    kits.set(ctx, kit = { noise, harbour, voices: [] });
  }
  return kit;
}

/** One sounding moment: its nodes, and the promise that they all go away when it ends.
    Times are seconds after the moment starts. */
class Voice {
  readonly ctx: BaseAudioContext;
  readonly t0: number;
  /** When the last source stops, on the context's clock. */
  end: number;
  /** Already fading out to make room for another. */
  stolen = false;
  /** Everything passes through `bus`. `body` is the same but at this sound's own LEVEL. */
  readonly bus: GainNode;
  readonly body: GainNode;
  private readonly kit: Kit;
  private readonly nodes: AudioNode[] = [];
  private readonly sources: AudioScheduledSourceNode[] = [];
  private open = 0;
  private seed = 0;

  constructor(ctx: BaseAudioContext, kit: Kit, out: AudioNode, t0: number, level: number) {
    this.ctx = ctx; this.kit = kit; this.t0 = this.end = t0;
    this.bus = this.gain(1, out);
    this.body = this.gain(level, this.bus);
    kit.voices.push(this);
  }

  private keep<T extends AudioNode>(node: T, to: AudioNode | AudioParam | null): T {
    this.nodes.push(node);
    if (to instanceof AudioParam) node.connect(to); else if (to) node.connect(to);
    return node;
  }
  /** Goes to `body` unless told otherwise. Null leaves it for the caller to connect. */
  gain(value: number, to: AudioNode | AudioParam | null = this.body) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    return this.keep(g, to);
  }
  filter(type: BiquadFilterType, hz: number, q: number, to: AudioNode = this.body) {
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = hz; f.Q.value = q;
    return this.keep(f, to);
  }
  /** Loud parts squash instead of poking out. `drive` 1 is gentle, 3 is a pub argument. */
  fat(drive: number, to: AudioNode = this.body) {
    const s = this.ctx.createWaveShaper();
    s.curve = FAT;
    return this.gain(drive, this.keep(s, to));
  }
  pan(side: number, to: AudioNode = this.body) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = side;
    return this.keep(p, to);
  }
  delay(seconds: number, to: AudioNode) {
    const d = this.ctx.createDelay(.1);
    d.delayTime.value = seconds;
    return this.keep(d, to);
  }
  osc(type: OscillatorType, hz: number, from: number, to: number, out: AudioNode | AudioParam = this.body) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = hz;
    this.run(this.keep(o, out), from, to);
    return o;
  }
  noise(from: number, to: number, out: AudioNode | AudioParam = this.body, rate = 1) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.kit.noise; n.loop = true; n.playbackRate.value = rate;
    // A different stretch of noise for each use, the same each time the sound plays.
    this.run(this.keep(n, out), from, to, (this.seed++ * 1.37) % 6);
    return n;
  }
  private run(src: AudioScheduledSourceNode, from: number, to: number, offset?: number) {
    if (offset === undefined) src.start(this.t0 + from);
    else (src as AudioBufferSourceNode).start(this.t0 + from, offset);
    src.stop(this.t0 + to);
    this.end = Math.max(this.end, this.t0 + to);
    this.sources.push(src);
    this.open++;
    src.onended = () => { if (--this.open <= 0) this.dispose(); };
  }

  /** Straight lines through [seconds, value, seconds, value...]. */
  line(param: AudioParam, ...points: number[]) {
    param.setValueAtTime(points[1], this.t0 + points[0]);
    for (let i = 2; i < points.length; i += 2) param.linearRampToValueAtTime(points[i + 1], this.t0 + points[i]);
  }
  /** A knock: up fast, then a natural dying away. `long` is the time to fall 50 dB. */
  hit(param: AudioParam, at: number, peak: number, attack: number, long: number) {
    const t = this.t0 + at;
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.exponentialRampToValueAtTime(peak * .003, t + attack + long);
    param.linearRampToValueAtTime(0, t + attack + long + .008);
  }
  /** A struck or plucked tone. */
  note(type: OscillatorType, hz: number, at: number, peak: number, attack: number, long: number, to: AudioNode = this.body) {
    const g = this.gain(0, to);
    this.hit(g.gain, at, peak, attack, long);
    return this.osc(type, hz, at, at + attack + long + .02, g);
  }
  /** A burst of filtered noise. */
  puff(type: BiquadFilterType, hz: number, q: number, at: number, peak: number, attack: number, long: number, to: AudioNode = this.body) {
    const g = this.gain(0, to), f = this.filter(type, hz, q, g);
    this.hit(g.gain, at, peak, attack, long);
    this.noise(at, at + attack + long + .02, f);
    return f;
  }

  /** Fade out now to make room. */
  steal(at: number) {
    this.bus.gain.setValueAtTime(1, at);
    this.bus.gain.linearRampToValueAtTime(0, at + .03);
    for (const s of this.sources) s.stop(at + .04);
    this.end = at + .04;
    this.stolen = true;
  }
  dispose() {
    for (const s of this.sources) s.onended = null;
    for (const n of this.nodes) n.disconnect();
    this.nodes.length = this.sources.length = 0;
    const i = this.kit.voices.indexOf(this);
    if (i >= 0) this.kit.voices.splice(i, 1);
  }
}

/** A gull with something to say about it. */
function gull(v: Voice, at: number, surprised: boolean) {
  const soft = v.filter('lowpass', 2600, .5, v.bus), throat = v.gain(.6, soft);
  const nasal = v.filter('bandpass', 1250, 1.6, throat), beak = v.filter('bandpass', 2100, 3, v.gain(.3, throat));
  const breath = v.gain(0, nasal); breath.connect(beak);
  const long = surprised ? .4 : .5, cry = v.osc('sawtooth', 700, at, at + long + .02, breath);
  // The rasp.
  v.osc('triangle', 66, at, at + long, v.gain(.18, throat.gain));
  if (surprised) {
    v.line(cry.frequency, at, 470, at + .1, 1020, at + .16, 1060, at + .34, 640);
    v.line(breath.gain, at, 0, at + .05, .3, at + .2, .34, at + .36, 0);
  } else {
    v.line(cry.frequency, at, 620, at + .04, 930, at + .1, 700, at + .14, 640, at + .18, 960, at + .24, 700,
      at + .28, 660, at + .33, 1010, at + .48, 590);
    v.line(breath.gain, at, 0, at + .02, .3, at + .08, .26, at + .115, 0, at + .14, 0, at + .16, .3, at + .22, .26,
      at + .255, 0, at + .28, 0, at + .31, .34, at + .4, .28, at + .5, 0);
  }
}

/** Two resonances of a mouth. Feed the returned node, shape `f1` and `f2` to change the vowel. */
function mouth(v: Voice, f1: number, f2: number, to: AudioNode) {
  const feed = v.gain(1, null), a = v.filter('bandpass', f1, 5, to), b = v.filter('bandpass', f2, 7, v.gain(.55, to));
  feed.connect(a); feed.connect(b);
  return { feed, f1: a.frequency, f2: b.frequency };
}

/** An electric motor coming up to speed, then handing over to the pump hum in the bed. */
function motor(v: Voice, hz: number) {
  v.puff('bandpass', 700, 1, 0, .8, .002, .05);
  const g = v.gain(0), f = v.filter('lowpass', 300, 1.5, g);
  v.line(g.gain, 0, 0, .06, .5, .7, .8, .95, .55, 1.25, 0);
  v.line(f.frequency, 0, 260, .8, 900, 1.25, 500);
  for (const [type, ratio, amp] of [['sawtooth', 1, .5], ['triangle', 2.01, .6], ['square', .5, .2]] as const) {
    const o = v.osc(type, hz * ratio, 0, 1.27, v.gain(amp, f));
    v.line(o.frequency, 0, hz * ratio * .32, .3, hz * ratio * .72, .8, hz * ratio);
  }
}

/** A toy brass section: bright as it blows, mellow as it settles. */
function brass(v: Voice, hz: number, at: number, long: number, peak: number) {
  const g = v.gain(0), f = v.filter('lowpass', hz, 1, g);
  v.line(g.gain, at, 0, at + .025, peak, at + long * .4, peak * .8, at + long, 0);
  v.line(f.frequency, at, hz * 1.2, at + .05, Math.min(2600, hz * 4.5), at + long, hz * 1.8);
  for (const [ratio, amp] of [[1, 1], [1.005, .45]]) {
    const o = v.osc('sawtooth', hz, at, at + long + .01, v.gain(amp, f));
    v.line(o.frequency, at, hz * ratio * .97, at + .04, hz * ratio);
  }
}

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19];

const PLAY: Record<EventName, (v: Voice, data: number) => void> = {
  // Beep-BEEP. Two horns a third apart, scooping up into each note.
  start(v) {
    const horn = (at: number, long: number, notes: number[]) => {
      const g = v.gain(0), f = v.filter('lowpass', 1500, .8, g);
      v.line(g.gain, at, 0, at + .015, 1, at + long - .05, .85, at + long, 0);
      for (const hz of notes) for (const type of ['sawtooth', 'square'] as const) {
        const o = v.osc(type, hz, at, at + long + .01, v.gain(.25, f));
        v.line(o.frequency, at, hz * .94, at + .04, hz);
      }
    };
    horn(0, .15, [349, 440]);
    horn(.2, .36, [466, 587]);
  },
  // An empty fibreglass tank, knocked. It shivers as it rings.
  bonk(v) {
    const shell = v.fat(.5), shiver = v.gain(1, shell);
    const wobble = v.gain(0, shiver.gain);
    v.line(wobble.gain, 0, 0, .06, .5, .5, .2);
    v.osc('sine', 13, 0, .55, wobble);
    for (const [ratio, peak, long] of [[1, 1, .5], [2.27, .5, .28], [3.71, .22, .14]]) {
      const o = v.note('sine', 196 * ratio, 0, peak, .003, long, shiver);
      v.line(o.frequency, 0, 235 * ratio, .05, 196 * ratio, .5, 180 * ratio);
    }
    v.puff('bandpass', 900, .8, 0, .9, .001, .035, shell);
    gull(v, .15, false);
  },
  scrape(v) {
    const g = v.gain(0, v.filter('lowpass', 2400, .5)), rough = v.gain(.55, g), f = v.filter('bandpass', 900, 1.4, rough);
    v.line(g.gain, 0, 0, .02, 1, .16, .8, .28, 0);
    v.line(f.frequency, 0, 760, .1, 1050, .28, 620);
    const teeth = v.osc('sawtooth', 44, 0, .3, v.gain(.45, rough.gain));
    v.line(teeth.frequency, 0, 38, .12, 58, .28, 30);
    v.noise(0, .3, f);
  },
  gust(v) {
    const g = v.gain(0, v.filter('lowpass', 2200, .5)), wide = v.filter('bandpass', 400, .9, g), thin = v.filter('bandpass', 700, 7, v.gain(.7, g));
    v.line(g.gain, 0, 0, .3, .8, .5, 1, 1.15, 0);
    v.line(wide.frequency, 0, 260, .5, 820, 1.15, 300);
    v.line(thin.frequency, 0, 420, .5, 1080, 1.15, 460);
    v.noise(0, 1.17, wide).connect(thin);
  },
  // A pea whistle, an octave below the real thing.
  stopcall(v) {
    const g = v.gain(0), pea = v.gain(.8, g);
    v.line(g.gain, 0, 0, .02, 1, .27, .9, .34, 0);
    v.osc('triangle', 27, 0, .35, v.gain(.2, pea.gain));
    for (const [hz, amp] of [[1120, .6], [1336, .35]]) {
      const o = v.osc('sine', hz, 0, .35, v.gain(amp, pea));
      v.osc('triangle', 27, 0, .35, v.gain(38, o.frequency));
      v.line(o.frequency, 0, hz * .86, .03, hz, .29, hz, .34, hz * .9);
    }
    v.noise(0, .35, v.filter('bandpass', 1250, 2, v.gain(.35, pea)));
  },
  goodstop(v) {
    v.note('triangle', 740, 0, .6, .001, .03);
    v.puff('bandpass', 1200, 1.5, 0, .5, .001, .02);
    v.note('sine', 1047, .07, .8, .003, .42);
    v.note('sine', 1568, .07, .25, .003, .25);
  },
  // "Uh-oh."
  ranstop(v) {
    const say = (at: number, long: number, hz: number, f1: number, f2: number) => {
      const g = v.gain(0), m = mouth(v, f1, f2, g);
      v.line(g.gain, at, 0, at + .02, 1, at + long - .06, .8, at + long, 0);
      const o = v.osc('sawtooth', hz, at, at + long + .01, m.feed);
      v.line(o.frequency, at, hz * 1.05, at + long, hz * .93);
    };
    say(0, .15, 330, 640, 1150);
    say(.22, .32, 247, 460, 850);
  },
  // Thoomp: the air pushed out from under it, then the old well humming.
  inhole(v) {
    const well = v.fat(.7);
    for (const [ratio, peak] of [[1, 1], [2, .55], [3, .25]]) {
      const o = v.note('sine', 95 * ratio, 0, peak, .012, .5, well);
      v.line(o.frequency, 0, 250 * ratio, .09, 118 * ratio, .5, 88 * ratio);
    }
    v.puff('lowpass', 520, 1, 0, .9, .02, .22, well);
    v.puff('bandpass', 190, 9, .05, 1.6, .04, .5, well);
  },
  'touchdown-soft'(v) {
    const f = v.puff('lowpass', 700, .5, 0, .9, .035, .3);
    v.line(f.frequency, 0, 900, .3, 260);
    [262, 330, 392, 587].forEach((hz, i) => {
      v.note('triangle', hz, .13 + i * .035, .34 - i * .04, .05, 1);
      v.note('sine', hz / 2, .13 + i * .035, .12, .05, 1);
    });
  },
  'touchdown-firm'(v) {
    const mud = v.fat(.7);
    for (const [ratio, peak] of [[1, .8], [2.1, .7], [3.4, .3]]) {
      const o = v.note('sine', 75 * ratio, 0, peak, .004, .28, mud);
      v.line(o.frequency, 0, 170 * ratio, .07, 82 * ratio, .28, 70 * ratio);
    }
    v.puff('lowpass', 480, .8, 0, 1, .003, .14, mud);
    v.note('triangle', 370, 0, .5, .002, .07, mud);
  },
  // Clang, then everything on board settles down again.
  'touchdown-hard'(v) {
    const steel = v.fat(.55);
    for (const [hz, peak, long] of [[208, .7, .9], [313, .6, .8], [487, .5, .65], [741, .35, .5], [1093, .22, .35], [1530, .1, .22]]) {
      const o = v.note('triangle', hz, 0, peak, .002, long, steel);
      v.line(o.frequency, 0, hz * 1.03, .06, hz);
    }
    const thud = v.note('sine', 80, 0, 1, .003, .3, steel);
    v.line(thud.frequency, 0, 190, .08, 85);
    v.puff('lowpass', 900, .7, 0, .9, .001, .09, steel);
    const g = v.gain(0), tin = v.filter('bandpass', 1050, 3, g);
    let at = .2;
    for (let i = 0; i < 8; i++) {
      v.hit(g.gain, at, .9 * Math.pow(.8, i), .002, .035);
      v.note('triangle', i % 2 ? 640 : 820, at, .28 * Math.pow(.8, i), .002, .05);
      at += .105 * Math.pow(.88, i);
    }
    v.noise(.19, at + .05, tin);
    gull(v, .15, false);
  },
  'slings-off'(v) {
    const next = sequence(7), links = v.filter('lowpass', 2600, .5);
    for (let i = 0; i < 11; i++) {
      const at = i * .05 + next() * .025, hz = 900 + next() * 900;
      v.note('sine', hz, at, .35 + next() * .3, .002, .06 + next() * .08, links);
      v.note('sine', hz * 1.51, at, .16, .002, .05, links);
    }
    // Two clips letting go.
    for (const at of [.14, .52]) {
      v.puff('bandpass', 1300, 2, at, 1.2, .001, .03);
      v.note('triangle', 430, at + .02, .6, .002, .07);
    }
  },
  grout(v) {
    const next = sequence(12), g = v.gain(0), f = v.filter('lowpass', 420, 2, g);
    v.line(g.gain, 0, 0, .12, .7, .8, .6, 1.2, 0);
    v.line(f.frequency, 0, 300, .4, 620, 1.2, 280);
    const slosh = v.gain(170, f.frequency);
    v.osc('sine', 6.5, 0, 1.22, slosh);
    v.noise(0, 1.22, f, .8);
    for (let i = 0; i < 12; i++) {
      const at = .04 + i * .088 + next() * .03, hz = 150 + next() * 170, long = .07 + next() * .05;
      const o = v.note('sine', hz, at, .5 + next() * .35, .012, long);
      v.line(o.frequency, at, hz, at + long, hz * 2.1);
    }
  },
  level(v) {
    v.note('sine', 988, 0, .9, .004, .6);
    v.note('sine', 1976, 0, .14, .004, .25);
    v.note('triangle', 494, 0, .2, .004, .3);
  },
  jam(v) {
    const dull = v.fat(.8), o = v.note('triangle', 150, 0, 1, .003, .13, dull);
    v.line(o.frequency, 0, 210, .04, 150);
    v.note('triangle', 335, 0, .7, .002, .09, dull);
    v.puff('lowpass', 520, .8, 0, .8, .002, .08, dull);
  },
  // Rubber ring squeaks over the pipe end, then home.
  joined(v) {
    const g = v.gain(0), f = v.filter('bandpass', 850, 1.2, g);
    v.line(g.gain, 0, 0, .02, .55, .13, .7, .17, 0);
    const o = v.osc('sawtooth', 600, 0, .18, f);
    v.line(o.frequency, 0, 430, .07, 620, .1, 590, .17, 960);
    v.osc('triangle', 48, 0, .18, v.gain(40, o.frequency));
    for (const [ratio, peak] of [[1, 1], [2, .55], [3.1, .2]]) {
      const t = v.note('sine', 105 * ratio, .18, peak, .003, .24);
      v.line(t.frequency, .18, 215 * ratio, .24, 112 * ratio);
    }
    v.puff('lowpass', 800, .8, .18, .9, .002, .06);
  },
  lock(v) {
    v.puff('bandpass', 1500, 2, 0, .9, .001, .02);
    v.note('triangle', 1180, 0, .3, .001, .035);
    v.puff('bandpass', 1000, 1.5, .1, 1.3, .001, .035);
    v.note('triangle', 560, .1, .8, .001, .07);
    v.note('sine', 260, .1, .7, .002, .08);
  },
  plug(v) {
    const o = v.note('triangle', 190, 0, 1, .002, .14);
    v.line(o.frequency, 0, 280, .04, 190);
    v.puff('bandpass', 800, 1, 0, 1, .001, .05);
    for (const [at, peak] of [[.09, .5], [.115, .3], [.16, .4]]) v.puff('bandpass', 2300, 1.5, at, peak, .001, .008);
  },
  wrong(v) {
    const f = v.filter('lowpass', 950, .7);
    for (const [at, long, hz] of [[0, .13, 196], [.18, .22, 165]]) {
      const g = v.gain(0, f);
      v.line(g.gain, at, 0, at + .015, .5, at + long - .04, .45, at + long, 0);
      v.osc('square', hz, at, at + long + .01, g);
      v.osc('sawtooth', hz * 1.012, at, at + long + .01, g);
    }
  },
  power(v) {
    const g = v.gain(0), f = v.filter('lowpass', 300, 2, g);
    v.line(g.gain, 0, 0, .1, .25, .72, .6, .84, 0);
    v.line(f.frequency, 0, 240, .75, 1300);
    for (const ratio of [1, 1.503]) v.line(v.osc('sawtooth', 60, 0, .86, f).frequency, 0, 62 * ratio, .75, 196 * ratio);
    for (const [hz, peak, long] of [[659, .7, .7], [988, .5, .6], [1319, .16, .4]]) v.note('sine', hz, .76, peak, .004, long);
  },
  // One handle, then the next house, then all of them.
  flush(v) {
    const next = sequence(28), village = v.fat(.8);
    [0, .16, .29, .4, .49, .56, .62, .67].forEach((at, i) => {
      const side = v.pan((i % 2 ? 1 : -1) * Math.min(.8, i * .13), village), loud = .45 + i * .06, hz = 200 + next() * 130;
      v.puff('bandpass', 900 + next() * 400, 1.2, at, loud, .002, .05, side);
      const o = v.note('triangle', hz, at + .012, loud, .003, .09, side);
      v.line(o.frequency, at, hz * 1.5, at + .05, hz);
    });
    for (const [side, late, tune] of [[-.6, 0, .9], [0, .22, 1], [.6, .4, 1.12]]) {
      const g = v.gain(0, v.filter('lowpass', 2400, .5, v.pan(side, village)));
      v.line(g.gain, late, 0, late + .25, .3, 1.45, 1, 1.9, .95, 2.5, .3, 3, 0);
      const rush = v.filter('bandpass', 400, .8, g), roar = v.filter('lowpass', 260, 1, v.gain(1.3, g));
      v.line(rush.frequency, late, 330 * tune, 1.45, 1150 * tune, 2, 760 * tune, 3, 230 * tune);
      // Round and round, faster as it goes down.
      const swirl = v.osc('sine', 4, late, 3.02, v.gain(190, rush.frequency));
      v.line(swirl.frequency, late, 3.2 * tune, 3, 9 * tune);
      v.noise(late, 3.02, rush, tune).connect(roar);
    }
    // Glug, glug, glug.
    [2.12, 2.36, 2.57, 2.75, 2.9].forEach((at, i) => {
      const hz = 175 - i * 12, o = v.note('sine', hz, at, .7 - i * .1, .02, .13, village);
      v.line(o.frequency, at, hz, at + .11, hz * 2.1);
      const p = v.note('triangle', hz * 2, at, .3 - i * .04, .02, .1, village);
      v.line(p.frequency, at, hz * 2, at + .1, hz * 4);
    });
  },
  pump1(v) { motor(v, PUMP_HZ[1]); },
  pump2(v) { motor(v, PUMP_HZ[2]); },
  // The whole job has been leading up to this. Saw-toothed lips flapping on the end of a long pipe.
  burp(v) {
    const long = .9, g = v.gain(0), flap = v.gain(.58, g), pipe = v.gain(1, v.fat(2.4, flap));
    v.line(g.gain, 0, 0, .035, 1, .2, .75, .34, 1, .6, .85, .76, .95, .87, .5, long, 0);
    const lips = v.osc('sawtooth', 20, 0, long, v.gain(.42, flap.gain));
    v.line(lips.frequency, 0, 24, .2, 15, .36, 27, .62, 16, .78, 21, long, 9);
    // The pipe: a short echo that slides as the bubble comes up it.
    const bend = v.delay(.008, v.gain(.5, pipe));
    pipe.connect(bend);
    v.line(bend.delayTime, 0, .0095, .35, .0058, .7, .0082, long, .0105);
    const m = mouth(v, 300, 800, pipe);
    v.line(m.f1, 0, 250, .12, 420, .34, 720, .6, 470, .78, 560, long, 260);
    v.line(m.f2, 0, 620, .12, 900, .34, 1250, .6, 880, .78, 1020, long, 560);
    const throat = v.osc('sawtooth', 80, 0, long, m.feed), chest = v.osc('square', 40, 0, long, v.gain(.6, m.feed));
    const tune = [0, 68, .07, 108, .18, 80, .3, 134, .42, 96, .52, 122, .62, 84, .7, 106, .79, 72, long, 48];
    v.line(throat.frequency, ...tune);
    v.line(chest.frequency, ...tune.map((x, i) => i % 2 ? x / 2 : x));
    // Slowed-right-down noise makes the pitch waver, and full-speed noise makes it wet.
    v.noise(0, long, v.gain(9, throat.frequency), .0009);
    v.noise(0, long, v.gain(.22, m.feed), .5);
    const pop = v.note('sine', 120, long - .03, .5, .004, .09);
    v.line(pop.frequency, long - .03, 150, long + .05, 330);
    gull(v, .9, true);
  },
  // Hoo-RAY, from people of all sizes.
  cheer(v) {
    const next = sequence(5), crowd = v.filter('lowpass', 2600, .5);
    [123, 139, 165, 196, 233, 277, 330].forEach((hz, i) => {
      const at = next() * .09, small = 1 + i * .035, g = v.gain(0, v.pan((i % 2 ? 1 : -1) * (.15 + i * .09), crowd));
      const m = mouth(v, 330 * small, 820 * small, g), end = 1.2 + next() * .25;
      v.line(g.gain, at, 0, at + .05, .6, at + .26, .5, at + .31, .3, at + .4, 1, end - .4, .75, end, 0);
      v.line(m.f1, at + .27, 330 * small, at + .4, 620 * small, end, 420 * small);
      v.line(m.f2, at + .27, 820 * small, at + .42, 1700 * small, end, 1950 * small);
      const o = v.osc('sawtooth', hz, at, end + .01, m.feed);
      v.line(o.frequency, at, hz * .9, at + .1, hz, at + .28, hz * 1.04, at + .42, hz * 1.42, end - .35, hz * 1.36, end, hz * 1.02);
      v.osc('sine', 5 + next() * 1.5, at, end, v.gain(hz * .018, o.frequency));
    });
    for (const [side, hz, from] of [[-.45, 1050, .3], [.4, 1300, .37], [0, 860, .34]]) {
      const g = v.gain(0, v.pan(side)), f = v.filter('bandpass', hz, 1.3, g);
      let at = from;
      while (at < 1.5) {
        v.hit(g.gain, at, (.75 + next() * .5) * Math.min(1, (1.7 - at) * 1.6), .002, .05);
        at += .125 + next() * .045;
      }
      v.noise(from, at + .1, f);
    }
  },
  star(v, data) {
    const hz = 392 * Math.pow(2, PENTATONIC[Math.max(0, Math.min(8, Math.round(data) || 0))] / 12);
    for (const [type, ratio, peak, long] of [['triangle', 1, .8, .42], ['sine', 2, .25, .2]] as const) {
      const o = v.note(type, hz * ratio, 0, peak, .004, long);
      v.line(o.frequency, 0, hz * ratio * .9, .035, hz * ratio);
    }
  },
  // Ta ta ta TAAA.
  score(v) {
    brass(v, 392, 0, .13, .6);
    brass(v, 392, .15, .13, .6);
    brass(v, 523, .3, .2, .65);
    for (const [hz, peak] of [[262, .4], [392, .4], [523, .4], [659, .45]]) brass(v, hz, .53, .95, peak);
    for (const at of [0, .15, .3, .53]) v.puff('lowpass', 500, .8, at, .5, .002, .08);
  },
  reset(v) {
    [587, 494, 392].forEach((hz, i) => {
      v.note('triangle', hz, i * .11, .6 - i * .08, .006, .3);
      v.note('sine', hz / 2, i * .11, .3, .006, .3);
    });
  },
  tick(v) {
    v.puff('bandpass', 1100, 1.5, 0, 1, .001, .012);
    v.note('sine', 760, 0, .5, .001, .02);
  },
};

/** Schedules one one-shot at `when` on the context's clock. Its nodes clean themselves up. */
export function shot(ctx: BaseAudioContext, out: AudioNode, name: EventName, when: number, data = 0): void {
  try {
    const play = PLAY[name];
    if (!play || !Number.isFinite(when)) return;
    const kit = kitOf(ctx), at = Math.max(when, ctx.currentTime);
    let busy = 0, oldest: Voice | undefined;
    for (let i = kit.voices.length - 1; i >= 0; i--) {
      const v = kit.voices[i];
      // 'ended' should have cleared this one long ago.
      if (v.end < ctx.currentTime - 1) { v.dispose(); continue; }
      if (v.stolen || v.t0 > at || v.end <= at) continue;
      busy++;
      if (!oldest || v.t0 < oldest.t0) oldest = v;
    }
    if (busy >= CAP) oldest?.steal(at);
    const v = new Voice(ctx, kit, out, at, LEVEL[name]);
    try { play(v, data); } catch (e) { v.dispose(); throw e; }
  } catch { /* No sound is better than no game. */ }
}

// ---- The bed -------------------------------------------------------------------------------

/** One moving value in the bed. Speaks to the audio thread only when the value has moved. */
class Dial {
  private readonly param: AudioParam;
  private readonly step: number;
  private readonly glide: number;
  private last = NaN;
  constructor(param: AudioParam, step: number, glide: number) { this.param = param; this.step = step; this.glide = glide; }
  to(value: number, at: number) {
    if (value === this.last || (Math.abs(value - this.last) < this.step && value !== 0)) return;
    this.last = value;
    this.param.setTargetAtTime(value, at, this.glide);
  }
}

/** Wind, gulls, bell buoy, winch, slew, pumps and water. All of it runs for ever at some level. */
class BedGraph {
  private readonly harbour: Dial;
  private readonly wind: Dial;
  private readonly windHz: Dial;
  private readonly winch: Dial;
  private readonly winchHz: Dial;
  private readonly winchTop: Dial;
  private readonly clack: Dial;
  private readonly slew: Dial;
  private readonly slewHz: Dial;
  private readonly pump: Dial;
  private readonly pumpHz: Dial;
  private readonly water: Dial;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    const kit = kitOf(ctx);
    const gain = (value: number, to: AudioNode | AudioParam) => {
      const g = ctx.createGain();
      g.gain.value = value;
      if (to instanceof AudioParam) g.connect(to); else g.connect(to);
      return g;
    };
    const filter = (type: BiquadFilterType, hz: number, q: number, to: AudioNode) => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = hz; f.Q.value = q;
      f.connect(to);
      return f;
    };
    const osc = (type: OscillatorType, hz: number, to: AudioNode) => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = hz;
      o.connect(to); o.start();
      return o;
    };
    const loop = (buffer: AudioBuffer, rate: number, offset: number, to: AudioNode) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer; s.loop = true; s.playbackRate.value = rate;
      s.connect(to); s.start(0, offset);
    };

    const harbour = gain(0, out);
    loop(kit.harbour, 1, 0, gain(.05, filter('lowpass', 1500, .5, harbour)));
    const wind = gain(0, harbour), air = filter('bandpass', 380, .6, wind);
    loop(kit.noise, 1, 0, air);
    loop(kit.noise, .73, 3, air);
    // Slow breathing, on two clocks that never line up.
    osc('sine', .11, gain(70, air.frequency));
    osc('sine', .067, gain(90, air.frequency));

    const winch = gain(0, out), drum = filter('lowpass', 750, 1, winch), clack = gain(1, drum);
    const winchLow = osc('sawtooth', 92, gain(.5, clack)), winchTop = osc('triangle', 276, gain(.35, clack));
    const teeth = osc('triangle', 9, gain(.3, clack.gain));

    const slew = gain(0, out), oil = filter('lowpass', 420, 1, slew);
    const slewLow = osc('sawtooth', 68, oil);
    osc('sine', 4.3, gain(1.6, slewLow.frequency));

    const pump = gain(0, out), casing = filter('lowpass', 480, 1.2, pump), throb = gain(1, casing);
    const pumpLow = osc('sawtooth', PUMP_HZ[1], throb);
    osc('sine', 7.4, gain(.2, throb.gain));

    const water = gain(0, out), low = filter('bandpass', 420, 1, water), high = filter('bandpass', 1150, 1.4, gain(.6, water));
    loop(kit.noise, .9, 1, low);
    loop(kit.noise, 1.1, 5, high);
    osc('sine', 3.1, gain(150, high.frequency));
    osc('sine', 1.7, gain(90, low.frequency));

    this.harbour = new Dial(harbour.gain, .01, .8);
    this.wind = new Dial(wind.gain, .001, .5);
    this.windHz = new Dial(air.frequency, 3, .5);
    this.winch = new Dial(winch.gain, .0005, .07);
    this.winchHz = new Dial(winchLow.frequency, .3, .12);
    this.winchTop = new Dial(winchTop.frequency, .9, .12);
    this.clack = new Dial(teeth.frequency, .1, .12);
    this.slew = new Dial(slew.gain, .0005, .09);
    this.slewHz = new Dial(slewLow.frequency, .3, .15);
    this.pump = new Dial(pump.gain, .0005, .2);
    this.pumpHz = new Dial(pumpLow.frequency, .1, .05);
    this.water = new Dial(water.gain, .0005, .15);
  }

  /** Safe at 60 calls a second: no allocation, and no work when nothing has moved. */
  set(b: Bed, at: number) {
    const winch = unit(b.winch), slew = unit(b.slew), wind = unit(b.wind);
    this.harbour.to(HARBOUR[b.act] ?? .6, at);
    this.wind.to(.03 + wind * .07, at);
    this.windHz.to(360 + wind * 380, at);
    // A square root, so the slowest creep can still be heard.
    this.winch.to(Math.sqrt(winch) * .11, at);
    this.winchHz.to(84 + winch * 72, at);
    this.winchTop.to((84 + winch * 72) * 3.01, at);
    this.clack.to(5 + winch * 9, at);
    this.slew.to(slew * .1, at);
    this.slewHz.to(60 + slew * 16, at);
    this.pump.to(b.pump === 1 || b.pump === 2 ? .075 : 0, at);
    if (b.pump === 1 || b.pump === 2) this.pumpHz.to(PUMP_HZ[b.pump], at);
    this.water.to(unit(b.water) * .16, at);
  }
}

const CEILING = curve(x => Math.abs(x) < .6 ? x : Math.sign(x) * (.6 + .3 * Math.tanh((Math.abs(x) - .6) / .3)));
/** The way out: no DC, no hiss, a gentle limiter, and a soft ceiling that nothing can get past. */
function output(ctx: BaseAudioContext) {
  const input = ctx.createGain(), dc = ctx.createBiquadFilter(), warm = ctx.createBiquadFilter();
  const limit = ctx.createDynamicsCompressor(), ceiling = ctx.createWaveShaper(), fader = ctx.createGain();
  dc.type = 'highpass'; dc.frequency.value = 32; dc.Q.value = .7;
  warm.type = 'lowpass'; warm.frequency.value = 5500; warm.Q.value = .5;
  // Browsers turn a compressor's output up to make good: with these settings, by 3.8 dB.
  limit.threshold.value = -12; limit.knee.value = 10; limit.ratio.value = 6;
  limit.attack.value = .004; limit.release.value = .16;
  ceiling.curve = CEILING;
  input.connect(dc).connect(warm).connect(limit).connect(ceiling).connect(fader).connect(ctx.destination);
  return { input, fader: fader.gain };
}

// ---- Live ----------------------------------------------------------------------------------

/** How long a sound asked for while the browser is still waking the audio up stays worth playing. */
const FRESH_MS = 400;

export class Sound {
  private ctx?: AudioContext;
  private input?: AudioNode;
  private fader?: AudioParam;
  private beds?: BedGraph;
  private quiet = false;
  private failures = 0;
  /** Asked for before the audio was awake: the press that wakes it is also the START horn. */
  private readonly waiting: { name: EventName; data?: number; at: number }[] = [];
  /** The audio clock when last seen to move, and when that was. */
  private clock = -1;
  private moved = 0;

  /** Make this while the page loads. Opening the sound device stops everything for a fifth of a
      second, which nobody notices then and everybody would on the START press. */
  constructor() {
    try {
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => this.fade());
      samples();
      this.open();
    } catch { this.failures++; }
  }

  /** Call on every tap, click and key. Starts the sound the first time and revives it after that. */
  unlock(): void {
    try {
      const old = this.ctx;
      if (old && (old.state === 'closed' || (old.state === 'running' && this.stuck(4000)))) {
        // The sound device went away and took the clock with it. Start again.
        this.ctx = this.beds = this.input = this.fader = undefined;
        if (old.state !== 'closed') old.close().catch(() => { /* Gone already. */ });
      }
      if (this.failures >= 3) return;
      const ctx = this.ctx ?? this.open();
      if (!ctx) return;
      if (!this.input) this.wire(ctx);
      if (ctx.state !== 'running') ctx.resume().catch(() => { /* Next time. */ });
    } catch { this.failures++; }
  }

  private open() {
    const Context = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) { this.failures = 3; return; }
    const ctx = this.ctx = new Context({ latencyHint: 'interactive' });
    this.clock = -1; this.moved = performance.now();
    ctx.addEventListener('statechange', () => this.awake());
    return ctx;
  }

  private wire(ctx: AudioContext) {
    const { input, fader } = output(ctx);
    fader.value = this.quiet ? 0 : 1;
    this.beds = new BedGraph(ctx, input);
    this.input = input; this.fader = fader;
    this.awake();
  }

  /** The audio has just come up: play what was asked for a moment ago. */
  private awake() {
    if (this.ctx?.state !== 'running' || !this.input) return;
    this.moved = performance.now();
    const late = this.waiting.splice(0);
    for (const w of late) if (performance.now() - w.at < FRESH_MS) this.play(w.name, w.data);
  }

  /** True when the context says it runs but its clock has stood still for `ms`. */
  private stuck(ms: number) {
    const now = performance.now(), t = this.ctx!.currentTime;
    if (t !== this.clock) { this.clock = t; this.moved = now; return false; }
    return now - this.moved > ms;
  }

  play(name: EventName, data?: number): void {
    try {
      if (this.quiet) return;
      const ctx = this.ctx;
      if (!ctx) return;
      // Nothing may be scheduled on a clock that is not moving: it would pile up and never end.
      if (!this.input || ctx.state !== 'running') {
        if (this.waiting.length > 3) this.waiting.shift();
        this.waiting.push({ name, data, at: performance.now() });
        return;
      }
      if (this.stuck(1000)) return;
      shot(ctx, this.input, name, ctx.currentTime + .005, data);
    } catch { /* Silent. */ }
  }

  bed(b: Bed): void {
    try {
      const ctx = this.ctx;
      if (!ctx || !this.beds || ctx.state !== 'running' || this.stuck(1000)) return;
      this.beds.set(b, ctx.currentTime);
    } catch { /* Silent. */ }
  }

  private fade() {
    try {
      const on = !this.quiet && !(typeof document !== 'undefined' && document.hidden);
      if (this.ctx && this.fader) this.fader.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, .03);
    } catch { /* Silent. */ }
  }
  set muted(v: boolean) { this.quiet = v; this.fade(); }
  get muted(): boolean { return this.quiet; }
  /** 'running' when it can be heard, 'suspended' or 'interrupted' until the next unlock(), 'unavailable'
      if this browser has no sound. */
  get state(): string { return this.ctx?.state ?? (this.failures >= 3 ? 'unavailable' : 'none'); }
}

// ---- Offline -------------------------------------------------------------------------------

/** The same sounds through the same limiter, as fast as the computer can make them. Stereo.
    With no `beds` there is no harbour, only the one-shots. */
export async function renderTrack(
  events: { t: number; name: EventName; data?: number }[], beds: { t: number; bed: Bed }[],
  seconds: number, sampleRate = 48000,
): Promise<AudioBuffer> {
  // A browser's limiter starts closed and takes a moment to open. Let it, then cut that moment off.
  const lead = Math.round(.4 * sampleRate), length = Math.max(1, Math.ceil(seconds * sampleRate));
  const ctx = new OfflineAudioContext(2, lead + length, sampleRate);
  const { input } = output(ctx), zero = lead / sampleRate;
  const graph = beds.length ? new BedGraph(ctx, input) : undefined;
  const shots = [...events].sort((p, q) => p.t - q.t), moves = [...beds].sort((p, q) => p.t - q.t);
  let shotAt = 0, moveAt = 0;
  const schedule = (until: number) => {
    // The first bed starts with the lead, so the track opens with the harbour already there.
    for (; moveAt < moves.length && moves[moveAt].t < until; moveAt++) {
      const m = moves[moveAt];
      graph?.set(m.bed, m.t > 0 ? zero + m.t : 0);
    }
    for (; shotAt < shots.length && shots[shotAt].t < until; shotAt++) {
      const e = shots[shotAt];
      shot(ctx, input, e.name, zero + e.t, e.data);
    }
  };
  // A second at a time, so finished sounds are cleared away as it goes. All at once, a three-minute
  // track carries thousands of silent nodes through every sample. Firefox cannot pause a render.
  if (typeof ctx.suspend === 'function') {
    schedule(1);
    for (let t = 1; t < seconds; t++) {
      ctx.suspend(t).then(() => { schedule(t + 1); return ctx.resume(); }).catch(() => { /* Past the end. */ });
    }
  } else schedule(Infinity);
  const whole = await ctx.startRendering(), track = ctx.createBuffer(2, length, sampleRate);
  for (const side of [0, 1]) track.copyToChannel(whole.getChannelData(side).subarray(lead), side);
  return track;
}
