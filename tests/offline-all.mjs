// Hors connexion, TOUS les onglets : saisie sans réseau, fermeture/réouverture, puis envoi au retour du réseau.
// Restaurant de TEST uniquement.
import { chromium } from 'playwright';
const BASE = process.env.BASE || 'http://localhost:5180/';
const R = `test-apercu-hl-${Date.now()}`;
const FS = 'https://firestore.googleapis.com/v1/projects/epack-hygiene-99e64/databases/(default)/documents';
const ok = (n, c, d = '') => { (c ? pass : fail).push(n); console.log(`${c ? '✅' : '❌'} ${n} ${d}`); };
const pass = [], fail = [];
const token = (page) => page.evaluate(async () => {
    const dbs = await new Promise((res) => { const r = indexedDB.open('firebaseLocalStorageDb'); r.onsuccess = () => res(r.result); });
    const all = await new Promise((res) => { const r = dbs.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll(); r.onsuccess = () => res(r.result); });
    return all.find((x) => x.value?.stsTokenManager)?.value.stsTokenManager.accessToken;
});
const rest = async (page, path) => (await fetch(`${FS}/${path}`, { headers: { Authorization: `Bearer ${await token(page)}` } })).json();
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
await ctx.addInitScript(() => localStorage.setItem('haccp_app_unlocked', 'true'));
const errors = [];
const open = async () => { const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('dialog', (d) => d.accept()); await p.goto(`${BASE}?resto=${R}`); await p.getByRole('heading', { name: /Traçabilité/ }).first().waitFor({ timeout: 25000 }); return p; };
const tab = async (p, id, re) => { await p.getByTestId(`tab-${id}`).click(); await p.getByRole('heading', { name: re }).first().waitFor({ timeout: 15000 }); };

let p = await open();
// --- Préparation en ligne : un frigo, deux tâches de nettoyage, puis visite de chaque onglet ---
await tab(p, 'temperature', /Températures/);
await p.getByRole('button', { name: /Ajouter équipement/ }).click();
await p.getByPlaceholder("Nom de l'équipement...").fill('Frigo HL');
await p.getByRole('button', { name: 'OK' }).click();
await p.getByTestId('equip-card').filter({ hasText: 'Frigo HL' }).waitFor();
await tab(p, 'cleaning', /Plan de nettoyage/);
for (const n of ['Plan de travail HL', 'Friteuse HL']) {
    await p.getByRole('button', { name: '+ Nouvelle tâche' }).click();
    await p.locator('input[name=zone-name]').fill(n);
    await p.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await p.getByTestId('cleaning-task').filter({ hasText: n }).waitFor();
}
await tab(p, 'reception', /Réception/); await tab(p, 'cooling', /Refroidissement/); await tab(p, 'traceability', /Traçabilité/);
await p.waitForTimeout(4000);
const today = await p.getByTestId('date-input').first().inputValue();

// --- Coupure du réseau, fermeture, réouverture sans réseau ---
await ctx.setOffline(true);
await p.close();
p = await open();
ok('A l\'app s\'ouvre sans réseau', true);
ok('B logo visible sans réseau', await p.locator('[data-testid=logo]:visible').evaluate((i) => i.complete && i.naturalWidth > 0));
ok('C badge Hors Ligne', await p.getByTestId('offline-badge').isVisible());

// Traçabilité
await p.getByTestId('trace-file').setInputFiles('tests/photo1.jpg');
await p.locator('input[name=product]').fill('Steak HL');
await p.locator('input[name=batch]').fill('LOT HL1');
await p.getByRole('button', { name: 'Enregistrer' }).click();
await p.getByTestId('trace-item').filter({ hasText: 'Steak HL' }).waitFor({ timeout: 15000 });
ok('D traçabilité + photo sans réseau', true);
// Recherche sur ce qui est gardé dans le téléphone
await p.getByTestId('trace-search').fill('steak');
await p.waitForTimeout(3000);
const cnt = await p.getByTestId('search-count').innerText();
ok('E recherche sans réseau (fiches gardées sur le téléphone)', (await p.getByTestId('search-item').count()) >= 1, cnt);
await p.getByTestId('trace-search').fill('');

// Températures
await tab(p, 'temperature', /Températures/);
const eq = p.getByTestId('equip-card').filter({ hasText: 'Frigo HL' });
await eq.waitFor({ timeout: 10000 });
ok('F frigo visible sans réseau', true);
await eq.getByTestId('temp-matin').click();
for (const k of ['4', '.', '2']) await p.getByRole('button', { name: k, exact: true }).click();
await p.getByRole('button', { name: 'Valider' }).click();
await p.waitForTimeout(800);
ok('G température 4.2 notée sans réseau', (await eq.getByTestId('temp-matin').innerText()).includes('4.2'));

