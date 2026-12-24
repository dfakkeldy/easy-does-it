// Opens the built game in the Edge or Chrome already on this computer.
// Set BOOTH_LOCK to a folder path and only one of these checks runs at a time.
import { chromium } from 'playwright-core';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
const LOCK = process.env.BOOTH_LOCK;
const wait = ms => new Promise(r => setTimeout(r, ms));
let mine = false;
export async function lock(why, patience = +process.env.BOOTH_WAIT || 40) {
  if (!LOCK) return;
  const from = Date.now();
  for (;;) {
    try { mkdirSync(LOCK); break; } catch (e) { if (e.code !== 'EEXIST') throw e; /* Somebody else has it. */ }
    if (Date.now() - from > patience*1000) { console.log(`another check was running for ${patience} s, nothing was run`); process.exit(3); }
    await wait(300 + Math.random()*400);
  }
  mine = true; writeFileSync(LOCK + '/who.txt', `${new Date().toString()} ${why}, pid ${process.pid}\n`);
}
export function unlock() { if (mine) { rmSync(LOCK, { recursive: true, force: true }); mine = false; } }
process.on('exit', unlock); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
export const EXE = process.env.BOOTH_BROWSER ?? ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/chromium', '/usr/bin/google-chrome'].find(existsSync);
export const GAME = new URL('../dist/Easy Does It.html', import.meta.url).href;
export async function open({ width = 1920, height = 1080, query = 'manual&mute', touch = false, headless = true, scale = 1, args = [] } = {}) {
  const browser = await chromium.launch({ executablePath: EXE, headless, args: ['--use-angle=metal', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars', '--enable-precise-memory-info', ...args] });
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: touch, offline: true });
  const page = await context.newPage(), problems = [];
  page.on('pageerror', e => problems.push('page: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) problems.push('network: ' + r.url()); });
  await page.goto(GAME + '?' + query);
  await page.waitForFunction(() => document.body.classList.contains('ready'), null, { timeout: 30000 });
  return { browser, context, page, problems };
}
