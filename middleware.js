// Site-wide password lock (Vercel Routing/Edge Middleware, plain JS, no framework).
// Every request needs a valid signed session cookie, except the login page and its own assets.
// Credentials live ONLY in the Vercel env var AOA_USERS ("handle:password,handle2:password2", X handles,
// case-insensitive, optional leading @). Cookies are HMAC-SHA256 signed with AOA_SESSION_SECRET.
// See SETUP-LOGIN.md.

import { PREVIEW_LINK_SECRET as GATE_SECRET, PREVIEW_MAX_EXPIRES_AT as GATE_MAX } from './preview_link_gate.js';

export const config = { matcher: '/:path*' };

// LOGIN LOCK SWITCH (release_gochain build): OFF = the whole site is public, nothing below runs and no cookie is set.
// To re-enable the password lock set LOGIN_LOCK = true here (or set the env var AOA_LOGIN_LOCK=1 in Vercel) and redeploy.
// AOA_USERS / AOA_SESSION_SECRET are untouched and are used again as soon as the lock is back on.
export const LOGIN_LOCK = false;

const COOKIE = 'aoa_session';
const MAX_AGE = 30 * 24 * 3600;                       // 30 days
const PUBLIC = new Set(['/login', '/login.html', '/logout', '/assets/brand/aoa_mascot_white.svg', '/favicon.ico']);
const enc = new TextEncoder();

// best-effort rate limit for failed logins: per edge isolate (in memory), 8 failures per IP per 10 minutes
const FAILS = new Map(), WINDOW = 10 * 60 * 1000, MAX_FAILS = 8;
function limited(ip, now) { const f = FAILS.get(ip); if (!f || now - f.t > WINDOW) return false; return f.n >= MAX_FAILS; }
function fail(ip, now) { const f = FAILS.get(ip); if (!f || now - f.t > WINDOW) FAILS.set(ip, { n: 1, t: now }); else f.n++; if (FAILS.size > 5000) FAILS.clear(); }

