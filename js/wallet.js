// Holder lock: connect MetaMask (eth_requestAccounts only), then read balanceOf(address) of the AoA contract on
// ApeChain through the public RPC. Read-only: no gas, no transactions, no signatures, no chain switch.
import { HOLDER, GATES, rankMin, WHALE_TRAITS, KEYMASTER } from './config.js?v=bk202612180906';
import { thisDevice, safeDeepLink, wcConnectLink, walletLabel, freshSessionAddress, metaMaskWcLink, METAMASK_NATIVE, webviewName, openInBrowserLink, isPopupBlocked } from './wallet_guard.js?v=bk202612180906';
// [2026-10-27] keymaster wallet (config KEYMASTER): unlocks every gate below; any other address behaves exactly as before
const isKeymaster = (a) => !!a && String(a).toLowerCase() === KEYMASTER;
// Trait whales: the AoA contract is ERC721Enumerable, so after balanceOf the owner's token IDs are read with
// tokenOfOwnerByIndex (0x2f745c59) in batched read-only eth_calls and matched against WHALE_TRAITS (Au / Titanium skins).
// If that read fails the whale gate silently falls back to the balance-only check (never blocks, never hangs).
// Item gates (config GATES): each gate = any of several ERC-721 contracts (any chain) with balanceOf > 0. Checked in
// parallel with the AoA check, read-only, and a failure of one gate never affects the AoA holder status.

