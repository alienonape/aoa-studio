// [2026-10-31] Local regression for the Studio's other sign-ins after the WalletConnect return port:
// injected MetaMask (mock EIP-1193 provider, throwaway random address, AoA balanceOf mocked = 2 -> holder gate opens),
// "never auto-connect the injected wallet" (no eth_requestAccounts before the user taps), and Glyph (tap must open its popup).
// DEV: desktop (1920x1080) | phone (390x844 Android, MetaMask in-app browser = injected provider). Local only.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/pwtools/node_modules/playwright');
const { addressOf } = require('/workspace/alienonape/mudrun_2026-10-30/lib/eth.js');
const BASE = process.env.BASE || 'http://localhost:3027', DEV = process.env.DEV || 'desktop';
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) throw new Error('local only');
const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../screenshots/studio_wc_return_2026-10-31'); fs.mkdirSync(out, { recursive: true });
const T0 = Date.now(), log = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', ...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const acct = addressOf('0x' + crypto.randomBytes(32).toString('hex'));
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const ctxOpt = DEV === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: ANDROID }
  : { viewport: { width: 1920, height: 1080 }, userAgent: LINUX };
const browser = await chromium.launch(); const R = { dev: DEV, shots: [] };
async function run(name, flow) {
  const ctx = await browser.newContext(ctxOpt);
  await ctx.route(/apechain\.calderachain\.xyz/, async (route) => {
    const body = route.request().postData() || '';
    if (body.includes(acct.slice(2).toLowerCase()) && body.toLowerCase().includes('0xf32af230cb32db30e81dcc8fc88b88dbe989cae6')) {
      const j = JSON.parse(body); const ans = (x) => ({ jsonrpc: '2.0', id: x.id, result: '0x' + (x.params[0].data.startsWith('0x70a08231') ? 2 : 1 + (x.id | 0)).toString(16).padStart(64, '0') });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.isArray(j) ? j.map(ans) : ans(j)) });
    }
    return route.continue();
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => log('pageerror', e.message.slice(0, 200)));
  await page.addInitScript((acct) => {
    window.__opened = []; window.__ethCalls = []; const realOpen = window.open; window.open = (u, ...a) => { window.__opened.push(String(u)); return { closed: false, close() { this.closed = true; }, focus() {}, postMessage() {}, location: {} }; };   // a stand-in popup (null = 'popup blocked' to Privy)
    if (window.navigation) navigation.addEventListener('navigate', (e) => { if (!/^https?:\/\/(localhost|127)/.test(e.destination.url)) { window.__opened.push(e.destination.url); e.preventDefault(); } });
    window.__steps = []; addEventListener('aoa:wcstep', (e) => window.__steps.push(e.detail ? e.detail.n : 'none'));
    if (window.__noEth) return;
    const ls = {}; window.ethereum = { isMetaMask: true, on: (ev, f) => ((ls[ev] ||= []).push(f)), removeListener() {},
      request: async ({ method }) => { window.__ethCalls.push(method);
        if (method === 'eth_requestAccounts') return [acct]; if (method === 'eth_accounts') return window.__ethCalls.includes('eth_requestAccounts') ? [acct] : [];
        if (method === 'eth_chainId') return '0x8173'; if (method === 'net_version') return '33139'; throw Object.assign(new Error('unsupported ' + method), { code: 4200 }); } };
  }, acct);
  await page.goto(BASE + '/?id=1', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.aoa?.state?.ready && document.getElementById('loading').classList.contains('done'), null, { timeout: 180000, polling: 500 });
  await page.evaluate(() => window.aoa.setPaused?.(true)); await sleep(2500);
  const tap = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);
  R[name] = { ethCallsBeforeTap: await page.evaluate(() => [...window.__ethCalls]) };
  await tap('.lk-wconn'); await sleep(300); await tap('.lk-mov .lk-cw'); await page.waitForSelector('.lk-wsel');
  R[name].chooser = await page.$$eval('.lk-wsel .gc-w', (l) => l.map((e) => e.dataset.w));
  await flow(page, tap, R[name]);
  R[name].steps = await page.evaluate(() => window.__steps);
  const f = `${out}/regress_${DEV}_${name}.png`; await page.screenshot({ path: f }); R.shots.push(f); log('shot', path.basename(f));
  await ctx.close();
}
if (!process.env.ONLY || process.env.ONLY === 'injected') await run('injected', async (page, tap, r) => {
  await tap('.lk-wsel [data-w="injected"]'); log('tapped MetaMask (injected)');
  await page.waitForFunction(() => { const s = window.aoa.wallet.status(); return s.holder || s.error || (s.address && !s.checking && s.balance === 0 && Object.keys(s.gates).length); }, null, { timeout: 60000, polling: 250 });
  const s = await page.evaluate(() => window.aoa.wallet.status());
  r.status = { address: s.address ? 'throwaway ✓' : null, holder: s.holder, balance: s.balance, error: s.error, via: await page.evaluate(() => window.aoa.wallet.via?.()) };
  r.stepCard = await page.evaluate(() => !!document.querySelector('.lk-wcstep'));
  r.PASS = r.ethCallsBeforeTap.filter((m) => m === 'eth_requestAccounts').length === 0 && s.holder === true && !r.stepCard;
  log('injected:', JSON.stringify(r));
});
if (!process.env.ONLY || process.env.ONLY === 'glyph') await run('glyph', async (page, tap, r) => {
  await sleep(4000);   // the chooser warms the Glyph bundle
  await tap('.lk-wsel [data-w="glyph"]'); log('tapped Glyph');
  await page.waitForFunction(() => window.__opened.length || document.querySelector('iframe[src*="privy"]') || window.aoa.wallet.error, null, { timeout: 60000, polling: 250 }).catch(() => {});
  await sleep(8000);   // the popup stays open waiting for the user: no error meanwhile
  r.opened = await page.evaluate(() => window.__opened.map((u) => { try { const x = new URL(u); return x.origin + x.pathname; } catch { return u.slice(0, 60); } }));
  r.privyIframe = await page.evaluate(() => !!document.querySelector('iframe[src*="privy"]'));
  r.error = await page.evaluate(() => window.aoa.wallet.error);
  r.ethCalls = await page.evaluate(() => window.__ethCalls);
  r.PASS = (r.opened.length > 0 || r.privyIframe) && !r.error && !r.ethCalls.includes('eth_requestAccounts');
  log('glyph:', JSON.stringify(r));
});
R.PASS = (!R.injected || R.injected.PASS) && (!R.glyph || R.glyph.PASS);
fs.writeFileSync(`${out}/regress_${DEV}${process.env.ONLY ? '_' + process.env.ONLY : ''}.json`, JSON.stringify(R, null, 1)); console.log('RESULT', JSON.stringify({ injected: R.injected?.PASS, glyph: R.glyph?.PASS, PASS: R.PASS }));
await browser.close(); process.exit(R.PASS ? 0 : 1);
