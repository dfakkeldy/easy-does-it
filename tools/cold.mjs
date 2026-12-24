// Lets a helper who knows nothing about the game play it: they see the screen, they get a hand, nothing else.
//   node tools/cold.mjs serve 7801 touch out-folder      (touch, mouse, keys or pad)
//   node tools/cold.mjs 7801 look | press <x,y | key | stick-left | button> <seconds> | drag <x,y> <x,y> <seconds> | wait <seconds>
// Time in the game only moves while they act, plus a second and a half of thinking before each new decision.
// If the screen changes while they are holding something, they get to see it after 0.45 s, about as fast as a person.
import http from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
const [cmd, ...rest] = process.argv.slice(2);
if (cmd !== 'serve') {
  const r = await fetch(`http://127.0.0.1:${cmd}/`, { method: 'POST', body: JSON.stringify(rest) });
  console.log(await r.text()); process.exit(r.ok ? 0 : 1);
}
const { lock, open } = await import('./browser.mjs');
const [port, mode, out] = rest;
mkdirSync(out, { recursive: true });
await lock('a cold play');
const { page, browser, problems } = await open({ width: 1366, height: 768, touch: mode === 'touch', query: 'manual&mute' });
const cdp = await page.context().newCDPSession(page);
await page.evaluate(() => {
  const pad = window.fakePad = { connected: false, id: 'Test pad', index: 0, mapping: 'standard', axes: [0,0,0,0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => pad.connected ? [pad] : [];
  booth.advance(3);
});
let n = 0, held = null, total = 0;
const journal = [];
async function hand(on, where) {
  if (/^\d+,\d+$/.test(where)) {
    const [x, y] = where.split(',').map(Number);
    if (mode === 'touch') await cdp.send('Input.dispatchTouchEvent', { type: on ? 'touchStart' : 'touchEnd', touchPoints: on ? [{ x, y }] : [] });
    else { await page.mouse.move(x, y); await page.mouse[on ? 'down' : 'up'](); }
  } else if (/^(stick|button)/.test(where)) {
    await page.evaluate(([on, w]) => { fakePad.connected = true; if (w === 'button') fakePad.buttons[0] = { pressed: on, value: on ? 1 : 0 }; else { const [i, v] = { 'stick-left': [0,-1], 'stick-right': [0,1], 'stick-up': [1,-1], 'stick-down': [1,1] }[w]; fakePad.axes[i] = on ? v : 0; } }, [on, where]);
  } else await page.keyboard[on ? 'down' : 'up'](where === 'Space' ? ' ' : where);
}
const run = (seconds, watch) => page.evaluate(([seconds, watch]) => {
  const first = booth.sim.prompt + booth.sim.act; let t = 0, seen = -1;
  while (t < seconds) { booth.advance(1/30); t += 1/30; if (watch && seen < 0 && booth.sim.prompt + booth.sim.act !== first) seen = t; if (seen >= 0 && t - seen > .45) return { t, cut: true }; }
  return { t, cut: false };
}, [seconds, watch]);
async function shot() { const path = `${out}/${String(++n).padStart(3, '0')}.png`; await page.screenshot({ path }); return path; }
let quick = false;
async function handle([what, ...a]) {
  {
    let note = '';
    if (what !== 'look') {
      if (held && !(what === 'press' && a[0] === held)) { await hand(false, held); held = null; }
      if (!quick && !held && what !== 'wait') total += (await run(1.5, false)).t;
      const secs = Math.min(8, Math.max(.05, +a.at(-1) || .2));
      if (what === 'press') {
        if (held !== a[0]) await hand(true, a[0]);
        held = a[0]; const r = await run(secs, true); total += r.t; quick = r.cut;
        if (r.cut) note = 'The screen changed while you were still holding. You are STILL HOLDING it now. Press the same thing again to keep holding, or do anything else to let go.';
        else { await hand(false, held); held = null; total += (await run(.25, false)).t; }
      } else if (what === 'drag') {
        const [x, y] = a[0].split(',').map(Number), [u, v] = a[1].split(',').map(Number);
        const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        if (mode === 'touch') await touch('touchStart', x, y); else { await page.mouse.move(x, y); await page.mouse.down(); }
        for (let i = 1; i <= 6; i++) { const X = x+(u-x)*i/6, Y = y+(v-y)*i/6; if (mode === 'touch') await touch('touchMove', X, Y); else await page.mouse.move(X, Y); total += (await run(secs/6, false)).t; }
        if (mode === 'touch') await touch('touchEnd'); else await page.mouse.up(); quick = false;
      } else if (what === 'wait') { const r = await run(secs, true); total += r.t; quick = r.cut; }
      else return 'Not something you can do. Use look, press, drag or wait.';
    }
    const path = await shot(), s = await page.evaluate(() => booth.state());
    journal.push({ n, did: [what, ...a].join(' '), clock: +total.toFixed(1), act: s.act, prompt: s.prompt, played: s.played, points: s.points });
    writeFileSync(`${out}/journal.json`, JSON.stringify({ mode, problems, journal }, null, 1));
    return `${path}\n${total.toFixed(0)} seconds since you walked up. ${note}`;
  }
}
let queue = Promise.resolve();
http.createServer((req, res) => {
  let body = ''; req.on('data', d => body += d); req.on('end', () => {
    queue = queue.then(async () => {
      const a = JSON.parse(body || '[]');
      if (a[0] === 'quit') { res.end('bye'); await browser.close(); process.exit(0); }
      try { res.end(await handle(a)); } catch (e) { res.statusCode = 500; res.end('It broke: ' + e.message); }
    });
  });
}).listen(+port, '127.0.0.1', () => console.log('ready on ' + port));
