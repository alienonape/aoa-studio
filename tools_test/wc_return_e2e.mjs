// [2026-10-31] Local-only REAL WalletConnect e2e for the Studio holder sign-in (port of Mud Run test/browser/wc_return_e2e.mjs).
// Page on localhost (real AppKit bundle, real WalletConnect relay) <-> a throwaway Node wallet (@walletconnect/sign-client,
// random key generated here, never a real wallet). Chrome in the background = document hidden + page frozen (CDP) + the relay
// socket black-holed (half-open: no bytes, never closes) for HIDE_MS.
// DEV: phone (390x844 Android) | desktopsite (Chrome 'Desktop site': desktop Linux UA + touch, 1024x932) | desktop (1920x1080, mouse)
// CASE: connect_hidden (approve while away) | connect_late (come back before approving: 12 s hint, then approve) | startover
// HOLDER=1: the AoA balanceOf for the throwaway address is answered 2 in the browser (holder path); else the real RPC (0 AoA).
// Usage: BASE=http://localhost:3027 DEV=phone CASE=connect_hidden node tools_test/wc_return_e2e.mjs
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import crypto from 'crypto';
const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/pwtools/node_modules/playwright');
const { addressOf } = require('/workspace/alienonape/mudrun_2026-10-30/lib/eth.js');
const { SignClient } = createRequire('/tmp/wcw/index.js')('@walletconnect/sign-client');
const BASE = process.env.BASE || 'http://localhost:3027';
if (!/^http:\/\/(localhost|127\.0\.0\.1)/.test(BASE)) throw new Error('local only (WalletConnect is allowlisted for localhost)');
// [2026-11-01] UA=ios: iPhone Safari UA on the phone viewport. ENTRY=metamask: tap the chooser's own "MetaMask" option (phone,
// no browser wallet) instead of WalletConnect -> AppKit -> MetaMask; records the exact first navigation (symKey redacted).
const UA = process.env.UA || '', ENTRY = process.env.ENTRY || 'wc';
const DEV = process.env.DEV || 'phone', CASE = process.env.CASE || 'connect_hidden', HIDE_MS = +(process.env.HIDE_MS || 15000), HOLDER = process.env.HOLDER === '1';
const out = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../screenshots/studio_wc_return_2026-10-31'); fs.mkdirSync(out, { recursive: true });
const tag = `${DEV}${UA ? '_' + UA : ''}${ENTRY !== 'wc' ? '_' + ENTRY : ''}_${CASE}${HOLDER ? '_holder' : ''}${process.env.TAG ? '_' + process.env.TAG : ''}`;
const T0 = Date.now(), t = () => ((Date.now() - T0) / 1000).toFixed(1) + 's', log = (...a) => console.log(t(), ...a), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gate = () => { let open; const p = new Promise((r) => (open = r)); return { p, open }; };
const pk = '0x' + crypto.randomBytes(32).toString('hex'), acct = addressOf(pk);
const R = { dev: DEV, ua: UA || (DEV === 'phone' ? 'android' : DEV), entry: ENTRY, case: CASE, holderMock: HOLDER, shots: [] };

// ---- throwaway wallet ----
fs.mkdirSync('/tmp/wcw/db', { recursive: true });
const wallet = await SignClient.init({ projectId: '8d346f9560d43fa1958f51dcc9bab5fa', metadata: { name: 'AoA throwaway test wallet', description: 'local e2e', url: 'http://localhost', icons: [] },
  customStoragePrefix: 'aoae2e' + Date.now(), storageOptions: { database: '/tmp/wcw/db/aoa-' + Date.now() + '.db' } });
