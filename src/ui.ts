import { FACTS } from './facts.ts';
import type { Controls } from './input.ts';
import type { Layout } from './scene.ts';
import { clamp, FLOOR, READ, TRADES, type Sim, type Trade } from './sim.ts';
import { CARDS, LEAVING, lines, mainLabel, PITCH, RESULT, SAFETY, SHAPES, START, TITLE, why } from './words.ts';

const $ = <E extends Element = HTMLElement>(id: string) => document.getElementById(id) as unknown as E;
const cache = new WeakMap<Element, string>();
function text(el: Element, value: string) { if (cache.get(el) !== value) { cache.set(el, value); el.textContent = value; } }
function cls(el: Element, name: string, on: boolean) { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }
function show(el: Element, on: boolean) { cls(el, 'off', !on); }
const styles = new WeakMap<Element, Record<string, string>>();
function css(el: HTMLElement | SVGElement, prop: string, value: string) {
  let s = styles.get(el); if (!s) styles.set(el, s = {});
  if (s[prop] !== value) { s[prop] = value; el.style.setProperty(prop, value); }
}

const ICON: Record<Trade | 'flush', string> = {
  crane: '<path d="M14 84h34M22 84V60h16v24M30 60 74 14l6 6-40 42M77 18v28"/><path d="M77 46c8 0 8 12 0 12s-7-6-7-6"/>',
  pipe: '<path d="M6 38h38v24H6zM44 32h12v36H44zM56 38h38v24H56z"/>',
  electric: '<path d="M56 6 24 54h22l-6 40 36-52H52z"/>',
  flush: '<path d="M50 8c18 24 28 36 28 52a28 28 0 0 1-56 0c0-16 10-28 28-52z"/>',
};
const icon = (k: Trade | 'flush') => `<svg viewBox="0 0 100 100" class="icon ${k}">${ICON[k]}</svg>`;
// Two pins, three pins and five pins, like the plugs on real site cables.
const PINS = [[[-17, 0], [17, 0]], [[0, -19], [18, 12], [-18, 12]], [[0, 0], [-19, -19], [19, -19], [19, 19], [-19, 19]]];
const SHAPE = PINS.map(pins => (c: string) => `<g class="${c}"><circle r="37" class="disc"/>${pins.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('')}</g>`);
const X = [190, 400, 610];

export class Hud {
  readonly layout: Layout = { w: 1, h: 1, top: 0, bottom: 0, face: null, faceSize: 0 };
  private sockets: SVGElement[] = []; private wires: SVGElement[] = [];
  private shown = 0; private fact = '';
  constructor(private stage: HTMLElement) {
    stage.innerHTML = `
      <div id="top"><div id="say"><canvas id="face"></canvas><div id="words"><b id="line"></b><span id="sub"></span></div></div>
        <ol id="steps">${(['crane','pipe','electric','flush'] as const).map(k => `<li id="step-${k}">${icon(k)}</li>`).join('')}</ol></div>
      <div id="depth"><i id="depth-fill"></i><b id="depth-text"></b></div>
      <div id="stopsign"><svg viewBox="-100 -100 200 200"><path d="M-40-96h80L96-40v80L40 96h-80L-96 40v-80z"/><text y="22">STOP</text></svg></div>
      <svg id="board" viewBox="0 0 800 560" aria-hidden="true">
        <rect class="box" x="16" y="8" width="768" height="544" rx="34"/><rect class="inner" x="44" y="34" width="712" height="492" rx="20"/>
        <g id="switch" transform="translate(400 112)"><rect class="plate" x="-120" y="-62" width="240" height="124" rx="16"/><g id="lever"><rect x="-17" y="-52" width="34" height="62" rx="12"/></g>
          <text id="power-word" x="0" y="50">ON</text>
          <g id="padlock" transform="translate(150 6)"><path class="shackle" d="M-20-8v-18a20 20 0 0 1 40 0v18"/><rect class="body" x="-32" y="-8" width="64" height="50" rx="9"/><circle cy="12" r="7"/><rect x="-3" y="14" width="6" height="14"/></g></g>
        ${X.map((x, i) => `<g class="socket" data-socket="${i}" transform="translate(${x} 338)"><circle class="halo" r="78"/><circle class="ring" r="60"/>${SHAPE[i]('hole')}<text y="-86">${SHAPES[i]}</text></g>`).join('')}
        ${X.map((x, i) => `<g class="wire" transform="translate(${x} 338)"><path class="cord" d="M0 0V600"/><circle class="plug" r="47"/>${SHAPE[i]('key')}</g>`).join('')}
        <g id="hand"><path class="cord" d="M0 0C10 90 0 130 0 600"/><circle class="plug" r="52"/><g id="hand-shape"></g></g>
      </svg>
      <div id="card"><div class="badge" id="card-icon"></div><div><small id="card-kicker"></small><b id="card-name"></b><span id="card-job"></span></div></div>
      <div id="attract"><h1>${TITLE}</h1><p id="blurb">${PITCH}</p><p id="beat"></p><button id="start" data-start="1" type="button"><b>${START}</b></button></div>
      <div id="score"><div id="sheet"><h2 id="rank"></h2><div id="total"><b id="points">0</b><span>out of 300</span><em id="best"></em></div>
          <ul>${TRADES.map(k => `<li id="row-${k}">${icon(k)}<span>${CARDS[k].name}<small></small></span><i>${'<svg viewBox="-50 -50 100 100"><path d="M0-46 13-15l33 3-25 22 8 33L0 25l-29 18 8-33-25-22 33-3z"/></svg>'.repeat(3)}</i><b></b></li>`).join('')}</ul>
          <div id="fact"><small></small><b></b></div><p id="gap">${RESULT.madeUp}</p>
          <button id="again" data-start="1" type="button"><b>${RESULT.next}</b><i id="again-fill"></i></button></div></div>
      <div id="burp"><b>BUUUURP!</b></div>
      <div id="leaving"><b>${LEAVING[0]}</b><span>${LEAVING[1]}</span><i id="leaving-n"></i></div>
      <div id="pads"><button type="button" data-hold="left" id="left"><svg viewBox="0 0 100 100"><path d="M68 14 26 50l42 36z"/></svg><kbd></kbd></button>
        <button type="button" data-hold="main" id="main"><b></b><kbd></kbd></button>
        <button type="button" data-hold="right" id="right"><svg viewBox="0 0 100 100"><path d="M32 14 74 50 32 86z"/></svg><kbd></kbd></button></div>
      <div id="safety">${SAFETY.map(w => `<span>${w}</span>`).join(" ")}</div>
      <div id="sound"></div>`;
    this.sockets = [...stage.querySelectorAll<SVGElement>('.socket')];
    this.wires = [...stage.querySelectorAll<SVGElement>('.wire')];
    document.title = TITLE;
  }