const env = (k) => (typeof process !== 'undefined' && process.env ? process.env[k] : undefined) || globalThis[k] || '';
export const normHandle = (h) => String(h || '').trim().replace(/^@+/, '').toLowerCase();
export function parseUsers(raw) {
  const m = new Map();
  for (const pair of String(raw || '').split(',')) { const i = pair.indexOf(':'); if (i < 1) continue;
    const h = normHandle(pair.slice(0, i)), p = pair.slice(i + 1).trim(); if (h && p) m.set(h, p); }
  return m;
}
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => { try { return decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))); } catch { return null; } };
const b64uStr = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(secret, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
// constant-time: compare fixed-length HMAC digests of both values (no early exit, no length leak)
async function safeEqual(a, b, secret) {
  const [x, y] = await Promise.all([hmac(secret, 'cmp:' + a), hmac(secret, 'cmp:' + b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0;
}
// the signature also covers the user's current password, so changing or removing it in AOA_USERS ends that user's sessions
export async function makeToken(handle, secret, users, now = Date.now()) {
  const body = `${b64uStr(handle)}.${Math.floor(now / 1000) + MAX_AGE}`;
  return `${body}.${b64u(await hmac(secret, body + '|' + users.get(handle)))}`;
}
export async function verifyToken(tok, secret, users, now = Date.now()) {
  const parts = String(tok || '').split('.'); if (parts.length !== 3 || !secret) return null;
  const [h64, exp, sig] = parts, body = `${h64}.${exp}`;
  const handle = unb64u(h64), pw = handle ? users.get(handle) : undefined;
  const good = await safeEqual(b64u(await hmac(secret, body + '|' + (pw ?? '\u0000'))), sig, secret);
  if (!good || pw === undefined) return null;                                   // removed users lose access at once
  if (!/^\d+$/.test(exp) || Number(exp) * 1000 < now) return null;
  return handle;
}
const cookieOf = (req, name) => { for (const c of (req.headers.get('cookie') || '').split(';')) { const i = c.indexOf('='); if (i > 0 && c.slice(0, i).trim() === name) return c.slice(i + 1).trim(); } return ''; };
const setCookie = (v, age) => `${COOKIE}=${v}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const safeNext = (n) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') && !n.startsWith('/login') ? n : '/');
const redirect = (url, extra = {}) => new Response(null, { status: 303, headers: { Location: url, 'Cache-Control': 'no-store', ...extra } });
const next = () => new Response(null, { headers: { 'x-middleware-next': '1' } });


// Timed public preview link: when PREVIEW_LINK_SECRET is set (baked file or this-deploy env),
// every path (pages, assets, APIs, rewrites) needs a signed ?k= token or aoa_preview_link cookie
// whose expiry has not passed. After expiry the deployment itself returns a plain expired page,
// even if a Vercel share link still works. Gate is off when the secret is empty.
const PREVIEW_COOKIE = 'aoa_preview_link';
const PREVIEW_Q = 'k';
export async function makePreviewToken(secret, exp) {
  const body = String(exp);
  return `${body}.${b64u(await hmac(secret, 'preview:' + body))}`;
}
export async function verifyPreviewToken(tok, secret, now = Date.now(), maxExp = 0) {
  const parts = String(tok || '').split('.'); if (parts.length !== 2 || !secret) return null;
  const [exp, sig] = parts;
  if (!/^\d+$/.test(exp)) return null;
  const expN = Number(exp);
  if (!expN || expN * 1000 <= now) return null;
  if (maxExp && expN > maxExp) return null;
  const expected = b64u(await hmac(secret, 'preview:' + exp));
  const good = await safeEqual(expected, sig, secret);
  return good ? expN : null;
}
export function expiredPreviewPage(clearCookie = false) {
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (clearCookie) headers['Set-Cookie'] = `${PREVIEW_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
  return new Response('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Preview expired</title><style>html,body{margin:0;height:100%;background:#111;color:#eee;font:16px/1.45 system-ui,sans-serif;display:flex;align-items:center;justify-content:center}p{margin:0;padding:1.5rem;text-align:center}</style></head><body><p>This preview link has expired</p></body></html>', { status: 410, headers });
}
function previewSecret() {
  return env('PREVIEW_LINK_SECRET') || GATE_SECRET || '';
}
function previewMaxExp() {
  return Number(env('PREVIEW_MAX_EXPIRES_AT') || GATE_MAX || 0) || 0;
}

export default async function middleware(req) {
  const url = new URL(req.url), path = url.pathname, now = Date.now();
  const pSecret = previewSecret(), pMax = previewMaxExp();
  let pTok = '', pAge = 0;
  if (pSecret) {
    if (pMax && now >= pMax * 1000) return expiredPreviewPage(true);
    pTok = url.searchParams.get(PREVIEW_Q) || cookieOf(req, PREVIEW_COOKIE);
    const expN = await verifyPreviewToken(pTok, pSecret, now, pMax);
    if (!expN) return expiredPreviewPage(!!cookieOf(req, PREVIEW_COOKIE));
    pAge = Math.max(1, expN - Math.floor(now / 1000));
  }
  const finish = (res) => {
    if (pTok) res.headers.append('Set-Cookie', `${PREVIEW_COOKIE}=${pTok}; Path=/; Max-Age=${pAge}; HttpOnly; Secure; SameSite=Lax`);
    return res;
  };
  if (!(LOGIN_LOCK || /^(1|true|on)$/i.test(env('AOA_LOGIN_LOCK')))) {
    // lock off: the login pages just bounce to the studio
    if (path === '/login' || path === '/login.html' || path === '/logout') return finish(redirect('/'));
    return finish(next());
  }
  const secret = env('AOA_SESSION_SECRET'), users = parseUsers(env('AOA_USERS'));

  if (path === '/logout') return redirect('/login', { 'Set-Cookie': setCookie('', 0) });

  if ((path === '/login' || path === '/login.html') && req.method === 'POST') {
    const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
    let form; try { form = await req.formData(); } catch { form = new FormData(); }
    const nxt = safeNext(form.get('next'));
    const back = (code) => redirect(`/login?e=${code}${nxt !== '/' ? '&next=' + encodeURIComponent(nxt) : ''}`);
    if (!secret || !users.size) return back('config');
    if (limited(ip, now)) return back('rate');
    const handle = normHandle(form.get('handle')), pw = String(form.get('password') || '');
    const expected = users.get(handle);
    const ok = await safeEqual(pw, expected ?? '\u0000no-such-user\u0000', secret) && expected !== undefined;
    if (!ok) { fail(ip, now); return back('bad'); }
    FAILS.delete(ip);
    return redirect(nxt, { 'Set-Cookie': setCookie(await makeToken(handle, secret, users, now), MAX_AGE) });
  }
  if (PUBLIC.has(path)) return next();

  if (await verifyToken(cookieOf(req, COOKIE), secret, users, now)) return next();

  const accept = req.headers.get('accept') || '', mode = req.headers.get('sec-fetch-mode') || '';
  const isPage = req.method === 'GET' && (mode === 'navigate' || (accept.includes('text/html') && !/\.[a-z0-9]+$/i.test(path.replace(/\.html$/i, ''))));
  if (isPage) return redirect(`/login${path !== '/' || url.search ? '?next=' + encodeURIComponent(path + url.search) : ''}`);
  return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' } });
}
