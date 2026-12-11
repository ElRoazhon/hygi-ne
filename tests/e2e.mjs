// Tests de bout en bout sur l'aperçu local, restaurant de TEST uniquement (sauf test lecture seule).
import { chromium } from 'playwright';

const BASE = process.env.BASE || 'http://localhost:5180/';
const RESTO = process.env.RESTO || `test-apercu-${Date.now()}`;
const FS = 'https://firestore.googleapis.com/v1/projects/epack-hygiene-99e64/databases/(default)/documents';
const results = [];
const ok = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail }); console.log(`${cond ? '✅' : '❌'} ${name} ${detail}`); };

// Lecture REST avec le jeton de l'utilisateur anonyme de la page (marche avec les anciennes ET les nouvelles règles).
const token = (page) => page.evaluate(async () => {
    const dbs = await new Promise((res) => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onsuccess = () => res(r.result); });
    const all = await new Promise((res) => { const r = dbs.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); r.onsuccess = () => res(r.result); });
    return all.find((x) => x.value?.stsTokenManager)?.value.stsTokenManager.accessToken;
});
const rest = async (page, path) => {
    const t = await token(page);
    const r = await fetch(`${FS}/${path}`, { headers: t ? { Authorization: `Bearer ${t}` } : {} });
    return r.json();
};
const field = (doc, f) => { const v = doc.fields?.[f]; return v ? Object.values(v)[0] : undefined; };

const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris', permissions: [] });
await ctx.addInitScript(() => localStorage.setItem('haccp_app_unlocked', 'true'));
const errors = [];
const watch = (p) => { p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept()); };
let page = await ctx.newPage(); watch(page);
const URL = `${BASE}?resto=${RESTO}`;
const heading = (p, re) => p.getByRole('heading', { name: re }).first().waitFor({ timeout: 20000 });