  resize() {
    const w = innerWidth, h = innerHeight, tall = h > w;
    const u = tall ? Math.min(w/56, h/100) : Math.min(w/100, h/56.25);
    document.documentElement.style.setProperty('--u', u + 'px');
    cls(this.stage, 'tall', tall);
    this.layout.w = w; this.layout.h = h;
  }
  private measure(s: Sim) {
    const L = this.layout, box = (id: string) => $(id).getBoundingClientRect();
    if (s.act === 'attract') { L.top = box('blurb').bottom; L.bottom = L.h - box('start').top; L.face = null; return; }
    if (s.act === 'score') { L.top = 0; L.bottom = 0; L.face = null; return; }
    L.top = box('top').bottom; L.bottom = L.h - box('pads').top;
    L.faceSize = Math.round(box('face').width);
    L.face = L.faceSize > 4 ? $<HTMLCanvasElement>('face') : null;
  }

  update(s: Sim, c: Controls, dt: number, muted: boolean) {
    const act = s.act, playing = s.playing, carded = s.card > .25 && (act === 'pipe' || act === 'electric');
    cls(this.stage, 'playing', playing);
    show($('attract'), act === 'attract'); show($('score'), act === 'score');
    show($('top'), playing); show($('pads'), playing);
    const [line, sub] = playing ? lines(s) : ['', ''];
    const prompt = playing ? s.prompt : 'none';
    text($('line'), line); text($('sub'), sub);
    cls($('say'), 'alarm', prompt === 'stop' || prompt === 'jammed' || prompt === 'wrong' || prompt === 'overfirst');
    cls($('say'), 'good', ['landed','joined','plugged','locked','done'].includes(prompt));
    show($('stopsign'), prompt === 'stop');
    if (act === 'attract') { text($('beat'), s.best ? `${RESULT.best}: ${s.best}` : ''); show($('beat'), s.best > 0); }
    const order = ['crane','grout','pipe','electric','flush'], here = order.indexOf(act);
    for (const k of ['crane','pipe','electric','flush']) {
      const at = order.indexOf(k), li = $('step-' + k);
      cls(li, 'now', at === here || (k === 'crane' && act === 'grout')); cls(li, 'done', here > at && !(k === 'crane' && act === 'grout'));
    }

    // Buttons: what they say, which one to press, and what that button is called on whatever is in their hands.
    const steer = act === 'crane' || act === 'pipe' || (act === 'electric' && s.panel.n < 3 && s.panel.locked);
    const resting = act === 'grout' || carded || (act === 'flush' && s.flushAt >= 0) || (act === 'crane' && s.crane.down);
    cls($('pads'), 'rest', resting);
    cls($('left'), 'idle', !steer); cls($('right'), 'idle', !steer);
    text($('main').firstElementChild!, mainLabel(s));
    const hint = { touch: ['', '', ''], mouse: ['', '', ''], keys: ['← key', 'Space bar', '→ key'], pad: c.board === 3 ? ['', '', ''] : ['stick', 'any button', 'stick'] }[c.mode];
    text($('left').lastElementChild!, hint[0]); text($('main').lastElementChild!, hint[1]); text($('right').lastElementChild!, hint[2]);
    const want = !resting && (['right','touchright','tilt-right'].includes(prompt) ? 'right' : ['left','touchleft','tilt-left'].includes(prompt) ? 'left'
      : ['lower','tap','push','pushing','lock','power','flush'].includes(prompt) ? 'main'
      : prompt === 'cable' ? (s.panel.at < s.panel.cable ? 'right' : s.panel.at > s.panel.cable ? 'left' : 'main') : '');
    for (const k of ['left','right','main'] as const) { cls($(k), 'hot', want === k && !(prompt === 'cable' && s.idle < 2.5 && k !== 'main')); cls($(k), 'down', c.down[k]); }
    cls($('main'), 'tap', prompt === 'tap'); cls($('main'), 'no', prompt === 'stop');

    show($('safety'), act === 'crane' || act === 'attract'); cls($('safety'), 'front', act === 'attract');
    // Depth.
    const k = s.crane, deep = act === 'crane' && !k.down && k.y < 1;
    show($('depth'), deep);
    if (deep) { css($('depth-fill'), 'height', clamp((k.y - 1)/(FLOOR - 1), 0, 1)*100 + '%'); text($('depth-text'), (Math.max(1, Math.ceil((k.y - FLOOR)*10))/10).toFixed(1) + ' m to go'); }

    show($('burp'), act === 'flush' && s.flushAt > 8.1 && s.flushAt < 9.7);
    // The card that introduces each trade.
    const cardOn = s.card > .25 && playing && act !== 'crane';
    show($('card'), cardOn);
    if (cardOn) {
      const t = (act === 'pipe' ? 'pipe' : 'electric') as Trade, d = CARDS[t];
      if (cache.get($('card-name')) !== d.name) $('card-icon').innerHTML = icon(t);
      text($('card-kicker'), d.kicker); text($('card-name'), d.name); text($('card-job'), d.job);
    }

    // The electrician's panel.
    const board = act === 'electric' && s.card < .3; show($('board'), board);
    if (board) {
      const p = s.panel, off = p.locked || (p.n > 0 && !p.live);
      cls($('board'), 'live', p.live); cls($('board'), 'locked', p.locked); cls($('board'), 'fresh', !p.locked && !p.live);
      text($('power-word'), off ? 'OFF' : 'ON');
      this.sockets.forEach((g, i) => { cls(g, 'at', p.locked && p.n < 3 && p.at === i); cls(g, 'fit', p.at === p.cable); cls(g, 'bad', p.wrong > 0 && p.at === i); });
      this.wires.forEach((g, i) => cls(g, 'in', p.plugged[i]));
      const hand = $<SVGElement>('hand'); cls(hand, 'away', !p.locked || p.n >= 3);
      css(hand, 'transform', `translate(${X[p.at]}px,${(p.wrong > 0 ? 372 : 436)}px) rotate(${p.wrong > 0 ? 9*Math.sin(p.wrong*45) : 0}deg)`);
      if (cache.get($('hand-shape')) !== String(p.cable)) { cache.set($('hand-shape'), String(p.cable)); $('hand-shape').innerHTML = SHAPE[p.cable]('key'); }
    }

    if (act === 'score') this.score(s, dt); else this.shown = 0;
    const left = s.leaving; show($('leaving'), left >= 0); if (left >= 0) text($('leaving-n'), String(Math.ceil(left)));
    text($('sound'), muted ? 'Sound off (Shift+M)' : ''); show($('sound'), muted);
    this.measure(s);
  }

