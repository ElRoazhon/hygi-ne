// LECTURE SEULE sur les vraies données : on affiche, on compte, on ne clique sur rien qui écrit.
import { chromium } from 'playwright';
import fs from 'node:fs';
const BK = process.argv[2];
const trace = JSON.parse(fs.readFileSync(`${BK}/haccp_data__mon-restaurant__traceability.json`, 'utf8'));
const countFor = (d) => trace.filter((x) => x.fields.sortDate?.stringValue === d).length;
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
await ctx.addInitScript(() => localStorage.setItem('haccp_app_unlocked', 'true'));
const p = await ctx.newPage();
const writes = [];
p.on('request', (r) => { if (r.method() !== 'GET' && /firestore.googleapis.com.*Write|firebasestorage.*o\?name/.test(r.url())) writes.push(r.url().slice(0, 100)); });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto((process.env.BASE || 'http://localhost:5180/') + '?resto=mon-restaurant');
await p.getByRole('heading', { name: /Traçabilité/ }).waitFor({ timeout: 20000 });
for (const d of ['2026-12-11', '2026-07-09', '2026-07-25', '2026-08-11', '2026-06-15']) {
    await p.getByTestId('date-input').first().fill(d);
    const t = Date.now();
    await p.waitForFunction((n) => document.querySelectorAll('[data-testid=trace-item]').length === n, countFor(d), { timeout: 25000 }).catch(() => {});
    const ms = Date.now() - t;
    const n = await p.getByTestId('trace-item').count();
    const imgs = await p.locator('[data-testid=trace-item] img').evaluateAll((els) => Promise.all(els.map((i) => i.complete ? i : new Promise((r) => { i.onload = i.onerror = () => r(i); }))).then((a) => a.map((i) => i.naturalWidth > 0)));
    console.log(`${n === countFor(d) ? '✅' : '❌'} ${d} : ${n} fiches affichées / ${countFor(d)} dans la sauvegarde — photos chargées ${imgs.filter(Boolean).length}/${imgs.length} (${ms} ms)`);
}
await p.screenshot({ path: 'tests/output/vraies-donnees-trace.png' });
// Recherche par nom : comparée à la sauvegarde
{
    const docs = trace;
    const val = (d, k) => { const f = (d.fields || d)[k]; return f && typeof f === 'object' ? Object.values(f)[0] : f ?? ''; };
    const norm = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const counts = {};
    docs.forEach((d) => { const n = norm(val(d, 'name')).trim(); if (n) counts[n] = (counts[n] || 0) + 1; });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n.split(/\s+/)[0]);
    for (const w of top) {
        const expected = docs.filter((d) => norm(`${val(d, 'name')} ${val(d, 'batch')} ${val(d, 'quantity')}`).includes(w)).length;
        const t0 = Date.now();
        await p.getByTestId('trace-search').fill(w);
        await p.waitForFunction(() => /résultat/.test(document.querySelector('[data-testid=search-count]')?.innerText || ''), null, { timeout: 30000 }).catch(() => {});
        const txt = await p.getByTestId('search-count').innerText();
        const n = Number((txt.match(/^(\d+)/) || [])[1]);
        console.log(`${n === expected ? '✅' : '❌'} recherche « ${w} » : ${n} résultat(s) / ${expected} dans la sauvegarde (${Date.now() - t0} ms)`);
    }
    await p.screenshot({ path: 'tests/output/vraies-donnees-recherche.png' });
    await p.getByTestId('trace-search').fill('');
}
await p.getByRole('button', { name: /Plan de nettoyage/ }).click();
await p.getByTestId('cleaning-task').nth(19).waitFor({ timeout: 25000 }).catch(() => {});
const tasks = await p.getByTestId('cleaning-task').count();
const fryers = await p.getByTestId('cleaning-task').filter({ has: p.locator('svg') }).filter({ hasText: /Friteuse/ }).count();
console.log(`${tasks === 20 ? '✅' : '❌'} plan de nettoyage : ${tasks} tâches (20 attendues), ${fryers} friteuses reconnues`);
await p.screenshot({ path: 'tests/output/vraies-donnees-suivi.png', fullPage: false });
await p.getByRole('button', { name: /Températures/ }).click();
await p.getByTestId('equip-card').first().waitFor({ timeout: 25000 }).catch(() => {});
console.log(`ℹ️ températures : ${await p.getByTestId('equip-card').count()} équipements affichés`);
console.log(writes.length === 0 ? '✅ aucune écriture envoyée vers Firebase' : '❌ ÉCRITURES : ' + writes.join(' | '));
console.log(errs.length ? '❌ erreurs JS : ' + errs.join(' | ') : '✅ aucune erreur JavaScript');
await b.close();
