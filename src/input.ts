import { clamp, type Sim } from './sim.ts';
import type { Input } from './types.ts';

const LEFT = ['ArrowLeft', 'a'], RIGHT = ['ArrowRight', 'd'], MAIN = [' ', 'Enter', 'ArrowDown', 's', 'Control', 'Alt'];
export type Mode = 'touch' | 'mouse' | 'keys' | 'pad';
type Hold = { kind: 'left' | 'right' | 'main' | 'scene'; x: number; y: number; dx: number; dy: number };

const socketAt = (e: PointerEvent) => +(document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-socket]')?.dataset.socket ?? -1);

/** Mouse, touch, keyboard, game controller or three arcade buttons, all at once. The last one used sets the hints. */
export class Controls {
  mode: Mode = matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
  readonly state: Input = { side: 0, main: 0, up: 0 };
  readonly down = { left: false, right: false, main: false };
  onPress: (gesture: boolean) => void = () => {};
  /** A finger or button came up. Browsers allow sound and full screen on this, not on the press. */
  onRelease: () => void = () => {};
  onStaff: (key: 'mute' | 'reset' | 'full') => void = () => {};
  private holds = new Map<number, Hold>();
  private keys = new Set<string>();
  /** A tap shorter than a frame still counts: every press is held for at least three looks. */
  private latch = { left: 0, right: 0, main: 0 };
  private padDown = false;
  private bigDown = false;
  private sideWait = false;
  private pad = { side: 0, main: 0, up: 0 };

