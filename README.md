# eHygiène So'Chris

Application HACCP du restaurant (traçabilité, températures, suivi & hygiène).
En ligne : https://elroazhon.github.io/hygi-ne/

## Modifier l'application
1. Le code est dans `src/` (React).
2. `npm install` (une seule fois), puis `node tools/build.mjs` : génère `index.html`, `assets/`, `sw.js`.
3. Tester : `python -m http.server 5180` puis ouvrir http://localhost:5180 (restaurant de TEST automatiquement).
4. Tests automatiques : `node tests/e2e.mjs` (le serveur local doit tourner).

## Données
Firebase `epack-hygiene-99e64` : `haccp_data/<restaurant>/...`, `haccp_logs/<restaurant>/...`, photos dans Storage.
Règles de sécurité : `firestore.rules` et `storage.rules` (à coller dans la console Firebase).