const approveGate = gate(); let gotProposal = false, approvedAt = 0, requests = [];
wallet.on('session_proposal', async ({ id, params }) => {
  gotProposal = true; log('wallet: session_proposal from', params.proposer.metadata.name);
  await approveGate.p;
  const chains = ['eip155:137', 'eip155:33139', 'eip155:1'];
  const ns = { eip155: { chains, accounts: chains.map((c) => c + ':' + acct), methods: ['personal_sign', 'eth_sendTransaction'], events: ['accountsChanged', 'chainChanged'] } };
  const req = params.requiredNamespaces || {}, opt = params.optionalNamespaces || {};
  if (req.solana || opt.solana) { /* the Studio also offers Solana; the test wallet only answers EVM */ }
  await wallet.approve({ id, namespaces: ns }); approvedAt = Date.now(); log('wallet: session approve SENT');
});
wallet.on('session_request', ({ params }) => { requests.push(params.request.method); log('wallet: UNEXPECTED session_request', params.request.method); });

// ---- browser ----
const browser = await chromium.launch();
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const ctxOpt = DEV === 'phone' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3, userAgent: UA === 'ios' ? IOS : ANDROID }
  : DEV === 'desktopsite' ? { viewport: { width: 1024, height: 932 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1.75, userAgent: LINUX }
  : { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, userAgent: LINUX };
const ctx = await browser.newContext(ctxOpt);
const sockets = [];
await ctx.routeWebSocket(/relay\.walletconnect\.(org|com)/, (ws) => {
  const rec = { n: sockets.length + 1, dead: false, ws }; sockets.push(rec); const srv = ws.connectToServer(); rec.srv = srv;
  ws.onMessage((m) => { if (!rec.dead) srv.send(m); }); srv.onMessage((m) => { if (!rec.dead) ws.send(m); });
  ws.onClose((c, r) => { rec.closed = true; if (!rec.dead) srv.close({ code: c, reason: r }); }); srv.onClose((c, r) => { if (!rec.dead) ws.close({ code: c, reason: r }); });
  log('relay socket #' + rec.n + ' opened');
});
// AoA holder RPC: delayed 3 s so step 2 is visible; HOLDER=1 answers balanceOf(acct)=2 for the AoA contract (tokenOfOwnerByIndex -> ids 1,2)
await ctx.route(/apechain\.calderachain\.xyz/, async (route) => {
  const body = route.request().postData() || ''; await sleep(+(process.env.RPC_DELAY_MS || 3000));
  if (HOLDER && body.includes(acct.slice(2).toLowerCase()) && body.toLowerCase().includes('0xf32af230cb32db30e81dcc8fc88b88dbe989cae6')) {
    const j = JSON.parse(body);
    const ans = (x) => ({ jsonrpc: '2.0', id: x.id, result: '0x' + (x.params[0].data.startsWith('0x70a08231') ? 2 : 1 + (x.id | 0)).toString(16).padStart(64, '0') });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(Array.isArray(j) ? j.map(ans) : ans(j)) });
  }
  return route.continue();
});
const page = await ctx.newPage();
page.on('console', (m) => { const s = m.text(); if (/\[aoa\]/.test(s)) log('page:', s.slice(0, 200)); });
page.on('pageerror', (e) => log('pageerror', e.message.slice(0, 200)));
await page.addInitScript(() => {
  window.__hidden = false; window.__aoaWcSlow = 6;   // slow shared headless box: stretch the give-up timers (localhost only)
  Object.defineProperty(Document.prototype, 'visibilityState', { configurable: true, get() { return window.__hidden ? 'hidden' : 'visible'; } });
  Object.defineProperty(Document.prototype, 'hidden', { configurable: true, get() { return !!window.__hidden; } });
  window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; };
  // wallet links (app schemes + https wallet app links such as metamask.app.link, incl. the old /dapp/ link) are recorded, not followed
  if (window.navigation) navigation.addEventListener('navigate', (e) => { const u = e.destination.url; if (!/^https?:/.test(u) || /^https:\/\/metamask\.app\.link\//.test(u)) { window.__opened.push(u); e.preventDefault(); } });
  window.__steps = []; addEventListener('aoa:wcstep', (e) => window.__steps.push(e.detail ? `${e.detail.n}:${e.detail.title}` : 'none'));
});
await page.route(/vendor\/walletconnect\/walletconnect\.bundle\.js\?v=/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript',
  body: `import * as R from "/vendor/walletconnect/walletconnect.bundle.js?real"; export function initWalletConnect(o){ const k = R.initWalletConnect(o); window.__wcTest = k; k.appKit.getUniversalProvider().then(up => up.on("display_uri", u => window.__uri = u)); return k; }` }));