try {
    // ---------- 1. Traçabilité en ligne ----------
    await page.goto(URL);
    await heading(page, /Traçabilité/);
    await page.getByTestId('trace-file').setInputFiles('tests/photo1.jpg');
    await page.locator('input[name=product]').fill('Test en ligne');
    await page.locator('input[name=batch]').fill('LOT A123');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await page.getByTestId('trace-item').filter({ hasText: 'Test en ligne' }).waitFor({ timeout: 15000 });
    ok('1a fiche affichée tout de suite', true);
    await page.waitForFunction(() => !document.querySelector('[data-testid=pending-badge]'), null, { timeout: 60000 }).catch(() => {});
    let docs = (await rest(page, `haccp_data/${RESTO}/traceability`)).documents || [];
    let d1 = docs.find((d) => field(d, 'name') === 'Test en ligne');
    ok('1b fiche dans Firebase', d1);
    ok('1c photo envoyée dans Storage (lien)', d1 && String(field(d1, 'photo')).startsWith('https://firebasestorage'), String(field(d1, 'photo')).slice(0, 70));
    ok('1d miniature présente', d1 && String(field(d1, 'thumb')).startsWith('data:image/jpeg'));
    if (d1) { const r = await fetch(field(d1, 'photo')); const buf = await r.arrayBuffer(); ok('1e photo téléchargeable', r.ok && buf.byteLength > 20000, `${Math.round(buf.byteLength / 1024)} Ko`); }

    // ---------- 2. Hors connexion ----------
    await ctx.setOffline(true);
    await page.reload();
    await heading(page, /Traçabilité/);
    ok("2a l'app s'ouvre sans réseau", true);
    ok('2b badge Hors Ligne', await page.getByTestId('offline-badge').isVisible());
    const t2c = Date.now();
    const vis = await page.getByTestId('trace-item').filter({ hasText: 'Test en ligne' }).waitFor({ timeout: 8000 }).then(() => true).catch(() => false);
    ok('2c fiche en ligne encore visible hors réseau', vis, `${Date.now() - t2c} ms`);
    await page.getByTestId('trace-file').setInputFiles('tests/photo2.jpg');
    await page.locator('input[name=product]').fill('Test hors ligne');
    await page.locator('input[name=batch]').fill('LOT B456');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    const off = page.getByTestId('trace-item').filter({ hasText: 'Test hors ligne' });
    await off.waitFor({ timeout: 15000 });
    ok('2d fiche hors ligne affichée', true);
    ok('2e badge « en attente » sur la photo', await off.getByTestId('pending-badge').isVisible());
    await page.locator('[data-testid=pending-count]:visible').waitFor({ timeout: 5000 });
    ok('2f compteur « 1 photo à envoyer »', (await page.locator('[data-testid=pending-count]:visible').innerText()).includes('1 photo'));
    const imgOk = await off.locator('img').evaluate((i) => i.complete && i.naturalWidth > 0);
    ok('2g photo visible hors ligne', imgOk);
    // On ferme l'app (page) et on la rouvre, toujours sans réseau
    await page.close();
    page = await ctx.newPage(); watch(page);
    await page.goto(URL);
    await heading(page, /Traçabilité/);
    const off2 = page.getByTestId('trace-item').filter({ hasText: 'Test hors ligne' });
    await off2.waitFor({ timeout: 10000 });
    ok('2h après fermeture/réouverture hors ligne : fiche + photo toujours là', await off2.getByTestId('pending-badge').isVisible());
    // Retour du réseau
    await ctx.setOffline(false);
    await page.waitForFunction(() => !document.querySelector('[data-testid=pending-count]'), null, { timeout: 90000 }).then(() => ok('2i réseau revenu : photo envoyée automatiquement', true)).catch(() => ok('2i réseau revenu : photo envoyée automatiquement', false));
    await page.waitForTimeout(3000);
    docs = (await rest(page, `haccp_data/${RESTO}/traceability`)).documents || [];
    const d2 = docs.find((d) => field(d, 'name') === 'Test hors ligne');
    ok('2j fiche hors ligne arrivée dans Firebase', d2);
    ok('2k lien photo Storage enregistré', d2 && String(field(d2, 'photo')).startsWith('https://firebasestorage') && field(d2, 'photoPending') === false);
    if (d2) { const r = await fetch(field(d2, 'photo')); const buf = await r.arrayBuffer(); ok('2l photo hors ligne téléchargeable', r.ok && buf.byteLength > 20000, `${Math.round(buf.byteLength / 1024)} Ko`); }
    const left = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('ehygiene-photos'); r.onsuccess = () => { const q = r.result.transaction('pending').objectStore('pending').count(); q.onsuccess = () => res(q.result); }; }));
    ok('2m copie du téléphone libérée après envoi', left === 0, `restant=${left}`);

    // ---------- 2n. Recherche par nom dans tout l'historique ----------
    await page.getByTestId('tab-traceability').click();
    await page.getByTestId('trace-search').fill('hors ligne');
    await page.getByTestId('search-item').first().waitFor({ timeout: 20000 }).catch(() => {});
    const found = await page.getByTestId('search-item').allInnerTexts();
    ok('2n recherche « hors ligne » trouve la fiche', found.length >= 1 && found.every((t) => /hors ligne/i.test(t)), `${found.length} résultat(s)`);
    await page.getByTestId('trace-search').fill('produit inexistant zzz');
    await page.waitForTimeout(500);
    ok('2o recherche sans résultat affiche 0', (await page.getByTestId('search-item').count()) === 0 && /0 résultat/.test(await page.getByTestId('search-count').innerText()));
    await page.getByTestId('trace-search').fill('');

    // ---------- 3. Réception marchandise avec photo ----------
    await page.getByTestId('tab-reception').click();
    await heading(page, /Réception/);
    await page.getByPlaceholder('Fournisseur').fill('Fournisseur test');
    await page.getByPlaceholder('Produit', { exact: true }).fill('Produit livré test');
    await page.getByPlaceholder('N° Lot').fill('LOT C789');
    await page.getByTestId('delivery-file').setInputFiles('tests/photo3.jpg');
    await page.getByRole('button', { name: 'Valider réception' }).click();
    await page.getByText('Produit livré test').waitFor({ timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector('[data-testid=pending-count]'), null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(2000);
    docs = (await rest(page, `haccp_data/${RESTO}/delivery_logs`)).documents || [];
    const d3 = docs.find((d) => field(d, 'product') === 'Produit livré test');
    ok('3 réception + photo envoyées', d3 && String(field(d3, 'photo')).startsWith('https://firebasestorage'));

    // ---------- 3b. Refroidissement ----------
    await page.getByTestId('tab-cooling').click();
    await heading(page, /Refroidissement/);
    await page.getByPlaceholder('Produit...').fill('Sauce test refroidie');
    await page.locator('input[type=time]').first().fill('14:30');
    await page.getByRole('button', { name: 'Ajouter cycle' }).click();
    await page.getByText('Sauce test refroidie').waitFor({ timeout: 10000 });
    await page.waitForTimeout(1500);
    docs = (await rest(page, `haccp_data/${RESTO}/cooling_logs`)).documents || [];
    ok('3b refroidissement enregistré', docs.some((d) => field(d, 'product') === 'Sauce test refroidie'));

    // ---------- 3c. Menu du bas : 5 onglets, tous visibles sur un téléphone ----------
    for (const id of ['traceability', 'temperature', 'reception', 'cooling', 'cleaning']) {
        await page.getByTestId(`tab-${id}`).click();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `tests/output/onglet-${id}.png` });
    }
    const boxes = await page.locator('nav [data-testid^=tab-]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.width, e.scrollWidth <= e.clientWidth + 1]; }));
    ok('3c 5 onglets en bas, aucun ne dépasse', boxes.length === 5 && boxes.every(([l, r, w, fit]) => l >= 0 && r <= 391 && w >= 60 && fit), JSON.stringify(boxes.map((b) => Math.round(b[2]))));
    ok('3d pas de défilement horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

    // ---------- 4. Friteuse ----------
    await page.getByTestId('tab-cleaning').click();
    await heading(page, /Plan de nettoyage/);
    await page.getByRole('button', { name: '+ Nouvelle tâche' }).click();
    await page.locator('input[name=zone-name]').fill('Nettoyage friteuse et huile');
    await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
    const task = page.getByTestId('cleaning-task').filter({ hasText: 'Nettoyage friteuse et huile' });
    await task.waitFor({ timeout: 10000 });
    await task.click();
    await page.getByTestId('fryer-modal').waitFor();
    ok('4a nuancier : 7 couleurs', (await page.locator('[data-testid^=shade-]').count()) === 7);
    await page.getByTestId('shade-7').click();
    ok('4b teinte 7 → « Changer l\'huile »', (await page.getByTestId('fryer-verdict').innerText()).includes("Changer l'huile"));
    await page.screenshot({ path: 'tests/output/friteuse-modal.png' });
    await page.getByTestId('fryer-save').click();
    await page.getByTestId('fryer-alert').waitFor({ timeout: 5000 });
    ok('4c alerte rouge affichée', true);
    ok('4d tâche marquée faite + dernière couleur', (await task.innerText()).includes('À changer') && (await task.innerText()).includes('Fait'));
    await page.screenshot({ path: 'tests/output/friteuse-alerte.png' });
    await page.getByTestId('fryer-alert').click();
    await page.getByTestId('shade-1').click();
    await page.getByTestId('fryer-oil-changed').check();
    await page.getByTestId('fryer-save').click();
    await page.waitForTimeout(800);
    ok("4e après « huile changée » : plus d'alerte", (await page.getByTestId('fryer-alert').count()) === 0);
    await page.waitForTimeout(2500);
    const today = await page.getByTestId('date-input').first().inputValue();
    const log = await rest(page, `haccp_logs/${RESTO}/cleaning_logs/${today}`);
    const oil = JSON.stringify(log.fields || {});
    ok('4f contrôles huile enregistrés dans Firebase', /huile_/.test(oil) && /"level"/.test(oil) && /oilChanged/.test(oil));
    // Historique
    await task.locator('h4').click();
    await page.getByTestId('history-list').waitFor();
    ok('4g historique avec les 2 contrôles', (await page.getByTestId('history-list').innerText()).includes('Huile changée'));
    await page.getByRole('button', { name: 'Fermer' }).click();

    // ---------- 5. Températures ----------
    await page.getByTestId('tab-temperature').click();
    await heading(page, /Températures/);
    await page.getByRole('button', { name: /Ajouter équipement/ }).click();
    await page.getByPlaceholder("Nom de l'équipement...").fill('Frigo test');
    await page.getByRole('button', { name: 'OK' }).click();
    const eq = page.getByTestId('equip-card').filter({ hasText: 'Frigo test' });
    await eq.waitFor({ timeout: 10000 });
    await eq.getByTestId('temp-matin').click();
    for (const k of ['3', '.', '5']) await page.getByRole('button', { name: k, exact: true }).click();
    await page.getByRole('button', { name: 'Valider' }).click();
    await page.waitForTimeout(1500);
    await page.reload();
    await heading(page, /Traçabilité/);
    await page.getByTestId('tab-temperature').click();
    await page.getByTestId('equip-card').filter({ hasText: 'Frigo test' }).waitFor();
    ok('5 température 3.5°C gardée après rechargement', (await page.getByTestId('equip-card').filter({ hasText: 'Frigo test' }).getByTestId('temp-matin').innerText()).includes('3.5'));

    // ---------- 6. Date juste après minuit ----------
    const ctx2 = await b.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris' });
    await ctx2.addInitScript(() => localStorage.setItem('haccp_app_unlocked', 'true'));
    const p2 = await ctx2.newPage();
    await p2.clock.install({ time: new Date('2026-12-12T00:30:00+01:00') });
    await p2.goto(URL);
    await heading(p2, /Traçabilité/);
    ok('6 à 00h30 le 12/12, l\'app affiche bien le 12/12', (await p2.getByTestId('date-input').first().inputValue()) === '2026-12-12');
    await ctx2.close();
} catch (e) {
    ok('ERREUR inattendue', false, e.message.split('\n')[0]);
    await page.screenshot({ path: 'tests/output/erreur.png' }).catch(() => {});
}
ok('aucune erreur JavaScript', errors.length === 0, errors.join(' | ').slice(0, 300));
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} OK — restaurant de test : ${RESTO}`);
await b.close();