// [2026-10-25] More ways to connect, same holder check: the chooser (layouts/a.js) can also connect through WalletConnect
// (the GOchain flow's Reown AppKit bundle + project id, loaded on first tap) and Glyph (Privy cross-app wallet, official
// package, see vendor/glyph/README.md). Each only hands over addresses; check() below is unchanged. The injected
// (MetaMask / in-app browser) path is exactly as before.
const WC_PROJECT_ID = '8d346f9560d43fa1958f51dcc9bab5fa';                           // same Reown project as js/gochain.js
const WC_BUNDLE = '../vendor/walletconnect/walletconnect.bundle.js?v=bk202612180906'; // same file js/gochain.js loads
const GLYPH_BUNDLE = '../vendor/glyph/glyph.bundle.js?v=bk202612180906';
const WC_ALLOWED = /^(www\.)?alienonape\.com$|^alien-on-ape-studio-[a-z0-9-]+-alien-e91e\.vercel\.app$|^localhost$|^127\.0\.0\.1$/;       // Reown allowlist (see js/gochain.js); [2026-11-01] + this project's Vercel previews (they only work if Reown allows the origin)
const VIA_KEY = () => HOLDER.storageKey + '.via';
const getVia = () => { try { return localStorage.getItem(VIA_KEY()) || 'injected'; } catch { return 'injected'; } };
let wc = null, wcLoading = null, wcPending = null, glyphMod = null, glyphLoading = null;
const glyphProv = {};   // mode ('eoa' | 'smart') -> EIP-1193 provider
const emit = () => dispatchEvent(new CustomEvent('aoa:wallet', { detail: W.status() }));
// [2026-12-18] EIP-6963 multi-wallet discovery: desktop Chrome with several wallet extensions (Phantom / Rabby / Coinbase /
// Brave + MetaMask) can leave window.ethereum pointing at another wallet or a wrapper that never answers. Collect the
// announced providers and prefer the real MetaMask provider for the injected connect path.
const eip6963 = [];   // [{ info, provider }]
function noteProvider(d) { const info = d?.info, provider = d?.provider; if (!provider?.request) return; if (!eip6963.some((x) => x.provider === provider)) eip6963.push({ info: info || {}, provider }); }
try { window.addEventListener('eip6963:announceProvider', (e) => noteProvider(e.detail)); window.dispatchEvent(new Event('eip6963:requestProvider')); } catch {}
const requestProviders = () => { try { window.dispatchEvent(new Event('eip6963:requestProvider')); } catch {} };
function getInjectedProvider() {
  const byRdns = (id) => eip6963.find((x) => x.info?.rdns === id)?.provider;
  const mm = byRdns('io.metamask') || byRdns('io.metamask.flask') || eip6963.find((x) => /metamask/i.test(x.info?.name || ''))?.provider;
  if (mm?.request) return mm;
  const list = window.ethereum?.providers;
  if (Array.isArray(list)) {
    const clean = list.find((p) => p?.isMetaMask && !p?.isRabby && !p?.isPhantom && !p?.isBraveWallet && !p?.isCoinbaseWallet && p?.request);
    const any = clean || list.find((p) => p?.isMetaMask && p?.request);
    if (any) return any;
  }
  if (window.ethereum?.request) return window.ethereum;
  return eip6963.find((x) => x.provider?.request)?.provider || null;
}
// [2026-10-31] WalletConnect on a phone (ported from the Mud Run sign-in fix, adapted: the Studio only reads the address, so
// step 2 is the read-only holder check, not a signature). Phone = touch screen OR phone UA (wallet_guard.deviceKind), so
// Chrome "Desktop site" mode on Android counts as a phone, like AppKit itself sees it.
//  - leaving for the wallet app during connect puts up "Step 1 of 2 · Approve “Connect” in MetaMask" (layouts/a.js draws it
//    above AppKit) with one big "Open MetaMask" button that re-opens the same pairing request, plus Start over;
//  - coming back: the relay socket that died in the background is dropped at once (no ~2 s close-handshake wait), the
//    session is read directly a few times, and after 12 s with nothing a hint says what to do;
//  - once the address arrives: "Step 2 of 2 · Checking your AoA on ApeChain" until the holder check is done.
const DEV = thisDevice();
// [2026-11-01] Glyph fix (same as Mud Run a498518; docs.useglyph.io: browsers may block popups, so the user must click a button).
// Glyph's popup must open inside a live tap. If the tap is used up (e.g. the Glyph module was still loading) or the browser
// refused the popup, the player gets "Step 1 of 2 · Connect Glyph" with an OPEN GLYPH button whose tap opens it. A blocked
// popup never shows the generic failure. In-app browsers (MetaMask / X / Facebook… webviews): Privy refuses to run there, so
// Glyph is shown as "needs Chrome or Safari" with Copy link / Open in Chrome|Safari (and MetaMask's own wallet inside MetaMask).
const WEBVIEW = webviewName(navigator.userAgent, window.ethereum, DEV.mobile);
let openRefusedAt = 0, glyphTapPending = null;
try { const o0 = window.open; window.open = function () { const r = o0.apply(window, arguments); if (!r) openRefusedAt = Date.now(); return r; }; } catch {}
const tapLive = () => !(navigator.userActivation && navigator.userActivation.isActive === false);
const GLYPH_CANCEL = Symbol('glyph-cancel');
function cancelGlyphTap() { const p = glyphTapPending; glyphTapPending = null; if (p) { if (W.wcStep?.glyph) setStep(null); p(GLYPH_CANCEL); } }
// local tests on a slow headless box only: window.__aoaWcSlow stretches the two give-up timers (ignored on any real host)
const WC_SLOW = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? Math.max(1, +window.__aoaWcSlow || 1) : 1;
const WC_RETURN_HINT_MS = 12000, WC_START_MS = 90000 * WC_SLOW,   // no pairing link 90 s after AppKit opened (was 15 s: a slow phone / relay could miss it; AppKit shows its own spinner meanwhile)
      DL_CHOICE = 'WALLETCONNECT_DEEPLINK_CHOICE';