const cdp = await ctx.newCDPSession(page);
const shot = async (name) => { const f = `${out}/${tag}_${name}.png`; await page.screenshot({ path: f }); R.shots.push(f); log('shot', path.basename(f)); };
const ui = () => page.evaluate(() => { const s = document.querySelector('.lk-wcstep'); const b = s?.querySelector('.lk-wcbig');
  return { step: s ? s.querySelector('.lk-wcn')?.textContent + ' · ' + s.querySelector('.lk-wct')?.textContent : null,
    button: b ? (b.disabled ? '[disabled] ' : '') + b.textContent : null, msg: s?.querySelector('.lk-wcmsg')?.textContent || null,
    href: (window.aoa.wallet.wcStep?.href || '').replace(/uri=.*/, 'uri=<pairing>'), appkitOpen: !!window.__wcTest?.appKit?.getState?.().open,
    chooser: !!document.querySelector('.lk-wsel'), modalText: document.querySelector('.lk-mov:not(.lk-wcstep) .lk-modal p')?.textContent || null,
    wallet: window.aoa.wallet.status() }; });
async function hide() {
  await page.evaluate(() => { window.__hidden = true; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('blur')); window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); });
  await page.evaluate(async () => { try { const up = await window.__wcTest.appKit.getUniversalProvider(); const so = up.client.core.relayer.provider.connection.socket;
    if (so) { const P = Object.getPrototypeOf(so); so.close = function () { setTimeout(() => P.close.call(so), 60000); }; } } catch {} });   // half-open: close() never completes quickly
  for (const s of sockets) if (!s.closed) s.dead = true;
  await sleep(200); R.uiWhileAway = await ui(); log('UI while away:', JSON.stringify({ step: R.uiWhileAway.step, button: R.uiWhileAway.button, href: R.uiWhileAway.href }));
  await cdp.send('Page.setWebLifecycleState', { state: 'frozen' }).catch(() => {}); log('PAGE BACKGROUNDED');
}
async function show() {
  await cdp.send('Page.setWebLifecycleState', { state: 'active' }).catch(() => {});
  await page.evaluate(() => { window.__hidden = false; window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: false })); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
  log('PAGE BACK IN FRONT'); await sleep(300); R.uiOnReturn = await ui(); log('UI on return:', JSON.stringify({ step: R.uiOnReturn.step, button: R.uiOnReturn.button, msg: R.uiOnReturn.msg }));
}

