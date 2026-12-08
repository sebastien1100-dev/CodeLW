/**
 * envoyer.js — Envoie le contenu de screeps/src/ sur le serveur officiel Screeps.
 *
 *   SCREEPS_TOKEN=xxxx node screeps/outils/envoyer.js [branche]
 *
 * - Le jeton se crée dans le jeu : Account Settings → Auth Tokens (cocher l'accès au code).
 *   Ne jamais l'écrire dans le dépôt.
 * - « branche » : branche de code Screeps visée (par défaut « default »).
 *   ⚠️ L'envoi REMPLACE tous les modules de cette branche par ceux de src/.
 * - SCREEPS_SERVEUR permet de viser un autre serveur (ex. serveur privé).
 */
const fs = require('fs');
const path = require('path');

const jeton = process.env.SCREEPS_TOKEN;
const serveur = process.env.SCREEPS_SERVEUR || 'https://screeps.com';
const branche = process.argv[2] || 'default';

if (!jeton) {
    console.error('❌ Variable SCREEPS_TOKEN absente (jeton à créer dans Account Settings → Auth Tokens).');
    process.exit(1);
}

const dossier = path.join(__dirname, '..', 'src');
const modules = {};
for (const fichier of fs.readdirSync(dossier)) {
    if (fichier.endsWith('.js')) modules[fichier.slice(0, -3)] = fs.readFileSync(path.join(dossier, fichier), 'utf8');
}
if (!modules.main) {
    console.error('❌ src/main.js introuvable.');
    process.exit(1);
}

fetch(`${serveur}/api/user/code`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Token': jeton },
    body: JSON.stringify({ branch: branche, modules }),
})
    .then(async reponse => {
        const texte = await reponse.text();
        if (!reponse.ok) throw new Error(`HTTP ${reponse.status} : ${texte}`);
        console.log(`✅ ${Object.keys(modules).length} modules envoyés sur la branche « ${branche} » : ${Object.keys(modules).join(', ')}`);
    })
    .catch(erreur => {
        console.error('❌ Envoi échoué :', erreur.message);
        process.exit(1);
    });
