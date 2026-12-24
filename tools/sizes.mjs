// The same six moments on every shape of screen, and a check that no words or buttons fall off the edge or overlap.
import { mkdirSync } from 'node:fs';
import { lock, open, unlock } from './browser.mjs';
const out = 'test-results/sizes'; mkdirSync(out, { recursive: true });
const SIZES = { wide: [1920, 1080], laptop: [1366, 768], square: [1024, 768], ultrawide: [2560, 1080], tall: [1080, 1920], phone: [390, 844], sideways: [844, 390] };
const MOMENTS = [['start', 's.t > 3'], ['stop', "s.prompt === 'stop' && s.crane.stopAge > .4"], ['tap', "s.prompt === 'tap'"], ['pipe', "s.act === 'pipe' && s.pipes.drop >= 1"], ['cable', "s.panel.n === 1 && s.panel.rest <= 0"], ['burp', 's.flushAt > 8.6'], ['score', "s.act === 'score' && s.t > 4.5"]];
await lock('layout on seven screen shapes');
const { browser, page: first } = await open({ width: 800, height: 600 }); await first.close();
let bad = 0;
for (const batch of [['wide', 'laptop', 'square', 'phone'], ['ultrawide', 'tall', 'sideways']]) await Promise.all(batch.map(async name => {
  const [width, height] = SIZES[name], c = await browser.newContext({ viewport: { width, height } }), page = await c.newPage();
  const { GAME } = await import('./browser.mjs'); await page.goto(GAME + '?manual&mute'); await page.waitForFunction(() => document.body.classList.contains('ready'));
  for (const [what, test] of MOMENTS) {
    if (what === 'stop') await page.evaluate(() => booth.sim.press());
    const issues = await page.evaluate(test => {
      const f = new Function('s', 'return ' + test); let n = 0; while (!f(booth.sim) && n++ < 9000) booth.advance(1/60, 'pilot'); booth.advance(1/60, 'pilot');
      if (!f(booth.sim)) return ['never reached this moment, it is showing ' + booth.sim.act];
      const seen = e => { const s = getComputedStyle(e); return s.visibility !== 'hidden' && +s.opacity > .1; }, out = [];
      const all = [...document.querySelectorAll('#line,#sub,#left,#main,#right,#start,#blurb,#attract h1,#steps,#depth-text,#sheet,#fact b,#gap,#again,#rank,#board .box,#stopsign,#burp b,#safety')].filter(e => seen(e) && (!e.closest('.off')));
      for (const e of all) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)) out.push(`${e.id || e.tagName} off the edge ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`); if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth) out.push((e.id || e.tagName) + ' text too wide'); }
      const hit = (a, b) => { const p = document.querySelector(a), q = document.querySelector(b); if (!p || !q || !seen(p) || !seen(q) || p.closest('.off') || q.closest('.off')) return; const x = p.getBoundingClientRect(), y = q.getBoundingClientRect(); if (x.left < y.right - 2 && y.left < x.right - 2 && x.top < y.bottom - 2 && y.top < x.bottom - 2) out.push(a + ' overlaps ' + b); };
      hit('#words', '#steps'); hit('#board .box', '#pads'); hit('#board .box', '#top'); hit('#depth-text', '#pads'); hit('#start', '#blurb'); hit('#safety', '#pads'); hit('#safety', '#depth-text'); hit('#safety', '#start');
      return out;
    }, test);
    await page.screenshot({ path: `${out}/${name}-${what}.png` });
    if (issues.length) { bad++; console.log(name, what, issues.join('; ')); }
  }
  await c.close();
}));
await browser.close(); unlock(); console.log(bad ? `${bad} moments need a look` : 'every shape fits'); process.exit(bad ? 1 : 0);
