# Client Leek Wars local

Interface web locale pour gérer son compte Leek Wars : équipement, IA, statistiques de combats, potager.
Aucune dépendance : Python 3.8+ (bibliothèque standard) et un navigateur.

```bash
python3 client/server.py
```

Puis ouvrir http://127.0.0.1:8765 et se connecter avec ses identifiants Leek Wars (ou définir la
variable `LW_TOKEN`). Le mot de passe n'est envoyé qu'à leekwars.com, pour obtenir un jeton ;
« Se souvenir de moi » garde ce jeton dans `~/.config/lwclient/token` (droits 600).

## Pages

| Page | Contenu |
|---|---|
| Accueil | talent, habs, combats restants, bilan V/N/D, fiche résumée de chaque poireau, courbe de talent |
| Poireau | caractéristiques (base / bonus / total), choix de l'IA, armes, puces et composants : clic pour équiper / retirer (avec confirmation), infobulle avec coût, portée et effets |
| IA | liste des fichiers, éditeur (coloration, Ctrl+S), erreurs de compilation cliquables, nouveau fichier |
| Combats | historique par éleveur ou par poireau, filtre par type, victoires par jour, par type, par adversaire, combats longs |
| Analyse | pour un combat : dégâts infligés / reçus, soins, déplacements, dégâts par arme ou puce (reconstruits à partir du replay) |
| Potager | combats restants, adversaires proposés, lancement de combats solo / éleveur et résultat |

## Fonctionnement

- `server.py` sert `static/` et relaie `/api/<route>` vers `https://leekwars.com/api/<route>` avec le jeton,
  en limitant le débit à 5 requêtes/s.
- Il n'écoute que sur 127.0.0.1 et refuse toute requête sans l'en-tête `X-LW-Client` (protection contre
  les autres sites ouverts dans le navigateur).
- Les données du jeu (objets, armes, puces, composants) viennent de la page d'accueil du site et sont
  gardées 24 h dans `client/cache/` ; les messages d'erreur LeekScript viennent des traductions du
  client officiel (GitHub).
- Les modifications (équipement, IA, combats) agissent sur le vrai compte, comme sur le site.
