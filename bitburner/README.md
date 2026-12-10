# Bitburner — kit de démarrage

Scripts NS2 (`.js`) à copier dans le jeu.

| Script | Rôle | RAM approx. |
|---|---|---|
| `hack.js` | Worker : weaken / grow / hack en boucle sur une cible | ~2,4 Go |
| `deploy.js` | Scanne le réseau, NUKE tout ce qui est possible, choisit la cible et lance `hack.js` partout (sur home après s'être arrêté) | ~7 Go |
| `batch.js` | Chef d'orchestre HWGW : prépare la cible puis enchaîne des batchs hack/weaken/grow/weaken synchronisés | ~8 Go |
| `w-hack.js`, `w-grow.js`, `w-weaken.js`, `w-share.js`, `w-xp.js` | Workers de `batch.js` (une action chacun ; share = réputation, xp = expérience) | ~1,7 Go (share 4 Go) |
| `path.js` | Affiche le chemin vers un serveur et la commande connect…; backdoor à copier | ~1,8 Go |
| `buy-servers.js` | Achète des serveurs perso de N Go puis améliore les plus petits (API v3 `ns.cloud`) | ~? Go (`mem`) |

## Installation dans le jeu

Dans le terminal du jeu, pour chaque fichier :

```
nano hack.js
```

coller le contenu, `Ctrl+S` pour sauvegarder, `Esc` pour fermer. Idem pour `deploy.js` et `buy-servers.js`.

## Utilisation

```
killall                    # libérer home avant de redéployer
run deploy.js              # cible choisie automatiquement
run deploy.js joesguns     # cible forcée
run deploy.js "" 8         # garder 8 Go libres sur home (quand home aura plus de RAM)
run buy-servers.js 64      # serveurs perso de 64 Go, puis relancer deploy.js
```

Relancer `deploy.js` à chaque fois que :
- le niveau de hacking a bien monté (la cible change : n00dles → joesguns → phantasy…),
- un nouveau programme de port est obtenu (`BruteSSH.exe`, `FTPCrack.exe`…),
- on a acheté de la RAM ou des serveurs.

## Chef d'orchestre (remplace deploy.js + hack.js)

```
killall
run batch.js                 # cible automatique, 16 Go gardés libres sur home
run batch.js --target max-hardware   # cible forcée
run batch.js --share 0.25    # 25 % de la RAM prêtée aux factions (réputation)
run batch.js --xp 0.5        # 50 % de la RAM en weaken pour l'expérience de hacking
run batch.js --reserve 32    # garder 32 Go libres sur home
# la fenêtre de suivi s'ouvre toute seule (sinon : tail <pid>)
```

Il reprend tout seul les nouveaux serveurs (rootés ou achetés) à chaque manche.

## Premiers pas conseillés

1. Rejoindre une université (Rothman, Sector-12) → cours gratuit « Computer Science » jusqu'au niveau ~10.
2. `run deploy.js` dès que les scripts sont en place.
3. Créer `BruteSSH.exe` (Create Program) puis `FTPCrack.exe` dès que possible.
4. Investir l'argent : RAM de home (Alpha Ent. / boutique) et Hacknet au début, puis serveurs perso.
5. Rejoindre CyberSec (backdoor sur `CSEC`) pour les premières augmentations.
