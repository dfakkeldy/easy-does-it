// Plays the whole game in real time with one real kind of control: node test/play.mjs mouse|touch|keys|pad|drag
// Events go through the browser the way a person's would. The controller is a stand-in: the browser is told one is plugged in.
import { mkdirSync } from 'node:fs';
import { lock, open, unlock } from '../tools/browser.mjs';
const kinds = process.argv.slice(2).filter(a => /^[a-z]+$/.test(a)); if (!kinds.length) kinds.push('mouse', 'touch', 'keys', 'pad', 'drag');
mkdirSync('test-results/play', { recursive: true });
await lock('real-time play with ' + kinds.join(', '));
const wait = ms => new Promise(r => setTimeout(r, ms));
// Small windows side by side keep all of them well above 30 frames a second at once.
const results = await Promise.all(kinds.map(async kind => {
  const { page, browser, problems } = await open({ width: 1280, height: 720, touch: kind === 'touch' || kind === 'drag', query: 'window&mute' });
  const cdp = await page.context().newCDPSession(page);
  if (kind === 'pad') await page.evaluate(() => { const p = window.fakePad = { connected: true, id: 'Test', index: 0, mapping: 'standard', axes: [0,0,0,0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [p]; });
  const at = async sel => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width/2, b.y + b.height/2]; };
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
  let down = '';
  const drag0 = [640, 330];
  async function set(want) {
    if (want === down) return;
    if (kind === 'mouse') { if (down) await page.mouse.up(); if (want) { await page.mouse.move(...await at('#' + want)); await page.mouse.down(); } }
    if (kind === 'touch') { if (down) await touch('touchEnd', []); if (want) await touch('touchStart', [await at('#' + want)]); }
    if (kind === 'keys') { const key = { left: 'ArrowLeft', right: 'ArrowRight', main: ' ' }; if (down) await page.keyboard.up(key[down]); if (want) await page.keyboard.down(key[want]); }
    if (kind === 'pad') await page.evaluate(w => { fakePad.axes[0] = w === 'left' ? -1 : w === 'right' ? 1 : 0; fakePad.buttons[0] = { pressed: w === 'main', value: w === 'main' ? 1 : 0 }; }, want);
    if (kind === 'drag') { // Drag on the picture; where a drag means nothing, use the buttons.
      if (down) await touch('touchEnd', []);
      const act = await page.evaluate(() => booth.sim.act);
      if (want === 'main' && act !== 'crane') await touch('touchStart', [await at('#main')]);
      else if (want) { await touch('touchStart', [drag0]); await touch('touchMove', [[drag0[0] + (want === 'left' ? -90 : want === 'right' ? 90 : 0), drag0[1] + (want === 'main' ? 110 : 0)]]); }
    }
    down = want;
  }
  await wait(1200);
  if (kind === 'mouse') { await page.mouse.click(...await at('#start')); } else if (kind === 'touch' || kind === 'drag') { await touch('touchStart', [await at('#start')]); await touch('touchEnd', []); }
  else if (kind === 'keys') await page.keyboard.press('Enter'); else { await set('main'); await wait(120); await set(''); }
  const t0 = Date.now(), seen = {}; let s, first = 0, tap = 0;
  while (Date.now() - t0 < 200e3) {
    s = await page.evaluate(() => ({ act: booth.sim.act, prompt: booth.sim.prompt, d: booth.sim.panel.cable - booth.sim.panel.at, low: booth.sim.crane.lowered }));
    seen[s.act] ??= +((Date.now() - t0)/1000).toFixed(1);
    if (!first && s.low > 0) { first = s.low; }
    if (s.act === 'score' || s.act === 'attract') break;
    tap = (tap + 1) % 5;
    const on = tap < 2;
    if (kind === 'drag' && s.prompt === 'cable') {     // Pull the plug onto the right hole.
      const n = await page.evaluate(() => booth.sim.panel.cable), a = await at('#hand .plug'), b = await at(`.socket[data-socket="${n}"] .hole`);
      await touch('touchStart', [a]); for (let i = 1; i <= 5; i++) { await touch('touchMove', [[a[0] + (b[0]-a[0])*i/5, a[1] + (b[1]-a[1])*i/5]]); await wait(30); } await touch('touchEnd', []); await wait(300); continue;
    }
    await set({ right: 'right', touchright: 'right', 'tilt-right': 'right', left: 'left', touchleft: 'left', 'tilt-left': 'left', lower: 'main', push: on || s.prompt !== 'push' ? 'main' : '', pushing: 'main',
      tap: on ? 'main' : '', lock: on ? 'main' : '', power: on ? 'main' : '', flush: on ? 'main' : '', cable: on ? (s.d > 0 ? 'right' : s.d < 0 ? 'left' : 'main') : '' }[s.prompt] ?? '');
    await wait(90);
  }
  await set(''); await wait(3500);
  await page.screenshot({ path: `test-results/play/${kind}-score.png` });
  const end = await page.evaluate(() => booth.state());
  await browser.close();
  return { kind, act: end.act, first, played: end.played, total: end.total, points: end.points, pace: end.pace, scale: end.scale, seen, problems };
}));
unlock();
let bad = 0;
for (const r of results) { const ok = r.act === 'score' && r.first > 1 && r.first < 20 && !r.problems.length; bad += !ok; console.log(ok ? 'ok  ' : 'BAD ', JSON.stringify(r)); }
process.exit(bad ? 1 : 0);