await page.goto(BASE + '/?id=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && document.getElementById('loading').classList.contains('done'), null, { timeout: 180000, polling: 500 });
await page.evaluate(() => window.aoa.setPaused?.(true));   // pause the 3D loop: the headless software-GL box is slow, and the wallet flow is what is under test
await sleep(1500);
const tap = (sel) => page.evaluate((sel) => document.querySelector(sel).click(), sel);   // DOM click (the 3D page never sits 'stable' for Playwright's actionability wait)
await tap('.lk-wconn'); await sleep(300); await tap('.lk-mov .lk-cw'); await page.waitForSelector('.lk-wsel', { timeout: 120000 });
R.chooser = await page.$$eval('.lk-wsel .gc-w', (l) => l.map((e) => e.dataset.w + ':' + e.textContent));
await shot('0_chooser');
const redact = (u) => String(u ?? '').replace(/(symKey(?:%3D|=))[0-9a-f]{64}/i, '$1<redacted>').replace(/(wc%3A)[0-9a-f]{64}/i, '$1<topic>');
const firstNav = () => page.evaluate(() => window.__opened[0] || null);
if (ENTRY === 'metamask') {
  R.mmOption = await page.$eval('.lk-wsel [data-w="injected"]', (e) => ({ tag: e.tagName, href: e.getAttribute('href'), text: e.textContent.replace(/\s+/g, ' ').trim() }));
  log('chooser MetaMask option:', JSON.stringify(R.mmOption));
  // a real (trusted) tap: user activation, like a finger on the phone
  await page.locator('.lk-wsel [data-w="injected"]').click({ force: true, noWaitAfter: true, timeout: 20000 }).catch(() => tap('.lk-wsel [data-w="injected"]')); log('tapped MetaMask (chooser)');
  await page.waitForFunction(() => !!window.__uri || window.__opened.length > 0 || window.aoa.wallet.error, null, { timeout: 120000, polling: 100 }).catch(() => {});
  await sleep(1500);
  if (!(await page.evaluate(() => !!window.__uri))) {   // e.g. the pre-fix dapp-browser link: no pairing at all
    const r = { ...R, firstNavigation: redact(await firstNav()), error: await page.evaluate(() => window.aoa.wallet.error), PASS: false };
    r.dappLink = /\/dapp(\/|\?|$)|:\/\/dapp/.test(r.firstNavigation); await shot('1_no_pairing'); r.shots = R.shots;
    console.log('RESULT ' + JSON.stringify(r)); fs.writeFileSync(`${out}/${tag}.json`, JSON.stringify(r, null, 1)); await browser.close(); process.exit(1);
  }
  R.uiAfterTap = await ui(); log('UI after MetaMask tap:', JSON.stringify({ step: R.uiAfterTap.step, button: R.uiAfterTap.button, href: R.uiAfterTap.href, appkit: R.uiAfterTap.appkitOpen }));
  if (!(await firstNav())) {   // auto-open needs the tap's activation to still be live; else the player taps OPEN METAMASK
    R.autoOpened = false; await page.locator('#lkWcOpen').click({ force: true, timeout: 20000 }).catch(() => tap('#lkWcOpen')); log('tapped OPEN METAMASK'); await sleep(500);
  } else R.autoOpened = true;
} else {
await tap('.lk-wsel [data-w="wc"]'); log('tapped WalletConnect');
await page.waitForFunction(() => window.__wcTest?.appKit?.getState?.().open || !!document.querySelector('w3m-modal') || window.aoa.wallet.error, null, { timeout: 120000, polling: 250 });
log('AppKit open:', await page.evaluate(() => !!window.__wcTest?.appKit?.getState?.().open), 'error:', await page.evaluate(() => window.aoa.wallet.error));
}
if (DEV !== 'desktop' && ENTRY !== 'metamask') {
  const mm = page.locator('w3m-modal >> text=MetaMask').first();
  await mm.waitFor({ timeout: 40000 }).then(() => mm.click({ force: true, timeout: 20000 }).catch(() => mm.dispatchEvent('click'))).then(() => log('tapped MetaMask in AppKit')).catch((e) => log('no MetaMask entry:', e.message.split('\n')[0]));
}
await page.waitForFunction(() => !!window.__uri, null, { timeout: 180000 });
const uri = await page.evaluate(() => window.__uri); await sleep(1500);
R.deepLinksAtConnect = (await page.evaluate(() => window.__opened)).map((u) => u.replace(/uri=.*/, 'uri=<pairing>'));
await shot('1_appkit');
await wallet.core.pairing.pair({ uri }); log('wallet: paired');
for (let i = 0; i < 150 && !gotProposal; i++) await sleep(100);
let returnedAt = 0;
if (CASE === 'connect_hidden') {
  await hide(); await shot('2_step1_leaving'); approveGate.open(); await sleep(HIDE_MS); await show(); returnedAt = Date.now(); await shot('3_on_return');
} else if (CASE === 'connect_late' || CASE === 'startover') {
  await hide(); await sleep(HIDE_MS); await show(); returnedAt = Date.now(); await shot('3_on_return');
  await sleep(12800); R.uiAfter12s = await ui(); log('UI after 12 s:', JSON.stringify({ step: R.uiAfter12s.step, msg: R.uiAfter12s.msg })); await shot('4_hint_12s');
  if (CASE === 'startover') {
    await tap('.lk-wcstep .lk-wcreset'); await sleep(800); R.uiAfterStartOver = await ui(); log('after Start over:', JSON.stringify({ step: R.uiAfterStartOver.step, chooser: R.uiAfterStartOver.chooser, appkit: R.uiAfterStartOver.appkitOpen }));
    await shot('5_after_start_over');
  } else { approveGate.open(); returnedAt = Date.now(); }
} else approveGate.open();
if (CASE !== 'startover') {
  // the address must land, AppKit close, step 2 show while the holder check runs, then the result
  const ok = await page.waitForFunction(() => !!window.aoa.wallet.status().address, null, { timeout: 150000, polling: 50 }).then(() => true).catch(() => false);
  R.addressLanded = ok ? `${((Date.now() - (returnedAt || approvedAt)) / 1000).toFixed(1)}s after ${returnedAt ? 'return/approve' : 'approve'}` : 'STUCK: no address within 150 s';
  log('connect:', R.addressLanded);
  await sleep(250); R.uiStep2 = await ui(); log('UI during check:', JSON.stringify({ step: R.uiStep2.step, button: R.uiStep2.button, msg: R.uiStep2.msg, checking: R.uiStep2.wallet.checking }));
  await shot('6_step2_checking');
  await page.waitForFunction(() => !window.aoa.wallet.status().checking, null, { timeout: 60000 }).catch(() => {});
  await sleep(1200); R.uiEnd = await ui(); await shot('7_result');
  R.toastOrModal = R.uiEnd.modalText || (await page.evaluate(() => document.querySelector('.toast,#toast,.lk-toast')?.textContent || null));
  R.walletEnd = { address: R.uiEnd.wallet.address?.toLowerCase() === acct.toLowerCase() ? 'throwaway ✓' : R.uiEnd.wallet.address, balance: R.uiEnd.wallet.balance, holder: R.uiEnd.wallet.holder, via: await page.evaluate(() => window.aoa.wallet.via()) };
}
R.steps = await page.evaluate(() => window.__steps);
R.walletRequests = requests;   // must stay empty: read-only, nothing is ever asked to sign
R.relaySockets = sockets.length;
R.deepLinks = (await page.evaluate(() => window.__opened)).map((u) => u.replace(/uri=.*/, 'uri=<pairing>'));
R.appkitOpenAtEnd = await page.evaluate(() => !!window.__wcTest?.appKit?.getState?.().open);
R.firstNavigation = redact(await firstNav());
R.allNavigationsRedacted = (await page.evaluate(() => window.__opened)).map(redact);
R.noDappLink = !R.allNavigationsRedacted.some((u) => /\/dapp(\/|\?|$)|:\/\/dapp/.test(u));
R.connectLinkIsWc = ENTRY !== 'metamask' || /^(metamask:\/\/|https:\/\/metamask\.app\.link\/)wc\?uri=wc%3A/.test(R.firstNavigation);
const phoneish = DEV !== 'desktop';
R.PASS = R.noDappLink && R.connectLinkIsWc && CASE === 'startover'
  ? !!(R.uiAfter12s?.msg?.startsWith('No connection yet') && !R.uiAfterStartOver.step && R.uiAfterStartOver.chooser && !R.uiAfterStartOver.appkitOpen)
  : !!(/^\d/.test(R.addressLanded) && R.walletEnd.address === 'throwaway ✓' && R.walletEnd.via === 'walletconnect' && !R.appkitOpenAtEnd && !requests.length
    && (phoneish ? (R.steps.some((s) => s.startsWith('1:Approve “Connect”')) && R.steps.some((s) => s.startsWith('2:Checking')) && R.steps.at(-1) === 'none') : R.steps.length === 0 || R.steps.every((s) => s === 'none'))
    && (HOLDER ? R.walletEnd.holder === true : R.walletEnd.balance === 0));
console.log('RESULT ' + JSON.stringify(R));
fs.writeFileSync(`${out}/${tag}.json`, JSON.stringify(R, null, 1));
await browser.close();
try { for (const s of wallet.session.getAll()) await wallet.disconnect({ topic: s.topic, reason: { code: 6000, message: 'test done' } }); } catch {}
process.exit(R.PASS ? 0 : 1);
