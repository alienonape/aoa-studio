import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
await p.goto('file:///workspace/armvid/card_c.html'); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(500);
await p.screenshot({ path: '/workspace/armvid/card_intro_c.png' });
await p.evaluate(() => { t.textContent = 'ARMORY'; s.textContent = 'TAP ARMORY IN THE STUDIO'; p.innerHTML = 'TELEPORT · BOND · SHOOT · EMOTE'; });
await p.screenshot({ path: '/workspace/armvid/card_outro_c.png' });
await b.close();