// Nettoyage + friteuse
await tab(p, 'cleaning', /Plan de nettoyage/);
const t1 = p.getByTestId('cleaning-task').filter({ hasText: 'Plan de travail HL' });
await t1.waitFor({ timeout: 10000 });
await t1.click();
await p.waitForTimeout(600);
ok('H tâche cochée sans réseau', (await t1.innerText()).includes('Fait'));
const t2 = p.getByTestId('cleaning-task').filter({ hasText: 'Friteuse HL' });
await t2.click();
await p.getByTestId('shade-2').click();
await p.getByTestId('fryer-save').click();
await p.waitForTimeout(600);
ok('I contrôle huile sans réseau', (await t2.innerText()).includes('Fait'));

// Réception
await tab(p, 'reception', /Réception/);
await p.getByPlaceholder('Fournisseur').fill('Metro HL');
await p.getByPlaceholder('Produit', { exact: true }).fill('Crème HL');
await p.getByPlaceholder('N° Lot').fill('LOT HL2');
await p.getByTestId('delivery-file').setInputFiles('tests/photo3.jpg');
await p.getByRole('button', { name: 'Valider réception' }).click();
await p.getByText('Crème HL').waitFor({ timeout: 15000 });
ok('J réception + photo sans réseau', true);

// Refroidissement + congélation avec stock
await tab(p, 'cooling', /Refroidissement/);
await p.getByPlaceholder('Produit...').fill('Sauce HL');
await p.locator('input[type=time]').first().fill('15:00');
await p.getByRole('button', { name: 'Ajouter cycle' }).click();
await p.getByText('Sauce HL').waitFor({ timeout: 10000 });
ok('K refroidissement sans réseau', true);
await p.getByText('Congélation', { exact: true }).click();
await p.getByPlaceholder('Produit...').fill('Bœuf HL');
await p.locator('input[type=time]').first().fill('15:30');
await p.getByText('Ajouter au stock').click();
await p.getByRole('button', { name: 'Ajouter cycle' }).click();
await p.getByText('Bœuf HL').first().waitFor({ timeout: 10000 });
await p.getByRole('button', { name: /stock congelé/ }).click();
await p.getByText('Bœuf HL').first().waitFor({ timeout: 10000 }).then(() => ok('L congélation + stock congelé sans réseau', true)).catch(() => ok('L congélation + stock congelé sans réseau', false));

// Fermeture et réouverture toujours sans réseau
await p.waitForTimeout(1500);
await p.close();
p = await open();
ok('M après réouverture sans réseau : fiche traçabilité là', await p.getByTestId('trace-item').filter({ hasText: 'Steak HL' }).waitFor({ timeout: 10000 }).then(() => true).catch(() => false));
const pend = await p.locator('[data-testid=pending-count]:visible').innerText().catch(() => '');
ok('N compteur de photos à envoyer', /2 photos/.test(pend), pend);
await tab(p, 'temperature', /Températures/);
ok('O température toujours là', (await p.getByTestId('equip-card').filter({ hasText: 'Frigo HL' }).getByTestId('temp-matin').innerText()).includes('4.2'));
await tab(p, 'cleaning', /Plan de nettoyage/);
ok('P nettoyage toujours là', (await p.getByTestId('cleaning-task').filter({ hasText: 'Plan de travail HL' }).innerText()).includes('Fait'));

// --- Retour du réseau ---
await ctx.setOffline(false);
await p.waitForFunction(() => !document.querySelector('[data-testid=pending-count]'), null, { timeout: 90000 }).then(() => ok('Q photos envoyées au retour du réseau', true)).catch(() => ok('Q photos envoyées au retour du réseau', false));
await p.waitForTimeout(5000);
const f = (d, k) => { const v = d.fields?.[k]; return v ? Object.values(v)[0] : undefined; };
const tr = (await rest(p, `haccp_data/${R}/traceability`)).documents || [];
ok('R Firebase : traçabilité avec photo', tr.some((d) => f(d, 'name') === 'Steak HL' && String(f(d, 'photo')).startsWith('https://firebasestorage')));
const dl = (await rest(p, `haccp_data/${R}/delivery_logs`)).documents || [];
ok('S Firebase : réception avec photo', dl.some((d) => f(d, 'product') === 'Crème HL' && String(f(d, 'photo')).startsWith('https://firebasestorage')));
const temp = JSON.stringify(await rest(p, `haccp_logs/${R}/temperatures/${today}`));
ok('T Firebase : température 4.2', temp.includes('4.2'));
const cl = JSON.stringify(await rest(p, `haccp_logs/${R}/cleaning_logs/${today}`));
ok('U Firebase : nettoyage + contrôle huile', /booleanValue":\s*true/.test(cl) && /huile_/.test(cl));
const co = (await rest(p, `haccp_data/${R}/cooling_logs`)).documents || [];
ok('V Firebase : refroidissement + congélation', co.some((d) => f(d, 'product') === 'Sauce HL') && co.some((d) => f(d, 'product') === 'Bœuf HL'));
const fz = (await rest(p, `haccp_data/${R}/frozen_stock`)).documents || [];
ok('W Firebase : stock congelé', fz.some((d) => f(d, 'product') === 'Bœuf HL'));
ok('X aucune erreur JavaScript', errors.length === 0, errors.join(' | '));
console.log(`\n${pass.length}/${pass.length + fail.length} OK — restaurant de test : ${R}`);
await b.close();
