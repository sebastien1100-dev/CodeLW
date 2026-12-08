# Screeps — colonie de départ

Bot JavaScript pour [Screeps](https://screeps.com). Les noms de l'API du jeu restent en anglais
(`creep.harvest`, `STRUCTURE_SPAWN`…) ; tout le reste (rôles, variables, commentaires, messages) est en français.

## Organisation

Screeps ne gère pas les sous-dossiers : tous les modules sont à plat dans `src/` et se chargent par
leur nom, sans `./` ni `.js` (`require('role.recolteur')`).

| Fichier | Rôle |
|---|---|
| `src/main.js` | Point d'entrée, exécuté à chaque tick : ménage de la mémoire, tours, spawns, creeps |
| `src/config.js` | Réglages : effectifs par rôle, motif de corps, seuils de réparation, rapport console |
| `src/gestion.spawn.js` | Choix du prochain creep à fabriquer et de son corps (adapté à l'énergie de la salle) |
| `src/gestion.tours.js` | Tours (RCL 3+) : attaquer les ennemis, soigner, réparer |
| `src/outils.energie.js` | Ravitaillement commun : énergie au sol, conteneurs/stockage, puis récolte sur une source attitrée |
| `src/role.recolteur.js` | Remplit spawn, extensions et tours ; améliore le contrôleur quand tout est plein |
| `src/role.ameliorateur.js` | Fait monter le niveau du contrôleur (RCL) |
| `src/role.batisseur.js` | Construit les chantiers, sinon répare, sinon améliore |
| `outils/test-fumee.js` | Test hors jeu dans une salle factice (attrape les erreurs avant l'envoi) |
| `outils/envoyer.js` | Envoi du code sur le serveur via l'API |

## Comment ça marche

À chaque tick, `main.js` :
1. efface de `Memory` les creeps morts ;
2. fait agir les tours ;
3. fabrique le premier rôle en sous-effectif, dans l'ordre de `config.effectifs`
   (récolteurs d'abord). Le corps répète `[WORK, CARRY, MOVE]` autant que l'énergie maximale de
   la salle le permet. S'il n'y a plus aucun récolteur, il fabrique tout de suite avec l'énergie
   disponible pour ne pas rester bloqué ;
4. fait travailler chaque creep selon `memory.role`. Une erreur sur un creep est affichée en
   console sans arrêter les autres.

Chaque creep alterne entre deux états (`memory.travaille`) : il remplit son sac, puis il le vide
en travaillant.

## Tester hors jeu

```bash
node screeps/outils/test-fumee.js
```

Ce test fait tourner 600 ticks dans une salle très simplifiée. Il vérifie que le code ne plante pas et
que les trois rôles existent et travaillent. Il ne remplace pas un essai en jeu (pas de vrais
chemins ni de fatigue, par exemple).

## Mettre le code en jeu

**Option 1, copier-coller.** Dans l'onglet *Script* du jeu, crée un module par fichier de `src/`,
sous le même nom sans `.js`, et colle son contenu.

**Option 2, client Steam.** Le client synchronise un dossier local (bouton *Open local folder* dans
l'onglet *Script*). Il suffit d'y copier les fichiers de `src/`.

**Option 3, l'API.** Crée un jeton dans *Account Settings → Auth Tokens*, puis :

```bash
SCREEPS_TOKEN=ton_jeton node screeps/outils/envoyer.js default
```

⚠️ L'envoi remplace tous les modules de la branche visée. Ne mets jamais le jeton dans le dépôt.

Depuis une session Claude Code cloud, le jeton est enregistré dans l'environnement et le proxy
l'ajoute lui-même (en-tête `X-Token`). On passe donc une valeur bidon et on fait passer Node par le proxy :

```bash
SCREEPS_TOKEN=proxy-injected NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt node screeps/outils/envoyer.js default
```

## Premiers pas en jeu

1. Pose ton spawn et nomme-le comme tu veux (le code gère tous les spawns).
2. Les récolteurs, améliorateurs et bâtisseurs apparaissent automatiquement.
3. Au RCL 2, pose des **extensions** près du spawn avec le bouton *Construct* : les bâtisseurs
   s'en chargent. Plus d'extensions, c'est des creeps plus gros.
4. Au RCL 3, pose une **tour** : les récolteurs la ravitaillent et elle défend la salle.
5. Pour ajuster les effectifs, modifie `src/config.js`.
