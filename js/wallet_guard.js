// [2026-10-31] Pure helpers for the WalletConnect phone flow (ported from Mud Run public/wallet-guard.js, same rules).
// No DOM, no network: unit-tested in tools_test/wc_return.test.mjs.

// Phone/tablet detection that matches Reown AppKit's own (coarse pointer OR a phone UA). Chrome's "Desktop site" (the default
// on big Android screens, e.g. a Galaxy Fold unfolded or a tablet) sends a desktop Linux UA, so a UA-only check calls the phone
// a desktop. A touch screen (coarse pointer + touch points) counts as a phone; Chromebooks stay non-Android.
export function deviceKind({ ua, uaMobile, uaPlatform, coarse, touchPoints } = {}) {
  ua = String(ua || ''); const plat = String(uaPlatform || '');
  const touch = !!coarse && Number(touchPoints || 0) > 0;
  const phoneUa = /Android|iPhone|iPad|iPod/i.test(ua) || uaMobile === true;
  const mobile = phoneUa || touch;
  const android = /Android/i.test(ua) || /^Android$/i.test(plat) || (mobile && !phoneUa && /Linux/i.test(ua) && !/CrOS/i.test(ua));
  const ios = /iPhone|iPad|iPod/i.test(ua) || (mobile && !android && /Macintosh/i.test(ua));
  return { mobile, android, ios, desktopSite: mobile && !phoneUa };
}
// this browser, read once
export function thisDevice() {
  const d = typeof navigator !== 'undefined' ? navigator : {};
  return deviceKind({ ua: d.userAgent, uaMobile: d.userAgentData?.mobile, uaPlatform: d.userAgentData?.platform,
    coarse: typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches, touchPoints: d.maxTouchPoints });
}
// a wallet app link we may navigate to: any app scheme or https, never javascript:/data:/http: etc.
export function safeDeepLink(u) {
  if (typeof u !== 'string' || !u) return null;
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(u.trim()); if (!m) return null;
  if (['javascript', 'data', 'vbscript', 'file', 'blob', 'about', 'http'].includes(m[1].toLowerCase())) return null;
  if (isDappLink(u)) return null;   // never open the site inside a wallet's in-app browser
  return u.trim();
}
// [2026-11-01] A wallet "dapp browser" link (metamask.app.link/dapp/<site>, metamask://dapp/<site>, …) opens THIS site inside the
// wallet's own browser. Players stay in Chrome/Safari (where X is logged in) and reach the wallet over WalletConnect.
export function isDappLink(u) { return /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#]*\/)?dapp(?:[/?#]|$)/i.test(String(u || '').trim()); }
// The MetaMask app over WalletConnect: the same "metamask://wc?uri=<pairing uri>" link AppKit opens for MetaMask (its
// mobile_link), on Android and iOS. Approve "Connect" there, then come back to this browser.
export const METAMASK_NATIVE = 'metamask://';
export function metaMaskWcLink(uri) { return wcConnectLink(METAMASK_NATIVE, uri); }
// Re-open the wallet with the pairing link (what AppKit's own "Open" does): "<scheme>://wc?uri=<encoded wc: uri>".
export function wcConnectLink(href, uri) {
  const h = safeDeepLink(href); if (!h || !/^wc:[0-9a-f]{64}@2\?/i.test(String(uri || ''))) return null;
  return (/\/$/.test(h) ? h : h + '/') + 'wc?uri=' + encodeURIComponent(uri);
}
// Short wallet name for "Open MetaMask" (from AppKit's chosen wallet / the session peer), plain text, never empty.
export function walletLabel(name) {
  const n = String(name || '').replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s*wallet$/i, '').trim().slice(0, 20);
  return n || 'your wallet';
}
// a WalletConnect session made in THIS connect attempt (expiry = settle time + 7 days), never a stale restored one
export function freshSessionAddress(session, t0) {
  const a = session?.namespaces?.eip155?.accounts;
  const m = a?.length && String(a[0]).match(/^eip155:\d+:(0x[0-9a-fA-F]{40})$/);
  return m && session.expiry * 1000 > t0 + 7 * 86400e3 - 120e3 ? m[1] : null;
}

// [2026-11-01] Glyph (ported from Mud Run public/wallet-guard.js a498518). Glyph's Privy cross-app page refuses in-app browsers
// ("Connection blocked: Please open this page in a browser"), and a popup opened without a live tap is blocked.
export function inAppWallet(ua, eth, mobile) {
  ua = String(ua || '');
  if (/MetaMaskMobile/i.test(ua)) return 'MetaMask';
  if (!mobile || !eth || eth.isBraveWallet) return null;   // Brave / real browsers with a built-in wallet are fine
  if (eth.isMetaMask && !eth.isRabby) return 'MetaMask';
  if (eth.isCoinbaseWallet || eth.isCoinbaseBrowser) return 'Coinbase Wallet';
  if (eth.isTrust || eth.isTrustWallet) return 'Trust Wallet';
  if (eth.isRainbow) return 'Rainbow';
  if (eth.isRabby) return 'Rabby';
  return 'this wallet';
}
// display name of the in-app browser (webview) we run in, or null in a real browser (Safari, Chrome, Firefox, Edge…)
export function webviewName(ua, eth, mobile) {
  ua = String(ua || '');
  const w = inAppWallet(ua, eth, mobile); if (w) return w;
  if (/Twitter for iPhone|TwitterAndroid|\bTwitter\//i.test(ua)) return 'X';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/\bLine\//i.test(ua)) return 'LINE';
  if (/Telegram/i.test(ua)) return 'Telegram';
  if (/Discord/i.test(ua)) return 'Discord';
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return 'this app';
  if (/iPhone|iPad|iPod/i.test(ua) && /AppleWebKit/i.test(ua) && !/Safari\//i.test(ua)) return 'this app';   // iOS real browsers all send "Safari/"
  return null;
}
// "Open in browser" link from a webview: Android -> Chrome intent (falls back to the https url); iOS -> x-safari-https:// (iOS 17+)
export function openInBrowserLink(url, { android, ios } = {}) {
  const u = String(url || ''); if (!/^https:\/\/[^\s]+$/i.test(u)) return null;
  if (android) return 'intent://' + u.replace(/^https:\/\//i, '') + '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(u) + ';end';
  if (ios) return 'x-safari-' + u;
  return null;
}
// Privy's error when its popup could not open ("Failed to initialize request"; a refused connect popup throws an empty Error)
export function isPopupBlocked(e) { return /failed to initialize request|pop-?up.{0,20}block/i.test(String(e?.message || e || '')); }