let wcName = 'your wallet', lastWcUri = null, wcOpenedHref = null, wcConnectT0 = 0, hiddenAt = 0, lastRevive = 0, connectHint = 0;
const setStep = (s) => { W.wcStep = s; dispatchEvent(new CustomEvent('aoa:wcstep', { detail: s })); };
// AppKit only saves the picked wallet's link after the connection succeeds; note the "<wallet>://wc?uri=" link it opens
// (read only, the call is passed through untouched) so step 1's button can reopen the same request.
function watchWcOpen() {
  if (window.__aoaWcOpenWatch) return; window.__aoaWcOpenWatch = 1;
  const o = window.open;
  window.open = function (u) {
    try { const t = String(u || ''), i = t.indexOf('wc?uri=');
      if (i > 0) { const h = safeDeepLink(t.slice(0, i)); if (h) wcOpenedHref = h; const x = decodeURIComponent(t.slice(i + 7)); if (/^wc:/.test(x)) lastWcUri = x; } } catch {}
    return o.apply(window, arguments);
  };
}
function peekWcChoice() {   // AppKit's chosen wallet ({ name, href }), read without consuming it
  let j = null; try { j = JSON.parse(localStorage.getItem(DL_CHOICE) || 'null'); } catch {}
  if (j?.name) wcName = walletLabel(j.name);
  return typeof j?.href === 'string' ? j.href : null;
}
async function wcUp() { if (!wc?.appKit) return null; try { return await Promise.race([wc.appKit.getUniversalProvider(), new Promise((r) => setTimeout(() => r(null), 5000))]); } catch { return null; } }
// A socket that died while Chrome was in the background never finishes its close handshake, so WalletConnect's restart sat
// ~2 s on its disconnect timeout before opening the new socket. Let that old socket report "closed" at once.
function fastCloseOnRestart(r) {
  try {
    const so = r.provider?.connection?.socket;
    if (!so || so.__aoaFast || typeof so.close !== 'function') return;
    so.__aoaFast = 1; const P = Object.getPrototypeOf(so);
    so.close = function () {
      try { P.close.call(so); } catch {}
      const h = so.onclose; so.onclose = null;
      if (typeof h === 'function') { try { h(new CloseEvent('close', { code: 1006, reason: 'stale after background' })); } catch {} }
    };
  } catch {}
}
async function reviveWc(force) {
  const r = (await wcUp())?.client?.core?.relayer; if (!r) return false;
  const lim = (p) => Promise.race([p, new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 10000))]);
  try {
    if (force) fastCloseOnRestart(r);
    if (force && typeof r.restartTransport === 'function') await lim(r.restartTransport());
    else if (!r.connected && typeof r.transportOpen === 'function') await lim(r.transportOpen());
    lastRevive = Date.now();
  } catch (e) { console.warn('[aoa] WalletConnect relay restart failed', e); }
  return !!r.connected;
}
function showConnectStep(back) {
  if (!wcPending || !DEV.mobile) return;
  const href = peekWcChoice() || wcOpenedHref || (/metamask/i.test(wcName) ? (DEV.ios ? 'https://metamask.app.link' : 'metamask://') : null);
  setStep({ n: 1, wallet: wcName, title: `Approve “Connect” in ${wcName}`, href: wcConnectLink(href, lastWcUri),
    msg: back ? `Finishing the connection with ${wcName}…` : 'Then come back here. Step 2 is a quick read-only holder check: nothing to sign, no gas.' });
}
// the wallet's approval can reach WalletConnect without AppKit's view moving on: read the session ourselves after a return
function checkConnectAfterReturn() {
  for (const ms of [0, 1500, 4000, 8000, 15000]) setTimeout(async () => {
    if (!wcPending) return;
    const a = freshSessionAddress((await wcUp())?.session, wcConnectT0);
    if (a && wcPending) { console.info('[aoa] WalletConnect session found after return'); W.wcGot(a); }
  }, ms);
}
function onReturn(why) {
  if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); if (wcPending) showConnectStep(false); return; }
  if (!wc || !wcPending) return;
  if (W.wcStep?.n === 1) showConnectStep(true);
  reviveWc(why !== 'online' || hiddenAt > lastRevive).then(() => {
    if (!wcPending) return;
    checkConnectAfterReturn();
    clearTimeout(connectHint);
    connectHint = setTimeout(() => { if (wcPending && W.wcStep?.n === 1) setStep({ ...W.wcStep, hint: true, msg: `No connection yet. Tap “Open ${wcName}”, approve “Connect”, then come back here.` }); }, WC_RETURN_HINT_MS);
  });
}
document.addEventListener('visibilitychange', () => onReturn('visibility'));
addEventListener('pageshow', (e) => { if (e.persisted) { hiddenAt = Date.now(); onReturn('pageshow'); } });
addEventListener('focus', () => { if (wcPending) onReturn('focus'); });
addEventListener('online', () => onReturn('online'));
addEventListener('pagehide', () => { hiddenAt = Date.now(); });
const W = {
  address: null, balance: 0, checking: false, error: null, gates: {},   // gates: id -> total balance over its contracts
  device: DEV, wcStep: null, webview: WEBVIEW,
  browserLink: () => openInBrowserLink(location.origin + '/', DEV),                                             // phone flow: { n, title, href, msg, wallet } or null
  traits: { au: 0, ti: 0 },                                              // owned Au-skin / Titanium-skin AoA (0 if unknown)
  get keymaster() { return isKeymaster(this.address); },
  get holder() { return this.balance > 0 || this.keymaster; },
  status() { return { address: this.address, balance: this.balance, holder: this.holder, checking: this.checking, error: this.error, connecting: this.connecting, connectHint: this.connectHint, gates: { ...this.gates }, traits: { ...this.traits } }; },
  // rank gate (e.g. whale): AoA balance ≥ the rank's minimum, OR (g.traits) owns an Au-skin / Titanium-skin AoA
  gateOk(id) { if (this.keymaster) return true; const g = GATES[id]; if (g?.rank) return !this.checking && (this.balance >= rankMin(g.rank) || (!!g.traits && this.traits.au + this.traits.ti > 0)); return (this.gates[id] || 0) > 0; },
  isLocked(tier) { return !this.holder && HOLDER.lockedTiers.includes(String(tier || '').toLowerCase()); },
  short(a = this.address) { return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : ''; },
  hasProvider: () => !!getInjectedProvider()?.request,
  connecting: null, connectHint: null,   // [2026-12-18] 'injected' while MetaMask's eth_requestAccounts is pending; toolbar hint after 3.5 s
  async balanceOf(address, { rpc = HOLDER.rpc, contract = HOLDER.contract } = {}) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(address || '')) throw new Error('bad address');
    const data = '0x70a08231' + address.slice(2).toLowerCase().padStart(64, '0');
    const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: contract, data }, 'latest'] }) });
    if (!r.ok) throw new Error(`RPC ${r.status}`);
    const j = await r.json(); if (j.error) throw new Error(j.error.message || 'RPC error');
    return Number(BigInt(j.result && j.result !== '0x' ? j.result : '0x0'));
  },
  // the owner's AoA token IDs: tokenOfOwnerByIndex(address, i) for i < n, as JSON-RPC batches of `batch` calls.
  // Throws on any HTTP/RPC error or timeout (the caller falls back to the balance-only check).
  async tokenIds(address, n, { rpc = HOLDER.rpc, contract = HOLDER.contract, batch = 100, timeout = 12000 } = {}) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(address || '')) throw new Error('bad address');
    const owner = address.slice(2).toLowerCase().padStart(64, '0'), ids = [];
    for (let s = 0; s < Math.min(n, 3333); s += batch) {
      const calls = []; for (let i = s; i < Math.min(n, s + batch, 3333); i++) calls.push({ jsonrpc: '2.0', id: i, method: 'eth_call', params: [{ to: contract, data: '0x2f745c59' + owner + i.toString(16).padStart(64, '0') }, 'latest'] });
      const signal = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined;
      const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(calls), signal });
      if (!r.ok) throw new Error(`RPC ${r.status}`);
      const j = await r.json(); if (!Array.isArray(j) || j.length !== calls.length) throw new Error('RPC batch error');
      for (const x of j) { if (x.error || !x.result || x.result === '0x') throw new Error(x.error?.message || 'RPC error'); ids.push(Number(BigInt(x.result))); }
    }
    return ids;
  },
  async checkTraits(address, n) {
    if (!(n > 0)) return { au: 0, ti: 0 };
    try { const ids = await this.tokenIds(address, n); return { au: ids.filter((i) => WHALE_TRAITS.au.has(i)).length, ti: ids.filter((i) => WHALE_TRAITS.ti.has(i)).length }; }
    catch (e) { console.warn('[aoa] trait check failed, whale gate falls back to the AoA balance', e); return { au: 0, ti: 0 }; }
  },
  async check(address) {
    this.address = address; this.checking = true; this.error = null; this.gates = {}; this.traits = { au: 0, ti: 0 }; emit();
    const gates = this.checkGates(address);
    try { this.balance = await this.balanceOf(address); }
    catch (e) { console.warn('[aoa] holder check failed', e); this.error = 'Could not reach ApeChain. Try again.'; this.balance = 0; }
    const traits = await this.checkTraits(address, this.balance);
    if (this.address === address) this.traits = traits;
    await gates;
    this.checking = false; emit(); return this.holder;
  },
  // every gate's contracts in parallel; a contract whose RPC fails counts as 0 (the other contract can still unlock)
  async checkGates(address) {
    const out = {};
    await Promise.all(Object.entries(GATES).map(async ([id, g]) => {
      const n = await Promise.all(g.contracts.map((c) => this.balanceOf(address, c).catch((e) => { console.warn(`[aoa] ${id} gate: ${c.chain} check failed`, e); return 0; })));
      out[id] = n.reduce((a, b) => a + b, 0);
    }));
    if (this.address === address) this.gates = out;
  },
  async connect() {
    cancelGlyphTap();
    requestProviders();
    const prov = getInjectedProvider();
    if (!prov?.request) { this.error = 'no-wallet'; emit(); return false; }
    let accts;
    this.connecting = 'injected'; this.connectHint = null; this.error = null; emit();
    const hintT = setTimeout(() => { if (this.connecting === 'injected') { this.connectHint = "Waiting for MetaMask — click the MetaMask fox icon in your browser toolbar if the popup didn't appear."; emit(); } }, 3500);
    try { accts = await prov.request({ method: 'eth_requestAccounts' }); }
    catch (e) {
      clearTimeout(hintT); this.connecting = null; this.connectHint = null;
      const pending = e?.code === -32002 || e?.data?.originalError?.code === -32002 || /already pending/i.test(e?.message || '');
      this.error = pending ? 'MetaMask already has a pending request — click the MetaMask fox icon in your toolbar to approve it.' : e?.code === 4001 ? 'Connection request was rejected.' : 'Wallet connection failed.';
      emit(); return false;
    }
    clearTimeout(hintT); this.connecting = null; this.connectHint = null;
    const a = accts?.[0]; if (!a) { this.error = 'No account available.'; emit(); return false; }
    try { localStorage.setItem(HOLDER.storageKey, a); localStorage.setItem(VIA_KEY(), 'injected'); } catch {}
    return this.check(a);
  },
  via: getVia,
  wcAllowed: () => WC_ALLOWED.test(location.hostname),
  // addresses from WalletConnect / Glyph: if several are exposed, check the one that actually holds an AoA (else the first)
  async connectAddresses(list, via) {
    const addrs = [...new Set((list || []).filter((a) => /^0x[0-9a-fA-F]{40}$/.test(a || '')))];
    if (!addrs.length) { this.error = 'No account available.'; emit(); return false; }
    let a = addrs.find(isKeymaster) || addrs[0];
    if (addrs.length > 1 && !isKeymaster(a)) for (const x of addrs) { try { if (await this.balanceOf(x) > 0) { a = x; break; } } catch {} }
    try { localStorage.setItem(HOLDER.storageKey, a); localStorage.setItem(VIA_KEY(), via); } catch {}
    return this.check(a);
  },
  // warm the Glyph module when the chooser opens, so the tap can open Glyph's popup inside the user gesture
  preloadGlyph() { return (glyphLoading ||= import(GLYPH_BUNDLE).then((m) => { glyphMod = m; glyphProv.eoa ||= m.glyphProvider({ smartWalletMode: false }); return m; }).catch((e) => { glyphLoading = null; throw e; })); },
  glyphWebviewMsg() {
    const where = WEBVIEW === 'this app' ? 'an in-app browser' : `${WEBVIEW}'s in-app browser`;
    return `Glyph needs Chrome or Safari: it can't connect inside ${where}. ` + (this.hasProvider() && /wallet|MetaMask|Coinbase|Trust|Rainbow|Rabby/.test(WEBVIEW) ? 'Tap MetaMask above to connect here, or copy the link.' : 'Copy the link and open it in Chrome or Safari.');
  },
  // the OPEN GLYPH card: its button runs req() inside the player's tap
  glyphTap(req) {
    cancelGlyphTap();
    return new Promise((resolve) => {
      glyphTapPending = resolve;
      const s = { n: 1, wallet: 'Glyph', glyph: true, title: 'Connect Glyph', href: null, msg: 'Your browser needs one more tap to open Glyph.' };
      s.action = () => {
        if (glyphTapPending !== resolve) return; glyphTapPending = null;
        setStep({ ...s, action: null, waiting: true, msg: 'Finish in the Glyph window, then come back here.' });
        let r; try { r = req(); } catch (e) { r = Promise.reject(e); } resolve(r);
      };
      setStep(s);
    });
  },
  async connectGlyph(mode = 'eoa') {
    this.error = null; cancelGlyphTap();
    if (WEBVIEW) { this.error = this.glyphWebviewMsg(); emit(); return false; }
    const blocked = (e, t0) => isPopupBlocked(e) || openRefusedAt >= t0;
    try {
      if (!glyphMod) await this.preloadGlyph();
      const p = (glyphProv[mode] ||= glyphMod.glyphProvider({ smartWalletMode: mode === 'smart' }));
      const req = () => p.request({ method: 'eth_requestAccounts' });   // (first connect resolves without a value)
      let accts, needTap = !tapLive();
      if (!needTap) {
        const t0 = Date.now();
        try { accts = await req(); }
        catch (e) { if (!blocked(e, t0)) throw e; needTap = true; console.warn('[aoa] Glyph popup blocked, asking for a tap', e); }
      }
      if (needTap) { accts = await this.glyphTap(req); if (accts === GLYPH_CANCEL) return false; }
      if (W.wcStep?.glyph) setStep(null);
      if (!accts?.length) accts = await p.request({ method: 'eth_accounts' });
      return this.connectAddresses(accts, mode === 'smart' ? 'glyph-smart' : 'glyph');
    } catch (e) {
      if (W.wcStep?.glyph) setStep(null);
      console.warn('[aoa] Glyph connect failed', e);
      this.error = isPopupBlocked(e) || openRefusedAt >= Date.now() - 3000 ? 'Your browser blocked the Glyph window. Allow pop-ups for this site, then tap Glyph again.'
        : e?.code === 4001 || /reject|denied|closed/i.test(e?.message || '') ? 'Connection request was rejected.' : 'Glyph connection failed.'; emit(); return false;
    }
  },
  // the connected address from WalletConnect (AppKit's account event, or our own session read after a return from the wallet app)
  wcGot(a) {
    if (!wcPending && this.address && String(a).toLowerCase() === this.address.toLowerCase()) return;   // already have it (e.g. read on return)
    try { wc?.close(); } catch {}
    clearTimeout(connectHint);
    const p = wcPending; wcPending = null;
    const phone = !!p && DEV.mobile;
    if (phone) setStep({ n: 2, wallet: wcName, title: 'Checking your AoA on ApeChain', href: null, checking: true, msg: 'Connected. Read-only check: nothing to sign, no gas.' });
    const r = this.connectAddresses([a], 'walletconnect').finally(() => { if (phone && W.wcStep?.n === 2) setStep(null); });
    p?.(r); return r;
  },
  // Start over (phone steps): drop this connect attempt and its half-made pairing, back to the wallet list
  async wcStartOver() {
    if (glyphTapPending || W.wcStep?.glyph) { cancelGlyphTap(); setStep(null); return; }
    clearTimeout(connectHint);
    const p = wcPending; wcPending = null; setStep(null); lastWcUri = null; wcOpenedHref = null;
    try { wc?.close(); } catch {}
    if (getVia() !== 'walletconnect' || !this.address) { try { await Promise.race([wc?.disconnect?.(), new Promise((r) => setTimeout(r, 4000))]); } catch {} }
    p?.(false);
  },
  // [2026-11-01] chooser shown on a phone without a browser wallet: download the bundle early (no init, no relay) so the
  // MetaMask tap reaches the pairing link while the tap's user activation still lets the page open the app.
  preloadWc() { if (this.wcAllowed()) import(WC_BUNDLE).catch(() => {}); },
  // the AppKit bundle, loaded + started once (first WalletConnect / MetaMask-on-a-phone tap)
  loadWc() {
    return (wcLoading ||= import(WC_BUNDLE).then((m) => m.initWalletConnect({
        projectId: WC_PROJECT_ID,
        onAddress: (ns, a) => { if (ns !== 'eip155') return; this.wcGot(a); },
        onDisconnect: () => { if (getVia() === 'walletconnect' && this.address) this.disconnect(); },
        onProblem: (m) => { console.warn('[aoa] WalletConnect:', m); this.error = /origin|allow/i.test(m) ? `WalletConnect only works on alienonape.com (not on ${location.hostname}).` : `WalletConnect: ${m}`; emit(); },
      })).then((k) => {
        // keep the pairing link + the picked wallet's name so step 1's "Open MetaMask" re-opens the same connect request
        Promise.resolve(k.appKit?.getUniversalProvider?.()).then((up) => up?.on?.('display_uri', (u) => { lastWcUri = u; })).catch(() => {});
        try { k.appKit?.subscribeEvents?.((ev) => { const d = ev?.data || ev; if (d?.event === 'SELECT_WALLET' && d.properties?.name) wcName = walletLabel(d.properties.name); }); } catch {}
        watchWcOpen();
        return k;
      }).catch((e) => { wcLoading = null; throw e; }));
  },
  async connectWalletConnect() {
    this.error = null; cancelGlyphTap();
    if (!this.wcAllowed()) { this.error = `WalletConnect only works on alienonape.com (not on ${location.hostname}).`; emit(); return false; }
    try {
      wc ||= await this.loadWc();
      const got = new Promise((res) => { wcPending = res; });
      const cur = wc.addresses?.().eip155; if (cur) { wcPending = null; return this.connectAddresses([cur], 'walletconnect'); }
      wcConnectT0 = Date.now(); wcName = 'your wallet'; lastWcUri = null; wcOpenedHref = null; setStep(null);
      await wc.open();
      // [2026-10-25] never leave a modal hanging: no pairing link within WC_START_MS, no address within 3 min, or the user closed it → close + resolve
      const done = (msg) => { if (!wcPending) return; const r = wcPending; wcPending = null; clearInterval(iv); clearTimeout(connectHint); setStep(null); try { wc.close(); } catch {} if (msg) { this.error = msg; emit(); } r(false); };
      const t0 = Date.now(); let seenOpen = false, seenUri = false;
      const iv = setInterval(() => { if (!wcPending) { clearInterval(iv); return; }
        const d = (() => { try { return wc.diag?.(); } catch { return null; } })(), open = d?.state?.open;
        if (open) seenOpen = true; else if (seenOpen) return done(null);
        if (d?.wcUri || lastWcUri) seenUri = true;
        if (!seenUri && Date.now() - t0 > WC_START_MS) return done('WalletConnect could not start a connection. Try again, or use MetaMask / Glyph.');
        if (Date.now() - t0 > 180000 * WC_SLOW) return done('WalletConnect timed out. Try again.'); }, 1000);
      const r = await got; clearInterval(iv); return r;
    } catch (e) { console.warn('[aoa] WalletConnect failed', e); wcPending = null; setStep(null); this.error = `WalletConnect could not start (${e?.message || e}).`; emit(); return false; }
  },
  // [2026-11-01] Phone, no browser wallet, "MetaMask" picked: WalletConnect pairing straight to the MetaMask APP (was a
  // metamask.app.link/dapp/<site> link that opened the Studio INSIDE MetaMask's in-app browser). AppKit's own connect logic runs
  // without its modal (wc.pairWc); the page opens "metamask://wc?uri=<pairing uri>" (what AppKit's MetaMask entry opens), the
  // player approves "Connect" there and comes back here (step 2 = read-only holder check). Nothing connects until they approve.
  async connectMetaMaskWc() {
    this.error = null; cancelGlyphTap();
    if (!this.wcAllowed()) { this.error = `MetaMask on a phone connects over WalletConnect, which only works on alienonape.com (not on ${location.hostname}). Use Glyph here.`; emit(); return false; }
    try {
      wc ||= await this.loadWc();
      if (typeof wc.pairWc !== 'function') throw new Error('WalletConnect bundle without pairWc');
      const cur = wc.addresses?.().eip155; if (cur) return this.connectAddresses([cur], 'walletconnect');
      try { localStorage.removeItem(DL_CHOICE); } catch {}   // no stale wallet choice from an earlier AppKit pick
      const got = new Promise((res) => { wcPending = res; });
      wcConnectT0 = Date.now(); wcName = 'MetaMask'; lastWcUri = null; wcOpenedHref = METAMASK_NATIVE;
      const title = 'Approve “Connect” in MetaMask';
      setStep({ n: 1, wallet: wcName, title, href: null, msg: 'Preparing the MetaMask request…' });
      let pairErr = null;
      wc.pairWc().catch((e) => { pairErr = e || new Error('pairing failed'); if (wcPending) { const r = wcPending; wcPending = null; setStep(null); this.error = /reject|denied|4001|5000/i.test(String(e?.message || e?.code || '')) ? 'Connection request was rejected.' : 'MetaMask could not connect. Try again.'; emit(); r(false); } });
      const t0 = Date.now(); let uri = null;
      while (!uri && wcPending && !pairErr && Date.now() - t0 < WC_START_MS) { try { uri = wc.wcUri?.() || lastWcUri; } catch {} if (!uri || !/^wc:/.test(uri)) { uri = null; await new Promise((r) => setTimeout(r, 100)); } }
      if (!wcPending) return got;   // rejected / started over meanwhile
      const link = uri && metaMaskWcLink(uri);
      if (!link) { const r = wcPending; wcPending = null; setStep(null); this.error = 'WalletConnect could not start a connection. Try again, or use Glyph.'; emit(); r(false); return got; }
      lastWcUri = uri;
      setStep({ n: 1, wallet: wcName, title, href: link, msg: 'Then come back here. Step 2 is a quick read-only holder check: nothing to sign, no gas.' });
      const ua = navigator.userActivation;
      if (document.visibilityState === 'visible' && (!ua || ua.isActive)) { console.info('[aoa] opening MetaMask (WalletConnect pairing link)'); location.href = link; }
      const to = setTimeout(() => { if (wcPending) { const r = wcPending; wcPending = null; clearTimeout(connectHint); setStep(null); this.error = 'MetaMask did not connect in time. Try again.'; emit(); r(false); } }, 180000 * WC_SLOW);
      const r = await got; clearTimeout(to); return r;
    } catch (e) { console.warn('[aoa] MetaMask (WalletConnect) failed', e); wcPending = null; setStep(null); this.error = `WalletConnect could not start (${e?.message || e}).`; emit(); return false; }
  },
  disconnect() {
    const via = getVia();
    if (via === 'walletconnect') { try { localStorage.removeItem(VIA_KEY()); } catch {} try { wc?.disconnect()?.catch?.(() => {}); } catch {} }   // via cleared first: no onDisconnect loop
    if (via.startsWith('glyph')) { try { for (const k of Object.keys(localStorage)) if (k.startsWith('privy-caw:')) localStorage.removeItem(k); } catch {} for (const k in glyphProv) delete glyphProv[k]; }
    try { localStorage.removeItem(HOLDER.storageKey); localStorage.removeItem(VIA_KEY()); } catch {} this.address = null; this.balance = 0; this.gates = {}; this.traits = { au: 0, ti: 0 }; this.error = null; emit(); },
};
// re-check a remembered connection on load (eth_accounts never prompts); if the wallet no longer exposes it, forget it
(async () => {
  let saved = null; try { saved = localStorage.getItem(HOLDER.storageKey); } catch {}
  if (!saved) return;
  if (getVia() === 'injected') { try { window.dispatchEvent(new Event('eip6963:requestProvider')); } catch {} await new Promise((r) => setTimeout(r, 150)); }   // let EIP-6963 wallets announce before the restore check
  if (W.hasProvider() && getVia() === 'injected') {   // WalletConnect / Glyph connections: re-check the saved address as is
    try { const acc = await getInjectedProvider().request({ method: 'eth_accounts' }); if (!acc?.length) { W.disconnect(); return; } saved = acc[0]; } catch {}
  }
  W.check(saved);
})();
const injProv = getInjectedProvider(); if (injProv?.on) injProv.on('accountsChanged', (acc) => { if (getVia() !== 'injected') return; if (acc?.[0]) { try { localStorage.setItem(HOLDER.storageKey, acc[0]); } catch {} W.check(acc[0]); } else W.disconnect(); });
export default W;
