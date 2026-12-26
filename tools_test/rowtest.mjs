// portrait dial: native touch swipes on the card row (CDP touch events) → scroll moves, wraps endlessly, 3D yaw untouched;
// tapping a clone card selects that item and centres it. env: URL, DEV, SHOTDIR, TAB
import { launch, newPage, sleep } from './lib.mjs';
const URL = process.env.URL, DEV = process.env.DEV || 'iphone15pro', SHOT = process.env.SHOTDIR || '../build_evidence/shots';
const b = await launch(); const { page, cdp } = await newPage(b, DEV, { throttle: false });
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && document.getElementById('loading').classList.contains('done'), null, { timeout: 180000, polling: 500 });
await sleep(3000);
if (process.env.TAB) { await page.locator('.lk-rb', { hasText: new RegExp('^' + process.env.TAB + '$', 'i') }).first().click({ force: true }); await sleep(2500); }
const st = () => page.evaluate(() => { const g = document.querySelector('#lk .lk-grid'), r = g.getBoundingClientRect(); const on = [...g.querySelectorAll('.lk-card.on')].map((e) => { const q = e.getBoundingClientRect(); return Math.round(q.left + q.width / 2 - (r.left + r.width / 2)); }).filter((d) => Math.abs(d) < r.width / 2);
  return { sl: Math.round(g.scrollLeft), sw: g.scrollWidth, cw: g.clientWidth, setW: g._setW, c: g._c, n: g._n, kids: g.children.length, loop: g.classList.contains('g-loop'), yaw: +window.aoa.state.yaw.toFixed(2), pose: window.aoa.state.pose, onCentreOffsets: on, y: Math.round(r.top + r.height / 2) }; });
const s0 = await st(); console.log('start', JSON.stringify(s0));
const swipe = async (x0, x1, y) => { const steps = 8; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y }] }); await sleep(12); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const W = s0.cw, log = [];
for (let i = 0; i < +(process.env.SWIPES ?? 12); i++) { await swipe(W * 0.85, W * 0.15, s0.y); await sleep(450); const s = await st(); log.push(s.sl); }
console.log('forward swipes scrollLeft:', log.join(','));
const sF = await st(); console.log('after forward', JSON.stringify(sF));
const back = []; for (let i = 0; i < +(process.env.SWIPES ?? 14); i++) { await swipe(W * 0.15, W * 0.85, s0.y); await sleep(450); back.push((await st()).sl); }
console.log('backward swipes scrollLeft:', back.join(','));
const sB = await st(); console.log('after backward', JSON.stringify(sB), 'yaw unchanged:', sB.yaw === s0.yaw);
await page.screenshot({ path: `${SHOT}/row_${DEV}_${process.env.TAB || 'Poses'}_swiped.png` });
// tap a clone that is on screen (not the active one)
const tgt = await page.evaluate(() => { const g = document.querySelector('#lk .lk-grid'), r = g.getBoundingClientRect();
  const c = [...g.querySelectorAll('.lk-card:not(.on):not(.lk-locked):not(.lk-soon)')].find((e) => { const q = e.getBoundingClientRect(); return q.left > r.left + 20 && q.right < r.right - 20; });
  if (!c) return null; const q = c.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, name: c.querySelector('.lk-cname')?.textContent, clone: c.classList.contains('lk-clone') }; });
console.log('tap clone', JSON.stringify(tgt));
if (tgt) { await page.touchscreen.tap(tgt.x, tgt.y); await sleep(3000); const sT = await st(); console.log('after tap', JSON.stringify(sT));
  await page.screenshot({ path: `${SHOT}/row_${DEV}_${process.env.TAB || 'Poses'}_tapped.png` }); }
await b.close();