  private score(s: Sim, dt: number) {
    const p = s.points;
    if (s.t < .1) {
      this.shown = 0;
      const list = FACTS[s.bestTrade]; this.fact = list[(s.plays - 1) % list.length];
      const [small, big] = $('fact').children;
      text(small, `${TRADES.filter(k => p[k] === p[s.bestTrade]).length > 1 ? RESULT.tied : RESULT.did}: ${CARDS[s.bestTrade].name}`); text(big, this.fact);
      text($('best'), s.newBest ? RESULT.newBest : `${RESULT.best}: ${s.best}`); cls($('best'), 'new', s.newBest);
    }
    text($('rank'), s.t > 2.4 ? RESULT.title(s.total) : RESULT.adding);
    this.shown = Math.min(s.total, this.shown + dt*s.total/2.1);
    text($('points'), String(Math.round(this.shown)));
    show($('best'), s.t > 2.4);
    TRADES.forEach((k, i) => {
      const li = $('row-' + k), on = s.t > .7 + i*.55; cls(li, 'on', on);
      const stars = p[k] >= 90 ? 3 : p[k] >= 75 ? 2 : 1;
      [...li.querySelectorAll('i svg')].forEach((el, j) => cls(el, 'lit', on && j < stars));
      text(li.lastElementChild!, String(p[k]));
      text(li.querySelector('small')!, why(s, k));
    });
    cls($('fact'), 'on', s.t > 2.6); cls($('again'), 'on', s.t > READ);
    css($('again-fill'), 'width', clamp((s.rules.scoreFor - s.t)/(s.rules.scoreFor - READ), 0, 1)*100 + '%');
  }
}