  /** `board` is 3 for an arcade board whose first three buttons are left, big and right. `loose` leaves the browser's own keys alone. */
  constructor(stage: HTMLElement, private sim: Sim, readonly board = 0, loose = false) {
    const opts = { passive: false } as const;
    stage.addEventListener('pointerdown', e => {
      e.preventDefault();
      this.mode = e.pointerType === 'mouse' ? 'mouse' : 'touch';
      const hit = (e.target as Element).closest<HTMLElement>('[data-hold],[data-socket],[data-start]');
      const kind = (hit?.dataset.hold ?? 'scene') as Hold['kind'];
      const waiting = !this.sim.playing;
      this.onPress(true);
      // The press that starts the game is not also a press in the game.
      if (waiting) return;
      this.holds.set(e.pointerId, { kind, x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
      if (kind !== 'scene') this.latch[kind] = 3;
    }, opts);
    addEventListener('pointermove', e => {
      const h = this.holds.get(e.pointerId);
      if (!h) return;
      if (e.pointerType === 'mouse' && !e.buttons) { this.holds.delete(e.pointerId); return; }
      h.dx = e.clientX - h.x; h.dy = e.clientY - h.y;
      if (h.kind === 'scene' && this.sim.act === 'electric') { const n = socketAt(e); if (n >= 0) this.sim.hover(n); }
      if (h.kind === 'left' || h.kind === 'right') {
        // Slide a thumb from one arrow to the other without lifting it.
        const over = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-hold]')?.dataset.hold;
        if (over === 'left' || over === 'right') h.kind = over;
      }
    });
    for (const type of ['pointerup', 'pointercancel'] as const) addEventListener(type, e => {
      const h = this.holds.get(e.pointerId);
      if (type === 'pointerup' && h?.kind === 'scene' && this.sim.act === 'electric') { const n = socketAt(e); if (n >= 0) this.sim.pick(n); }
      this.holds.delete(e.pointerId); this.onRelease();
    });
    const clear = () => { this.holds.clear(); this.keys.clear(); };
    addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    addEventListener('keydown', e => {
      // No print box, no save box, no find bar. Escape, F11 and Alt+F4 stay with the browser so staff can get out.
      if (e.key === 'Escape' || e.key === 'F11' || (e.altKey && e.key === 'F4') || (loose && (e.metaKey || e.ctrlKey))) return;
      if (/^(Audio|Media)/.test(e.key)) return;      // The computer's own volume keys.
      e.preventDefault();
      if (e.repeat || e.metaKey || /^(F\d+|Shift|Tab|CapsLock|NumLock|Audio.*|Meta|Dead|Unidentified)$/.test(e.key)) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      // Staff keys need Shift, so a child leaning on the keyboard can't mute the booth for a week.
      const staff = e.shiftKey && ({ m: 'mute', r: 'reset', f: 'full' } as const)[key as 'm'];
      if (staff) return this.onStaff(staff);
      this.mode = 'keys';
      const waiting = !this.sim.playing;
      this.onPress(true);
      if (waiting) return;
      this.keys.add(key);
      const kind = LEFT.includes(key) ? 'left' : RIGHT.includes(key) ? 'right' : MAIN.includes(key) ? 'main' : null;
      if (kind) this.latch[kind] = 3;
    });
    addEventListener('keyup', e => {
      if (e.key === 'Meta') this.keys.clear();   // A Mac often forgets to say what was let go while Command was down.
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
  }

  private readPads() {
    const p = this.pad; p.side = p.main = p.up = 0;
    let any = false;
    for (const g of navigator.getGamepads?.() ?? []) {
      if (!g?.connected) continue;
      const x = g.axes[0] ?? 0, y = g.axes[1] ?? 0, on = (i: number) => !!g.buttons[i]?.pressed;
      const soft = (v: number) => Math.abs(v) < .28 ? 0 : Math.sign(v)*clamp((Math.abs(v) - .28)/.62, 0, 1);
      const three = this.board === 3;
      const side = clamp(soft(x) + (on(15) || (three && on(2)) ? 1 : 0) - (on(14) || (three && on(0)) ? 1 : 0), -1, 1);
      if (Math.abs(side) > Math.abs(p.side)) p.side = side;
      // Any button at all is the big button, so a cheap arcade board works without setting up.
      g.buttons.forEach((b, i) => { if (three ? i === 1 : i < 12 || i > 15) p.main = Math.max(p.main, b.pressed ? Math.max(b.value || 1, .55) : 0); });
      if (this.sim.act === 'crane') {
        p.main = Math.max(p.main, soft(y) > 0 && Math.abs(y) > Math.abs(x) ? soft(y) : 0, on(13) ? 1 : 0);
        p.up = Math.max(p.up, soft(y) < 0 && Math.abs(y) > Math.abs(x) ? -soft(y) : 0, on(12) ? 1 : 0);
      }
      any ||= side !== 0 || p.main > 0 || p.up > 0;
    }
    if (any) this.mode = 'pad';
    const big = p.main > .5, held = big || (this.board === 3 && p.side !== 0);   // Before START's own press is taken out below.
    const pressed = p.main > .5 || (!this.sim.playing && p.side !== 0 && this.board === 3);
    if ((big && !this.bigDown) || (pressed && !this.padDown)) {
      const waiting = !this.sim.playing;
      this.onPress(false);
      this.padWait = waiting; this.sideWait = waiting && this.board === 3;
    }
    if (!pressed) this.padWait = false;
    if (this.padWait) p.main = 0;
    if (!p.side) this.sideWait = false;
    if (this.sideWait) p.side = 0;
    this.padDown = held; this.bigDown = big;
  }
  private padWait = false;

  read(): Input {
    this.readPads();
    const has = (...k: string[]) => k.some(n => this.keys.has(n));
    const L = this.latch;
    let left = has(...LEFT) || L.left > 0, right = has(...RIGHT) || L.right > 0, main = has(...MAIN) || L.main > 0 ? 1 : 0, up = has('ArrowUp', 'w') ? 1 : 0, drag = 0;
    if (L.left) L.left--; if (L.right) L.right--; if (L.main) L.main--;
    const reach = Math.min(innerWidth, innerHeight)*.09;
    for (const h of this.holds.values()) {
      if (h.kind === 'left') left = true;
      if (h.kind === 'right') right = true;
      if (h.kind === 'main') main = 1;
      if (h.kind === 'scene' && this.sim.act !== 'electric') {
        // Drag the load itself: sideways to steer, down to lower.
        const dead = reach*.25;
        if (Math.abs(h.dx) > dead) drag = clamp((h.dx - Math.sign(h.dx)*dead)/reach, -1, 1);
        if (this.sim.act === 'crane' && h.dy > dead*1.6) main = Math.max(main, clamp((h.dy - dead*1.6)/reach, 0, 1));
      }
    }
    const s = this.state, p = this.pad;
    s.side = clamp((right ? 1 : 0) - (left ? 1 : 0) + drag + p.side, -1, 1);
    s.main = Math.max(main, p.main); s.up = Math.max(up, p.up);
    this.down.left = s.side < -.2; this.down.right = s.side > .2; this.down.main = s.main > .2;
    return s;
  }
  drop() { this.holds.clear(); this.keys.clear(); this.latch.left = this.latch.right = this.latch.main = 0; }
}
