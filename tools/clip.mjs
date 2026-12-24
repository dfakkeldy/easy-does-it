// Makes the one-minute clip: node tools/clip.mjs [out.mp4] [1920x1080]
// The game is moved one frame at a time, so the clip is smooth however busy this computer is. Three pages share the frames.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { lock, open, unlock } from './browser.mjs';
const [out = 'dist/easy-does-it-clip.mp4', size = '1280x720'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number), FPS = 30, WORK = 'test-results/clip';
// Which moments to keep, as [start test, seconds]. Everything between is skipped.
const CUTS = [
  ["s.act === 'attract' && s.t > 2.2", 2.6], ["s.act === 'crane'", 13.5], ["s.crane.stopNo === 2 && s.crane.stopAge > 0", 5.2], ["s.crane.y < -4.21", 7.2],
  ["s.act === 'grout' && s.t > 1.6", 4.2], ["s.act === 'pipe' && s.card < .9", 5.6], ["s.act === 'electric' && s.card < .7", 6.4], ["s.act === 'flush' && s.t > .5", 11], ["s.act === 'score' && s.t > .2", 4.8],
].filter(c => c[1]);
rmSync(WORK, { recursive: true, force: true }); mkdirSync(WORK, { recursive: true });
const setup = page => page.evaluate(cuts => {
  const f = document.createElement('div'); f.id = 'finger'; f.style.cssText = 'position:fixed;width:calc(var(--u)*7);height:calc(var(--u)*7);border-radius:50%;background:#fff8;border:calc(var(--u)*.5) solid #fff;box-shadow:0 4px 18px #0006;transform:translate(-50%,-50%);z-index:9;transition:none;left:70%;top:92%'; document.body.append(f);
  const css = document.createElement('style'); css.textContent = '#sound{display:none}'; document.head.append(css);
  window.finger = { x: innerWidth*.72, y: innerHeight*.95 };
  let cut = 0, left = 0, pressed = false; window.clipTime = 0; window.kept = [];
  const at = () => new Function('s', 'return ' + cuts[cut][0])(booth.sim);
  // One frame of the finished clip, or null at the end. `draw` is false while another page has this stretch.
  window.nextFrame = () => {
    while (left <= 0) {
      if (cut >= cuts.length) return false;
      let guard = 0; while (!at() && guard++ < 60*200) booth.advance(1/60, 'pilot');
      left = cuts[cut++][1]; kept.push([booth.sim.clock, clipTime, left]);
    }
    if (booth.sim.act === 'attract' && left < .25 && !pressed) { pressed = true; booth.sim.press(); left = 0; return nextFrame(); }
    booth.advance(1/30, 'pilot'); left -= 1/30; clipTime += 1/30;
    const d = booth.controls.down, id = booth.sim.act === 'attract' ? 'start' : d.left ? 'left' : d.right ? 'right' : d.main ? 'main' : '';
    if (id) { const b = document.getElementById(id).getBoundingClientRect(); finger.x += (b.left + b.width*.55 - finger.x)*.5; finger.y += (b.top + b.height*.6 - finger.y)*.5; }
    f.style.left = finger.x + 'px'; f.style.top = finger.y + 'px'; f.style.opacity = booth.sim.act === 'score' ? 0 : id ? 1 : .55; f.style.width = f.style.height = `calc(var(--u)*${id && id !== 'start' ? 6 : 7})`;
    return true;
  };
}, CUTS);
const TOTAL = Math.round(CUTS.reduce((n, c) => n + c[1], 0)*FPS), SHARDS = 3;
await lock('the one-minute clip');
const started = Date.now();
const parts = await Promise.all(Array.from({ length: SHARDS }, async (_, i) => {
  const { page, browser, problems } = await open({ width, height }); await setup(page);
  const from = Math.floor(TOTAL*i/SHARDS), to = Math.floor(TOTAL*(i + 1)/SHARDS), cdp = await page.context().newCDPSession(page);
  const file = `${WORK}/part${i}.mp4`, ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise(r => ff.on('close', r));
  if (from) await page.evaluate(n => { for (let i = 0; i < n; i++) nextFrame(); }, from);
  let made = 0;
  for (let n = from; n < to; n++) {
    if (!await page.evaluate(() => nextFrame())) break;
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 93, optimizeForSpeed: true });
    if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
    made++;
  }
  ff.stdin.end(); await closed;
  let sound = null;
  if (i === SHARDS - 1) {
    // The same moments, on the clip's own clock.
    sound = await page.evaluate(async total => {
      const place = t => { for (const [from, at, len] of kept) if (t >= from - .001 && t < from + len) return at + t - from; return -1; };
      const events = booth.log.map(e => ({ ...e, t: place(e.t) })).filter(e => e.t >= 0);
      const beds = booth.beds.filter((_, i) => i % 3 === 0).map(([t, winch, slew, wind, pump, water, act]) => ({ t: place(t), bed: { winch, slew, wind, pump, water, act } })).filter(b => b.t >= 0);
      const buf = await booth.renderTrack(events, beds, total, 44100), a = buf.getChannelData(0), b = buf.numberOfChannels > 1 ? buf.getChannelData(1) : a;
      const pcm = new Int16Array(a.length*2); for (let i = 0; i < a.length; i++) { pcm[2*i] = Math.max(-1, Math.min(1, a[i]))*32767; pcm[2*i+1] = Math.max(-1, Math.min(1, b[i]))*32767; }
      const bytes = new Uint8Array(pcm.buffer); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s);
    }, TOTAL/FPS);
  }
  await browser.close();
  return { file, made, problems, sound };
}));
unlock();
writeFileSync(WORK + '/sound.raw', Buffer.from(parts.at(-1).sound, 'base64'));
writeFileSync(WORK + '/list.txt', parts.map(p => `file '${p.file.split('/').pop()}'`).join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-i', WORK + '/list.txt', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', WORK + '/sound.raw', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', out]);
console.log(out, `${(TOTAL/FPS).toFixed(1)} s`, parts.map(p => p.made), `rendered in ${((Date.now() - started)/1000).toFixed(0)} s`, parts.flatMap(p => p.problems));
