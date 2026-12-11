// Le logo doit rester visible hors connexion (vrai restaurant, lecture seule).
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:5180/';
const b = await chromium.launch({ channel: 'chrome' });
for (const [w, h] of [[390, 844], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR' });
    await ctx.addInitScript(() => localStorage.setItem('haccp_app_unlocked', 'true'));
    const p = await ctx.newPage();
    await p.goto(BASE + '?resto=mon-restaurant');
    await p.locator('[data-testid=logo]:visible').waitFor({ timeout: 20000 });
    await p.waitForTimeout(4000); // service worker installé + logo Firebase chargé
    const ok = async () => p.locator('[data-testid=logo]:visible').evaluate((i) => i.complete && i.naturalWidth > 0 ? i.src.split('?')[0].slice(-40) : 'CASSÉ');
    console.log(`${w}px en ligne : ${await ok()}`);
    await ctx.setOffline(true);
    await p.reload();
    await p.locator('[data-testid=logo]:visible').waitFor({ timeout: 20000 });
    await p.waitForTimeout(2500);
    const off = await ok();
    console.log(`${off !== 'CASSÉ' ? '✅' : '❌'} ${w}px hors connexion : ${off}`);
    await p.screenshot({ path: `tests/output/logo-horsligne-${w}.png` });
    await ctx.close();
}
await b.close();
