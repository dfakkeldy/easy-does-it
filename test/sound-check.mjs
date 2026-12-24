// Renders every one-shot, and a 20 second scene, through the real limiter in headless Edge.
// Fails if any sound is missing, silent, clipped, off centre (DC) or longer than 4 seconds, if burp
// and flush are not the loudest and tick the quietest, or if the live Sound class throws or leaks.
//   node test/sound-check.mjs              check
//   node test/sound-check.mjs --wav DIR    check, and save a WAV of each sound in DIR
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = process.argv.includes('--wav') ? process.argv[process.argv.indexOf('--wav') + 1] : null;
if (dir) mkdirSync(dir, { recursive: true });

// The names come from the contract, so a new event with no sound fails here.
const types = readFileSync(join(root, 'src/types.ts'), 'utf8');
const names = [...types.slice(types.indexOf('EventName')).split(';')[0].matchAll(/'([\w-]+)'/g)].map(m => m[1]);

const bundle = await build({
  entryPoints: [join(root, 'src/sound.ts')], bundle: true, write: false, format: 'iife', globalName: 'S', target: 'es2022',
});
const browser = await chromium.launch({
  executablePath: process.env.EDGE ?? '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  headless: true, args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'],
});
const failures = [];
const fail = (ok, text) => { if (!ok) failures.push(text); };
try {
  const page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(() => {
    /** Renders, measures, and hands the samples back only when they are wanted. */
    window.measure = async (events, beds, seconds, want) => {
      const b = await S.renderTrack(events, beds, seconds), L = b.getChannelData(0), R = b.getChannelData(1);
      const rate = b.sampleRate, N = L.length;
      let peak = 0, sum = 0, dc = 0, first = -1, last = 0, bad = false;
      for (let i = 0; i < N; i++) {
        const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
        if (!Number.isFinite(L[i] + R[i])) { bad = true; break; }
        if (a > peak) peak = a;
        if (a > .001) { if (first < 0) first = i; last = i; }
      }
      if (first < 0) first = 0;
      const n = Math.max(1, last - first);
      for (let i = first; i < last; i++) { const m = (L[i] + R[i]) / 2; sum += m * m; dc += m; }
      let wav = null;
      if (want) {
        const pcm = new Int16Array(N * 2);
        for (let i = 0; i < N; i++) { pcm[2 * i] = L[i] * 32767; pcm[2 * i + 1] = R[i] * 32767; }
        const bytes = new Uint8Array(pcm.buffer), part = [];
        for (let i = 0; i < bytes.length; i += 32768) part.push(String.fromCharCode(...bytes.subarray(i, i + 32768)));
        wav = btoa(part.join(''));
      }
      // Loudest tenth of a second, less the bass that ears and small speakers mostly miss.
      let y = 0, was = 0, run = 0, loud = 0;
      const w = rate / 10 | 0, ear = new Float32Array(N), k = Math.exp(-2 * Math.PI * 500 / rate);
      for (let i = 0; i < N; i++) {
        const m = (L[i] + R[i]) / 2;
        y = k * (y + m - was); was = m; ear[i] = y * y;
        run += ear[i] - (i >= w ? ear[i - w] : 0);
        if (run > loud) loud = run;
      }
      return { peak, rms: Math.sqrt(sum / n), loud: Math.sqrt(loud / w), dc: Math.abs(dc / n), seconds: last / rate, bad, rate, wav };
    };
  });
  const save = (name, r) => {
    if (!dir) return;
    const pcm = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(r.rate, 24); h.writeUInt32LE(r.rate * 4, 28);
    h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    writeFileSync(join(dir, `${name}.wav`), Buffer.concat([h, pcm]));
  };
  const db = x => (20 * Math.log10(Math.max(x, 1e-6))).toFixed(1).padStart(6);
  const row = (name, r) => console.log(`${name.padEnd(16)} peak ${r.peak.toFixed(3)}  rms ${db(r.rms)} dB  loud ${db(r.loud)} dB  ${r.seconds.toFixed(2)} s`);

  const all = {};
  for (const name of names) {
    const r = all[name] = await page.evaluate(([n, want]) => measure([{ t: 0, name: n }], [], 4.5, want), [name, !!dir]);
    row(name, r); save(name, r);
    fail(!r.bad, `${name}: not a number`);
    fail(r.peak > .01, `${name}: silent (peak ${r.peak.toFixed(4)})`);
    fail(r.peak < .95, `${name}: clips (peak ${r.peak.toFixed(3)})`);
    fail(r.dc < .003, `${name}: off centre (${r.dc.toFixed(4)})`);
    fail(r.seconds < 4, `${name}: ${r.seconds.toFixed(2)} s long`);
  }
  const order = names.toSorted((a, b) => all[a].loud - all[b].loud), top = order.slice(-2);
  fail(order[0] === 'tick', `tick should be the quietest, not ${order[0]}`);
  fail(top.includes('burp') && top.includes('flush'), `burp and flush should be the loudest, not ${top}`);

  // Twenty seconds of a game squeezed together, with everything in the bed moving.
  const scene = await page.evaluate(want => {
    const beds = [];
    for (let i = 0; i < 1200; i++) {
      const t = i / 60, act = t < 9 ? 'crane' : t < 11 ? 'grout' : t < 13 ? 'electric' : 'flush';
      beds.push({ t, bed: {
        act, winch: t > 2.5 && t < 7 ? .5 + .5 * Math.sin(t) ** 2 : 0, slew: t > .6 && t < 2.4 ? 1 : 0,
        wind: .3 + .3 * Math.sin(t * .8), pump: t < 14.5 ? 0 : t < 16.5 ? 1 : 2, water: t > 13.6 && t < 18.5 ? 1 : 0,
      } });
    }
    const events = [[0, 'start'], [1.4, 'gust'], [2.2, 'bonk'], [4, 'stopcall'], [4.6, 'goodstop'], [5.5, 'inhole'],
      [7, 'touchdown-soft'], [8.4, 'slings-off'], [9.2, 'grout'], [11, 'lock'], [11.5, 'plug'], [12, 'power'],
      [13.2, 'flush'], [14.5, 'pump1'], [16, 'pump2'], [16.8, 'burp'], [17.9, 'cheer'], [19, 'star', 8],
    ].map(([t, name, data]) => ({ t, name, data }));
    return measure(events, beds, 20, want);
  }, !!dir);
  row('(20 s scene)', scene); save('scene-20s', scene);
  fail(!scene.bad && scene.peak > .1 && scene.peak < .95, `scene: peak ${scene.peak}`);
  const crush = await page.evaluate(ns => measure(ns.map(name => ({ t: 0, name })), [], 4.5, false), names);
  row('(all at once)', crush);
  fail(!crush.bad && crush.peak < .95, `all at once: peak ${crush.peak}`);

  // Live: hammer it, then make sure every node that was started is let go again.
  const live = await page.evaluate(async ns => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let most = 0;
    const connect = AudioNode.prototype.connect, disconnect = AudioNode.prototype.disconnect, seen = new Set();
    AudioNode.prototype.connect = function (...a) { seen.add(this); return connect.apply(this, a); };
    AudioNode.prototype.disconnect = function (...a) { seen.delete(this); return disconnect.apply(this, a); };
    const s = new S.Sound(), errors = [];
    const bed = { winch: 0, slew: 0, wind: .3, pump: 0, water: 0, act: 'crane' };
    try {
      s.play('start'); s.bed(bed); s.unlock();
      for (let i = 0; i < 40 && s.state !== 'running'; i++) await wait(50);
      await wait(900);
      const base = seen.size;
      s.play('grout'); const one = seen.size - base;
      await wait(1500);
      for (let i = 0; i < 60; i++) s.play('grout');
      await wait(300);
      if (seen.size - base > 24 * one) errors.push(`${(seen.size - base) / one} one-shots at once`);
      for (let i = 0; i < 90; i++) {
        s.unlock(); bed.winch = i % 10 / 10; s.bed(bed);
        s.play(ns[i % ns.length], i % 9); s.play('burp');
        most = Math.max(most, seen.size - base);
        await wait(16);
      }
      s.muted = true; s.play('burp'); s.muted = false;
      s.play('nonsense'); s.play('star', NaN); s.bed({ winch: NaN, slew: Infinity, act: 'nowhere' });
      await wait(4500);
      const left = seen.size - base, state = s.state;
      AudioNode.prototype.connect = connect; AudioNode.prototype.disconnect = disconnect;
      // No audio at all: nothing may throw.
      const real = globalThis.AudioContext;
      for (const fake of [undefined, class { constructor() { throw new Error('blocked'); } }]) {
        globalThis.AudioContext = fake;
        const q = new S.Sound();
        for (let i = 0; i < 5; i++) { q.unlock(); q.play('burp'); q.bed(bed); q.muted = !q.muted; }
        if (q.state !== 'unavailable') errors.push(`state ${q.state} with no audio`);
      }
      globalThis.AudioContext = real;
      return { left, state, most, errors };
    } catch (e) { return { errors: [String(e)] }; }
  }, names);
  console.log('live:', JSON.stringify(live));
  fail(live.errors.length === 0, `live: ${live.errors}`);
  fail(live.state === 'running', `live: state ${live.state}`);
  fail(live.left === 0, `live: ${live.left} nodes never let go`);
} finally { await browser.close(); }

for (const f of failures) console.error('FAIL', f);
console.log(failures.length ? `${failures.length} failed` : `ok: ${names.length} sounds`);
process.exit(failures.length ? 1 : 0);
