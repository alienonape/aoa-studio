// [2026-10-31] WalletConnect phone flow (port of Mud Run test/wc-return.test.js, adapted to the Studio's read-only holder check).
// Run: node --test tools_test/wc_return.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { deviceKind, wcConnectLink, walletLabel, safeDeepLink, freshSessionAddress, isDappLink, metaMaskWcLink } from '../js/wallet_guard.js';
const rd = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const wallet = rd('js/wallet.js'), a = rd('layouts/a.js'), css = rd('layouts/a.css');

const DESKTOP_LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
test("deviceKind: Android Chrome 'Desktop site' (desktop UA + touch) is an Android phone", () => {
  assert.deepEqual(deviceKind({ ua: DESKTOP_LINUX, coarse: true, touchPoints: 5 }), { mobile: true, android: true, ios: false, desktopSite: true });
  assert.equal(deviceKind({ ua: DESKTOP_LINUX, uaPlatform: 'Android', coarse: true, touchPoints: 5 }).android, true);
});
test('deviceKind: phones by UA, iPad desktop UA + touch; desktops and Chromebooks are not Android phones', () => {
  const and = deviceKind({ ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36', coarse: true, touchPoints: 5 });
  assert.ok(and.mobile && and.android && !and.desktopSite);
  const iph = deviceKind({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1', coarse: true, touchPoints: 5 });
  assert.ok(iph.mobile && iph.ios && !iph.android);
  const ipad = deviceKind({ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', coarse: true, touchPoints: 5 });
  assert.ok(ipad.mobile && ipad.ios && !ipad.android);
  for (const ua of [DESKTOP_LINUX, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130'])
    assert.deepEqual(deviceKind({ ua, coarse: false, touchPoints: 0 }), { mobile: false, android: false, ios: false, desktopSite: false });
  assert.equal(deviceKind({ ua: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) Chrome/130', coarse: true, touchPoints: 10 }).android, false);
  assert.equal(deviceKind({ ua: DESKTOP_LINUX, uaMobile: true }).mobile, true);
});
test('wcConnectLink / safeDeepLink / walletLabel', () => {
  const uri = 'wc:' + 'a'.repeat(64) + '@2?relay-protocol=irn&symKey=' + 'b'.repeat(64);
  assert.equal(wcConnectLink('metamask://', uri), 'metamask://wc?uri=' + encodeURIComponent(uri));
  assert.equal(wcConnectLink('https://metamask.app.link', uri), 'https://metamask.app.link/wc?uri=' + encodeURIComponent(uri));
  assert.equal(wcConnectLink('javascript:alert(1)//', uri), null);
  assert.equal(wcConnectLink('http://evil.example/', uri), null);
  assert.equal(wcConnectLink('metamask://', 'not a wc uri'), null);
  assert.equal(safeDeepLink('data:text/html,x'), null);
  assert.equal(walletLabel('MetaMask Wallet'), 'MetaMask');
  assert.equal(walletLabel('<img src=x onerror=1>MetaMask'), 'MetaMask');
  assert.equal(walletLabel(''), 'your wallet');
  assert.ok(walletLabel('x'.repeat(80)).length <= 20);
});
test('freshSessionAddress: only a session settled in this connect attempt, never a stale restored one', () => {
  const t0 = Date.now(), acct = '0x' + '1'.repeat(40);
  const s = (expirySec) => ({ expiry: expirySec, namespaces: { eip155: { accounts: ['eip155:33139:' + acct] } } });
  assert.equal(freshSessionAddress(s(Math.floor((t0 + 7 * 86400e3 + 5000) / 1000)), t0), acct);
  assert.equal(freshSessionAddress(s(Math.floor((t0 + 6 * 86400e3) / 1000)), t0), null);
  assert.equal(freshSessionAddress(null, t0), null);
  assert.equal(freshSessionAddress({ expiry: 9e12, namespaces: { eip155: { accounts: ['bogus'] } } }, t0), null);
});
test('wallet.js: phone detection from deviceKind, relay dropped at once, session re-read on return, 12 s hint', () => {
  assert.match(wallet, /const DEV = thisDevice\(\);/);
  assert.match(wallet, /function fastCloseOnRestart\(r\)/);
  assert.match(wallet, /if \(force\) fastCloseOnRestart\(r\);/);
  assert.match(wallet, /WC_RETURN_HINT_MS = 12000/);
  assert.match(wallet, /for \(const ms of \[0, 1500, 4000, 8000, 15000\]\)/);
  assert.match(wallet, /addEventListener\('focus', \(\) => \{ if \(wcPending\) onReturn\('focus'\); \}\)/);
  assert.match(wallet, /title: `Approve “Connect” in \$\{wcName\}`/);
  assert.match(wallet, /title: 'Checking your AoA on ApeChain'/);
  assert.doesNotMatch(wallet, /personal_sign|eth_sign|signTypedData/);   // still read-only: address only, never a signature
});
test('a.js: never auto-connects an injected wallet; step card with big Open button + Start over; above AppKit', () => {
  assert.doesNotMatch(a, /IN_APP\(w\)\) return w\.connect\(\)/);
  assert.match(a, /function pickWallet\(w\) \{\n  picking = true;/);
  assert.match(a, /`STEP \$\{s\.n\} OF 2`/);
  assert.match(a, /'Start over'/);
  assert.match(a, /addEventListener\('aoa:wcstep', renderWcStep\)/);
  assert.match(css, /\.lk-mov\.lk-wcstep\{z-index:10001/);
  assert.match(css, /\.lk-wcstep \.lk-wcbig\{min-height:58px;font-size:clamp\(/);
});
test('cache stamp is consistent (one version for every module URL)', () => {
  const stamps = new Set();
  for (const f of ['index.html', 'js/main.js', 'js/wallet.js', 'layouts/a.js', 'layouts/common.js', 'js/gochain.js']) for (const m of rd(f).matchAll(/\?v=([a-z]{2}\d{12})/g)) stamps.add(m[1]);
  assert.deepEqual([...stamps], ['mw202611051745']);
});

// [2026-11-01] MetaMask on a phone: WalletConnect straight to the MetaMask app, never its in-app browser
test('dapp-browser links are refused; MetaMask on a phone goes over metamask://wc?uri=', () => {
  for (const u of ['https://metamask.app.link/dapp/www.alienonape.com/', 'metamask://dapp/www.alienonape.com', 'https://link.trustwallet.com/dapp?url=x', 'HTTPS://METAMASK.APP.LINK/DAPP/x'])
    { assert.equal(isDappLink(u), true, u); assert.equal(safeDeepLink(u), null, u); }
  for (const u of ['metamask://', 'https://metamask.app.link', 'metamask://wc?uri=wc%3Aab%402', 'rainbow://wc?uri=x', 'https://www.alienonape.com/dapper'])
    assert.equal(isDappLink(u), false, u);
  const uri = 'wc:' + 'ab'.repeat(32) + '@2?relay-protocol=irn&symKey=' + '00'.repeat(32);
  assert.equal(metaMaskWcLink('wc:abc@2?symKey=00'), null);
  assert.equal(metaMaskWcLink(uri), 'metamask://wc?uri=' + encodeURIComponent(uri));
  const a = fs.readFileSync(new URL('../layouts/a.js', import.meta.url), 'utf8');
  const w = fs.readFileSync(new URL('../js/wallet.js', import.meta.url), 'utf8');
  const b = fs.readFileSync(new URL('../vendor/walletconnect/walletconnect.bundle.js', import.meta.url), 'utf8');
  assert.doesNotMatch(a.replace(/\/\/.*$/gm, ''), /app\.link\/dapp|:\/\/dapp/);
  assert.match(a, /w\.connectMetaMaskWc\(\)/);
  assert.match(w, /async connectMetaMaskWc\(\)/);
  assert.match(w, /metaMaskWcLink\(uri\)/);
  assert.match(b, /pairWc:async\(\)=>/);
  assert.match(b, /wcUri:\(\)=>K\.state\.wcUri\|\|null/);
});

// [2026-11-01] Glyph: popup only from a live tap (OPEN GLYPH card when blocked), in-app browsers get "needs Chrome or Safari"
import { webviewName, openInBrowserLink, isPopupBlocked } from '../js/wallet_guard.js';
test('Glyph: blocked popup is detected (never the generic failure)', () => {
  assert.equal(isPopupBlocked(new Error('Failed to initialize request\n\nDetails: Failed to initialize request\nVersion: viem@2.57.8')), true);
  assert.equal(isPopupBlocked(new Error('Popup was blocked')), true);
  assert.equal(isPopupBlocked(new Error('User rejected request')), false);
  assert.match(wallet, /Your browser blocked the Glyph window/);
  assert.match(wallet, /tapLive\(\)/); assert.match(wallet, /glyphTap\(req\)/);
  assert.match(a, /OPEN GLYPH/); assert.match(a, /needs Chrome or Safari/); assert.match(css, /gc-off/);
});
test('webviewName: in-app browsers vs real browsers', () => {
  const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  assert.equal(webviewName(ios + ' Version/18.7.5 Mobile/15E148 Safari/604.1', undefined, true), null);
  assert.equal(webviewName(ios + ' CriOS/141.0 Mobile/15E148 Safari/604.1', undefined, true), null);
  assert.equal(webviewName(ios + ' Mobile/22H352 Twitter for iPhone/12.39', undefined, true), 'X');
  assert.equal(webviewName(ios + ' Mobile/22H352', undefined, true), 'this app');
  assert.equal(webviewName('Mozilla/5.0 (Linux; Android 17; SM-F976U; wv) AppleWebKit/537.36 Version/4.0 Chrome/156.0 Safari/537.36 WebView MetaMaskMobile', { isMetaMask: true }, true), 'MetaMask');
  assert.equal(webviewName('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0 Mobile Safari/537.36', undefined, true), null);
  assert.equal(webviewName('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/156.0 Safari/537.36', { isMetaMask: true }, false), null);
  assert.match(openInBrowserLink('https://www.alienonape.com/', { android: true }), /^intent:\/\/www\.alienonape\.com\/#Intent;scheme=https;package=com\.android\.chrome;/);
  assert.equal(openInBrowserLink('https://www.alienonape.com/', { ios: true }), 'x-safari-https://www.alienonape.com/');
  assert.equal(openInBrowserLink('javascript:alert(1)', { ios: true }), null);
});
