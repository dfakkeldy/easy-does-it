import type { Prompt, Sim, Trade } from './sim.ts';

// Every word a player sees is in this file and facts.ts, so another language is one more copy of each.
export const TITLE = 'Easy Does It';
export const START = 'START';
export const PITCH = 'You run the crane. 3 minutes. No experience needed.';

export interface Card { kicker: string; name: string; job: string }
export const CARDS: Record<Trade, Card> = {
  crane: { kicker: 'First up', name: 'Crane operator', job: 'Lowers big things into small holes. Gently.' },
  pipe: { kicker: 'Next trade', name: 'Pipe layer', job: 'Joins the pipes so nothing leaks.' },
  electric: { kicker: 'Next trade', name: 'Electrician', job: 'Makes it run, and keeps everyone safe.' },
};
export const SHAPES = ['Pump 1', 'Pump 2', 'Flood alarm'];

export function lines(s: Sim): [string, string] {
  const k = s.crane, n = s.pipes.n, e = s.panel;
  const say: Record<Prompt, [string, string]> = {
    none: ['', ''],
    right: ['Go right', k.heldFor > 0 ? 'Not down yet. Get it over the well first.' : 'Swing the red liner over the old well.'],
    left: ['Go left', k.heldFor > 0 ? 'Not down yet. Get it over the well first.' : 'Swing the red liner over the old well.'],
    settle: ['Let go. Let it settle.', 'It swings when the crane moves.'],
    lower: ['Hold LOWER', k.inHole ? (!k.stopNo ? 'Straight down. Keep it off the sides.' : k.ran ? 'You ran past that STOP. Watch for the next one.' : 'Nice stop. Carry on down.') : 'Right down the hole.'],
    overfirst: ['Bonk! Up you go.', 'Line it up with the hole first.'],
    stop: ['STOP!', k.windy ? 'Gust of wind! Let go of the button.' : k.stopNo === 2 ? 'Somebody yelled stop. Anyone can. Let go!' : 'The signaller is checking the gap. Let go!'],
    tap: ['Slow. Tap, tap, tap.', 'Set it down like an egg.'],
    touchleft: ['A touch left', 'It’s against the side.'],
    touchright: ['A touch right', 'It’s against the side.'],
    landed: k.helped ? ['It’s down!', 'The crew gave you a hand.'] : k.landing === 'soft' ? ['Perfect landing!', 'Soft as a pillow.'] : k.landing === 'firm' ? ['It’s down!', 'A little thump. No harm done.'] : ['CLANG! It’s down.', 'They heard that in the next village.'],
    slings: ['The crew unhooks it', 'Only once it’s safely down. Just watch.'],
    ballast: ['Water goes in', 'Its weight helps hold the liner down.'],
    grout: ['Then runny cement', 'It’s called grout. Layers help stop the liner floating.'],
    'pipe-in': ['Here comes the pipe', n ? `Pipe ${n + 1} of 3.` : 'Three to join.'],
    'tilt-left': ['Left end down', 'Match the green line.'],
    'tilt-right': ['Right end down', 'Match the green line.'],
    push: ['Straight! Hold PUSH', 'Shove it home.'],
    pushing: ['Push…', 'Keep holding.'],
    joined: n >= 3 ? ['All joined up!', 'Next it gets tested.'] : ['Thunk! Sealed.', `${3 - n} to go.`],
    jammed: ['Not lined up!', 'Never force it. Straighten it first.'],
    locked: ['Locked. Tested. Dead.', 'Now it’s safe to touch.'],
    lock: ['Lock the power OFF', 'Electricians always do this first.'],
    cable: ['Match the pins', ['Plug in pump 1.', 'Plug in pump 2.', 'Plug in the flood alarm.'][e.cable]],
    wrong: ['Not that one', 'Count the pins.'],
    plugged: ['Click!', e.n >= 3 ? 'All wired up.' : `${3 - e.n} to go.`],
    power: ['Now switch it on', 'Everyone’s clear. Unlock it and power up.'],
    flush: ['Test it. FLUSH!', 'You built a pump station. The town is ready.'],
    flushing: ['Everybody flushed!', 'All at the same time.'],
    pump1: ['Pump 1 kicks in', 'Up and away to the treatment plant.'],
    pump2: ['Now Pump 2', 'They take turns and share the work.'],
    burp: ['Excuse me!', 'That’s the vent. The air has to go somewhere.'],
    done: ['It works!', 'Lower Puddle thanks you. The gull does not.'],
  };
  return say[s.prompt];
}

export function mainLabel(s: Sim): string {
  switch (s.act) {
    case 'pipe': return 'PUSH';
    case 'electric': return !s.panel.locked && !s.panel.live && s.panel.n < 3 ? 'LOCK' : s.panel.n < 3 ? 'PLUG IN' : 'POWER ON';
    case 'flush': return 'FLUSH';
    default: return 'LOWER';
  }
}

export const RESULT = {
  title: (total: number) => total >= 285 ? 'Lower Puddle legend' : total >= 250 ? 'Ready for the next job' : total >= 210 ? 'Good hands' : 'The gull was impressed',
  best: 'Best today', newBest: 'New best today!', next: 'NEXT PLAYER', helped: 'the crew helped', did: 'You were best at', tied: 'Top marks for', madeUp: 'Lower Puddle is made up. Simplified for play. Not a lifting plan.', adding: 'Adding it up…',
};
/** Why the stars went missing. Only the biggest reason. */
export function why(s: Sim, t: Trade): string {
  const k = s.crane, times = (n: number) => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
  if ({ crane: k, pipe: s.pipes, electric: s.panel }[t].helped) return RESULT.helped;
  if (t === 'pipe') return s.pipes.jams ? `pushed it crooked ${times(s.pipes.jams)}` : s.pipes.points < 100 ? 'a little off the line' : '';
  if (t === 'electric') return s.panel.wrongs ? `wrong socket ${times(s.panel.wrongs)}` : '';
  const list: [number, string][] = [[8*k.ranstops, `ran past STOP ${times(k.ranstops)}`], [6*k.bonks, `hit the rim ${times(k.bonks)}`], [4*k.scrapes, `rubbed the side ${times(k.scrapes)}`], [k.landing === 'hard' ? 14 : k.landing === 'firm' ? 6 : 0, k.landing === 'hard' ? 'landed hard' : 'landed with a thump']];
  list.sort((a, b) => b[0] - a[0]);
  return list[0][0] ? list[0][1] : '';
}
export const SAFETY = ['Simplified for play.', 'Not a lifting plan.'];
export const LEAVING = ['Still there?', 'Press anything to keep playing.'];
