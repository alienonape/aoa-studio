import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(); page.setDefaultTimeout(300000);
await page.goto('http://127.0.0.1:8247/?id=3253', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.aoa?.state?.ready && window.__aoaOpenArmory, null, { polling: 500 }); await page.waitForTimeout(1500);
const v = await page.evaluate(() => document.querySelector('meta[name="aoa-build"]').content);
await page.evaluate(async (v) => { window.__arm = (await import(`./js/armory.js?v=${v}`)).debug; window.aoa.armory.manual(true); window.__aoaOpenArmory(); }, v);
for (let k = 0; k < 400; k++) { await page.evaluate(() => { for (let i = 0; i < 6; i++) window.aoa.armory.step(1 / 30); }); if (await page.evaluate(() => window.__arm.phase) === 'play') break; await page.waitForTimeout(50); }
const st = () => page.evaluate(() => [window.__arm.G.crouch, document.querySelector('.arm-crouch').classList.contains('active'), +window.__arm.G.capH?.toFixed(2)]);
const r = {};
await page.keyboard.down('Control'); await page.evaluate(() => { for (let i = 0; i < 30; i++) window.aoa.armory.step(1 / 30); }); r.ctrlHeld = await st();
await page.keyboard.up('Control'); await page.evaluate(() => { for (let i = 0; i < 30; i++) window.aoa.armory.step(1 / 30); }); r.ctrlUp = await st();
await page.keyboard.press('c'); await page.evaluate(() => { for (let i = 0; i < 30; i++) window.aoa.armory.step(1 / 30); }); r.cToggle = await st();
await page.keyboard.press('c'); await page.evaluate(() => { for (let i = 0; i < 30; i++) window.aoa.armory.step(1 / 30); }); r.cToggle2 = await st();
console.log(JSON.stringify(r)); await b.close();
