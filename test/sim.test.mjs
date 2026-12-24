// Plays the game many ways in plain Node. No browser, no waiting: a full game takes milliseconds.
import assert from 'node:assert/strict';
import { FLOOR, Sim, pilot } from '../src/sim.ts';
import { idle } from '../src/types.ts';

const DT = 1/60;
function play(control, rules) {
  const s = new Sim(rules), seen = {}, log = [];
  s.press();
  while (s.act !== 'score' && s.act !== 'attract' && s.played < 400) {
    s.step(DT, control(s));
    seen[s.act] = (seen[s.act] ?? 0) + DT;
    for (const e of s.events.splice(0)) log.push([+s.played.toFixed(1), e.name, e.data]);
    for (const n of [s.crane.x, s.crane.y, s.crane.vy, s.pipes.tilt, s.water]) assert(Number.isFinite(n), 'a number went bad');
  }
  return { s, seen, log };
}
let seed = 7;
const rnd = () => (seed = (seed*1664525 + 1013904223) >>> 0) / 4294967296;
// A person follows the prompt late, holds on too long, and only has full left, full right and the button.
function person(delay, slop) {
  let shown = 'none', next = 'none', wait = 0, tapT = 0;
  return s => {
    if (s.prompt !== next) { next = s.prompt; wait = delay*(.7 + .6*rnd()); }
    if ((wait -= DT) <= 0) shown = next;
    tapT = (tapT + DT) % .9;
    const out = { side: 0, main: 0, up: 0 };
    if (shown === 'right' || shown === 'touchright' || shown === 'tilt-right') out.side = 1;
    if (shown === 'left' || shown === 'touchleft' || shown === 'tilt-left') out.side = -1;
    if (shown === 'lower' || shown === 'push' || shown === 'pushing') out.main = 1;
    if (['tap','lock','power','flush'].includes(shown)) out.main = tapT < .25 + slop*.3 ? 1 : 0;
    if (shown === 'cable') {
      const goal = rnd() < slop*.01 ? 0 : s.panel.cable, d = goal - s.panel.at;
      if (tapT < .2) d ? out.side = Math.sign(d) : out.main = 1;
    }
    return out;
  };
}
const row = (name, r) => console.log(name.padEnd(26), `${r.s.played.toFixed(0)} s to score`.padEnd(17), `first lowering ${r.s.crane.lowered.toFixed(1)} s`.padEnd(24),
  Object.entries(r.seen).filter(([k]) => k !== 'score').map(([k,v]) => `${k} ${v.toFixed(0)}`).join('  ').padEnd(52),
  JSON.stringify(r.s.points), r.s.total, `bonk ${r.s.crane.bonks} scrape ${r.s.crane.scrapes} ran ${r.s.crane.ranstops} ${r.s.crane.landing}`);

