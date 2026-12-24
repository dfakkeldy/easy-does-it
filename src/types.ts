// The contract between the game logic (sim.ts), the picture, the sound and the words.
// World axes: x right, y up (ground is y=0), z towards the player. The ground is cut open
// along the plane z=0, so the player sees the surface behind it and the soil face below it.
// The well is at x=0. One unit is one metre.

export interface Input {
  /** -1 left, +1 right. Analogue on a stick. */
  side: number;
  /** 0 to 1. The one big button. */
  main: number;
  /** 0 to 1. Raise the load. Stick up or arrow up only; never needed. */
  up: number;
}
export const idle: Input = { side: 0, main: 0, up: 0 };

export type Act = 'attract' | 'crane' | 'grout' | 'pipe' | 'electric' | 'flush' | 'score';

/** What the signaller's arms are doing. */
export type Signal = 'none' | 'left' | 'right' | 'lower' | 'slow' | 'stop' | 'thumbs';

/** One-shot moments. The sim queues them; sound, picture and captions read them once. */
export type EventName =
  | 'start' | 'bonk' | 'scrape' | 'gust' | 'stopcall' | 'goodstop' | 'ranstop' | 'inhole'
  | 'touchdown-soft' | 'touchdown-firm' | 'touchdown-hard' | 'slings-off' | 'grout'
  | 'level' | 'jam' | 'joined' | 'lock' | 'plug' | 'wrong' | 'power' | 'flush'
  | 'pump1' | 'pump2' | 'burp' | 'cheer' | 'star' | 'score' | 'reset' | 'tick';
