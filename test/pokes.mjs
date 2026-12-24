// The rude things children do to a booth. Each was once a real bug. Runs in about 20 seconds.
import { lock, open, unlock } from '../tools/browser.mjs';
await lock('poking at the buttons, about 20 s');
const { page, browser, problems } = await open({ width: 1024, height: 640, touch: true });
const cdp = await page.context().newCDPSession(page), out = [];
const touch = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const run = (s, who) => page.evaluate(([s, who]) => booth.advance(s, who || undefined), [s, who]);
const until = test => page.evaluate(test => { const f = new Function('s', 'return ' + test); let n = 0; while (!f(booth.sim) && n++ < 12000) booth.advance(1/60, 'pilot'); booth.advance(1/60, { side: 0, main: 0, up: 0 }); return booth.state(); }, test);
const middle = async sel => { const b = await page.locator(sel).boundingBox(); return [b.x + b.width/2, b.y + b.height/2]; };
const check = (what, ok, saw) => out.push([ok, what, saw]);
const fresh = async () => { await page.evaluate(() => { booth.sim.reset(); booth.sim.press(); }); await run(.2); };

await touch(500, 300); await run(.1); let s = await run(.1); check('A touch anywhere starts the game', s.act === 'crane', s.act);
for (let i = 0; i < 45; i++) { await touch(500, 300); s = await run(1); } check('Tapping only the picture keeps the game going', s.act !== 'attract', s.act + ' after 45 s');
await fresh(); for (let i = 0; i < 45; i++) { await page.keyboard.press('x'); s = await run(1); } check('A key the game does not use still counts as somebody there', s.act !== 'attract', s.act);
await fresh(); for (const k of ['r', 'm', 'f', 'F1', 'F5', 'Control+p', 'Control+s', 'Tab']) await page.keyboard.press(k); s = await run(.2);
check('Stray letters and browser keys do not reset the game', s.act === 'crane', s.act); check('Plain M does not touch the sound', await page.evaluate(() => localStorage.getItem('booth-muted')) === null, 'changed');
await page.keyboard.press('Shift+R'); s = await run(.2); check('Shift+R is the staff reset', s.act === 'attract', s.act);
await fresh(); s = await until("s.act === 'electric' && s.card > 1 && s.card < 1.8"); await touch(...await middle('#main')); s = await run(.3); check('The tap that clears a card does not also lock the power', !await page.evaluate(() => booth.sim.panel.locked), s.prompt);
s = await until("s.act === 'electric' && s.card === 0 && s.t > .2"); await touch(...await middle('#main')); s = await run(.2); check('A very quick tap on LOCK works', await page.evaluate(() => booth.sim.panel.locked), s.prompt);
await until("s.panel.locked && s.panel.rest <= 0"); await page.waitForTimeout(250);
const cable = await page.evaluate(() => booth.sim.panel.cable); await touch(...await middle(`.socket[data-socket="${cable}"] .hole`)); s = await run(.2); check('Tapping the middle of the matching socket plugs it in', await page.evaluate(() => booth.sim.panel.n) === 1, s.prompt);
await fresh(); await until("s.panel.locked && s.panel.rest <= 0"); await page.waitForTimeout(250);
{ const n = await page.evaluate(() => booth.sim.panel.cable), a = await middle('#hand .plug'), wrong = await middle('.socket[data-socket="1"] .hole'), b = await middle(`.socket[data-socket="${n}"] .hole`);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: wrong[0], y: wrong[1] }] }); await run(.1);
  for (const [x, y] of [a, b]) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await run(.1); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await run(.2);
  const p = await page.evaluate(() => [booth.sim.panel.n, booth.sim.panel.wrongs]); check('Dragging the plug across a wrong socket to the right one is not a mistake', p[0] === 1 && p[1] === 0, p.join()); }
await page.evaluate(() => booth.sim.reset()); await page.keyboard.press('Enter'); await page.keyboard.down('ArrowRight'); await run(1); s = await page.evaluate(() => booth.sim.crane.tip); check('An arrow pressed in the same instant as START still counts', s > -2.1, s); await page.keyboard.up('ArrowRight');
await fresh(); await page.keyboard.down('ArrowLeft'); await run(.3); await page.evaluate(() => booth.sim.reset()); await run(.1); await page.evaluate(() => { booth.sim.press(); }); await run(.2); s = await page.evaluate(() => booth.controls.read().side); check('A stuck key does not follow the next player', s === 0, s); await page.keyboard.up('ArrowLeft');
await fresh(); await page.evaluate(() => dispatchEvent(new Event('blur'))); s = await page.evaluate(() => { const c = booth.controls.read(); return c.main + Math.abs(c.side); }); check('Losing the window lets go of everything', s === 0, s);
s = await page.evaluate(() => { const real = navigator.getGamepads, b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })); navigator.getGamepads = () => [{ connected: true, axes: [0, 0], buttons: b }];
  booth.sim.reset(); booth.advance(.2); b[0] = { pressed: true, value: 1 }; booth.advance(1); const y = booth.sim.crane.y, act = booth.sim.act; b[0] = { pressed: false, value: 0 }; booth.advance(.2); b[0] = { pressed: true, value: 1 }; booth.advance(1); const z = booth.sim.crane.y; navigator.getGamepads = real; return [act, y, z]; });
check('Holding START on a controller does not lower the load, and the next press does', s[0] === 'crane' && s[1] === 2.5 && s[2] < 2.3, s.join());
const free = await page.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'F4', altKey: true, cancelable: true, bubbles: true }); dispatchEvent(e); return !e.defaultPrevented; }); check('Alt+F4 is left for staff to quit with', free, 'blocked');
const volume = await page.evaluate(() => ['AudioVolumeUp', 'AudioVolumeMute', 'MediaPlayPause'].every(key => { const e = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true }); dispatchEvent(e); return !e.defaultPrevented; })); check("The computer's own volume keys still work", volume, 'blocked');
{ const p2 = await page.context().newPage(); await p2.goto(page.url() + '&board=3'); await p2.waitForFunction(() => document.body.classList.contains('ready'));
  const r = await p2.evaluate(() => { const b = Array.from({ length: 12 }, () => ({ pressed: false, value: 0 })); navigator.getGamepads = () => [{ connected: true, axes: [0, 0], buttons: b }];
    const set = i => b.forEach((x, n) => { x.pressed = n === i; x.value = +(n === i); }), out = [];
    set(1); booth.advance(.2); out.push(booth.sim.act); set(-1); booth.advance(.2); set(2); booth.advance(.5); out.push(booth.controls.state.side); set(0); booth.advance(.1); out.push(booth.controls.state.side); set(1); booth.advance(.1); out.push(booth.controls.state.main);
    set(2); booth.advance(90); const a = booth.sim.plays; booth.advance(120); out.push(booth.sim.plays - a, booth.sim.act); return out; });
  check('A three-button board steers, lowers, and a leaning visitor does not keep starting games', JSON.stringify(r) === '["crane",1,-1,1,0,"attract"]', JSON.stringify(r)); await p2.close(); }
await page.setViewportSize({ width: 60, height: 40 }); await run(.2); await page.setViewportSize({ width: 1024, height: 640 }); s = await run(.2); check('A tiny window and back does no harm', s.act === 'crane' && !problems.length, problems.join());
await browser.close(); unlock();
for (const [ok, what, saw] of out) console.log(ok ? 'ok  ' : 'BAD ', what, ok ? '' : `(${saw})`);
if (problems.length) console.log(problems);
process.exit(out.every(o => o[0]) && !problems.length ? 0 : 1);