const perfect = play(pilot); row('Follows every prompt', perfect);
assert.equal(perfect.s.act, 'score');
assert(perfect.s.total >= 285, 'following the prompts should score very well');
for (const [name, delay, slop] of [['Quick teenager', .3, 0], ['Average', .55, .4], ['Slow and careful', .9, .2], ['Very late', 1.4, 1]]) {
  const all = Array.from({ length: 40 }, () => play(person(delay, slop)));
  row(name, all[0]);
  const times = all.map(r => r.s.played).sort((a,b) => a-b), first = all.map(r => r.s.crane.lowered);
  console.log(' '.repeat(26), `40 games: ${times[0].toFixed(0)} to ${times[39].toFixed(0)} s, scores ${Math.min(...all.map(r=>r.s.total))} to ${Math.max(...all.map(r=>r.s.total))}, lowering by ${Math.max(...first).toFixed(1)} s at the latest`);
  assert(all.every(r => r.s.act === 'score'), name + ' did not finish');
  assert(first.every(t => t >= 0 && t < 20), name + ' was not lowering within 20 seconds: ' + Math.max(...first).toFixed(1));
  assert(times[39] < 170, name + ' took too long: ' + times[39]);
}
// A gently held stick is slower than a hard one, but never a crawl.
for (const push of [.3, .5, .8]) {
  const s = new Sim(); s.press(); let t = 0;
  while (s.crane.tip < -.5 && t < 30) { s.step(DT, { side: push, main: 0, up: 0 }); t += DT; }
  console.log(`Stick pushed ${push*100}%`.padEnd(26), `over the hole in ${t.toFixed(1)} s`); assert(t < 8, 'a gentle push makes the crane crawl: ' + t);
}
// The game says to go gently, so the gentlest player must never be sent back to START.
for (const main of [.08, .2, .35]) {
  const r = play(s => { const p = pilot(s); return s.act === 'crane' && p.main ? { ...p, main: s.prompt === 'tap' ? p.main : main } : p; });
  row(`Lowers at ${main*100}% push`, r); assert.equal(r.s.act, 'score', 'a gentle player was sent back to START');
}
// One hand stays on the button right through the pipes.
{ const r = play(s => { const p = pilot(s); return s.act === 'pipe' ? { side: p.side, main: 1, up: 0 } : p; }); row('Never lets go of PUSH', r); assert(!r.s.pipes.helped && r.seen.pipe < 25, 'holding PUSH stopped working'); }
// Switches the power on, then just watches.
{ const s = new Sim(); s.press(); while (s.act !== 'flush') s.step(DT, pilot(s)); let warned = false; while (s.act === 'flush') { s.step(DT, idle); warned ||= s.leaving >= 0; } assert(s.act === 'score' && !warned, 'the finish was interrupted'); }
// A stick somebody left leaning, with the small jitter real ones have.
{ const s = new Sim(); s.press(); let t = 0; while (s.act !== 'attract' && t < 300) { s.step(DT, { side: .5 + (rnd() - .5)*.02, main: 0, up: 0 }); t += DT; } assert(t < 75, 'a leaning stick kept the game going for ' + t); }
// Mashing must still finish. Leaning on one thing for half a minute counts as nobody there, so it goes back to START.
const odd = {
  'Holds the button only': () => ({ side: 0, main: 1, up: 0 }),
  'Holds right only': () => ({ side: 1, main: 0, up: 0 }),
  'Mashes everything': s => ({ side: Math.sign(Math.sin(s.clock*5)), main: Math.sin(s.clock*13) > 0 ? 1 : 0, up: Math.sin(s.clock*3) > .8 ? 1 : 0 }),
  'Pulls up all the time': () => ({ side: 0, main: 0, up: 1 }),
};
for (const [name, control] of Object.entries(odd)) {
  const r = play(control); row(name, r);
  assert(['score','attract'].includes(r.s.act), name + ' got stuck in ' + r.s.act);
  assert(r.s.played < 225, name + ' took ' + r.s.played);
}
// Walking away at any moment returns to START within half a minute, and the score screen clears itself.
for (const leave of [2, 15, 40, 70, 95, 120, 140]) {
  const s = new Sim(); s.press();
  while (s.played < leave && s.act !== 'score') s.step(DT, pilot(s));
  let t = 0; while (s.act !== 'attract' && t < 60) { s.step(DT, idle); t += DT; }
  assert(t < 45, `left at ${leave} s, still in ${s.act} after ${t}`);
}
// A long day: 500 players with nobody resetting anything.
{
  const s = new Sim();
  for (let i = 0; i < 500; i++) {
    s.press(); assert.equal(s.act, 'crane');
    while (s.act !== 'attract') { s.step(DT*2, s.act === 'score' ? idle : pilot(s)); s.events.length = 0; }
  }
  assert.equal(s.plays, 500);
  assert.equal(s.crane.y > FLOOR, true);
  console.log('500 players in a row, best', s.best);
}
console.log('sim ok');
