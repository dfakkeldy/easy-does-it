// Leaves the booth running in real time with nobody looking after it: node test/soak.mjs 60 [out-folder] [--slow]
// Visitors wander up, play, mash, or walk away half way through. It checks that the game always comes back to START,
// that memory and speed hold steady, and that nothing breaks. It ends with one full game played with real key presses.
// --slow runs it at 30 frames a second, which is easier on a computer that is doing something else.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { lock, open, unlock } from '../tools/browser.mjs';
const [minutes = 60, out = 'test-results/soak'] = process.argv.slice(2).filter(a => a !== '--slow').map((a, i) => i ? a : +a), slow = process.argv.includes('--slow');
mkdirSync(out, { recursive: true }); writeFileSync(out + '/log.jsonl', '');
await lock(`unattended run, ${minutes} minutes`);
const { page, browser, problems } = await open({ width: 960, height: 540, query: 'window&mute' + (slow ? '&fps=30' : '') });
const wait = ms => new Promise(r => setTimeout(r, ms)), t0 = Date.now(), min = () => (Date.now() - t0)/60000;
let seed = 11; const rnd = () => (seed = (seed*1664525 + 1013904223) >>> 0)/4294967296;
let loads = 0; page.on('load', () => loads++);
const tally = { played: 0, left: 0, mashed: 0, finished: 0, slowestReset: 0 }, heap = [], pace = [], gpu = [], median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const state = () => page.evaluate(() => booth.state());
const cdp = await page.context().newCDPSession(page);
async function note(what) {
  await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
  const m = await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0), s = await state(), g = await page.evaluate(() => { const i = booth.world.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length }; });
  heap.push(m/1e6); gpu.push(g.geometries + g.textures); pace.push(...s.pace);
  appendFileSync(out + '/log.jsonl', JSON.stringify({ minute: +min().toFixed(1), what, heapMB: +(m/1e6).toFixed(1), ...g, act: s.act, plays: s.plays, pace: s.pace.slice(-3), scale: s.scale, loads, problems: problems.length }) + '\n');
}
const keys = { left: 'ArrowLeft', right: 'ArrowRight', main: ' ' };
async function visit(kind, stay) {
  await page.keyboard.press('Enter'); tally[kind]++;
  let down = ''; const set = async w => { if (w === down) return; if (down) await page.keyboard.up(keys[down]); if (w) await page.keyboard.down(keys[w]); down = w; };
  const from = Date.now(); let i = 0;
  while (Date.now() - from < stay*1000) {
    const s = await page.evaluate(() => ({ act: booth.sim.act, p: booth.sim.prompt, d: booth.sim.panel.cable - booth.sim.panel.at }));
    if (s.act === 'score') { tally.finished++; break; }
    if (s.act === 'attract') break;
    const on = ++i % 5 < 2;
    if (kind === 'mashed') await set(['left', 'right', 'main', ''][Math.floor(rnd()*4)]);
    else await set({ right: 'right', touchright: 'right', 'tilt-right': 'right', left: 'left', touchleft: 'left', 'tilt-left': 'left', lower: 'main', push: 'main', pushing: 'main', tap: on ? 'main' : '', lock: on ? 'main' : '', power: on ? 'main' : '', flush: on ? 'main' : '', cable: on ? (s.d > 0 ? 'right' : s.d < 0 ? 'left' : 'main') : '' }[s.p] ?? '');
    await wait(100);
  }
  await set('');
  // Walk away. It has to get back to START without help.
  const left = Date.now(); while ((await state()).act !== 'attract') { if (Date.now() - left > 60e3) throw new Error('did not reset within a minute'); await wait(250); }
  tally.slowestReset = Math.max(tally.slowestReset, (Date.now() - left)/1000);
}
let error = '';
try {
  await wait(3000); await note('start');
  let nextNote = 2;
  while (min() < minutes - Math.min(2.5, minutes*.4)) {
    const r = rnd();
    if (r < .45) await wait(1000*(10 + rnd()*50)); else if (r < .7) await visit('left', 5 + rnd()*70); else if (r < .85) await visit('mashed', 15 + rnd()*60); else await visit('played', 200);
    if (min() > nextNote) { await note('check'); await page.screenshot({ path: `${out}/at-${String(Math.round(min())).padStart(2, '0')}-min.png` }); nextNote = min() + minutes/10; }
  }
  await note('before the last game'); await visit('played', 200); await note('end'); await page.screenshot({ path: out + '/end.png' });
} catch (e) { error = e.message; await page.screenshot({ path: out + '/error.png' }).catch(() => {}); }
await browser.close(); unlock();
const grew = heap.at(-1) - heap[Math.min(1, heap.length - 1)], ok = !error && !problems.length && !loads && grew < 8 && gpu.at(-1) <= gpu[Math.min(2, gpu.length - 1)] && median(pace) < (slow ? 40 : 22);
const report = { ok, minutes: +min().toFixed(1), ...tally, slowestReset: +tally.slowestReset.toFixed(1), heapMB: heap.map(h => +h.toFixed(1)), typicalFrameMs: median(pace), slowestFrameAverageMs: Math.max(...pace), geometriesAndTextures: gpu, reloads: loads, problems, error };
writeFileSync(out + '/report.json', JSON.stringify(report, null, 1)); console.log(JSON.stringify(report, null, 1)); process.exit(ok ? 0 : 1);
