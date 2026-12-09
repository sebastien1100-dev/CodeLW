"""Au passage niveau 301 : met tout le capital libre de jessy et Kador en force (accord de l'utilisateur du 07/12,
banc : force 86 %/83 % contre vie 82 %/82 % et TP 82 %/81 %). Ne fait rien tant que le poireau n'a pas de capital."""
import json
import sys

import capital
import lw

TARGETS = ["jessy", "Kador"]


def spend(name):
    lid = lw.LEEKS[name]
    l = lw.leek(lid)
    cap, lvl, st = l.get("capital", 0), l["level"], l["strength"]
    if lvl < 301 or cap <= 0:
        print(f"{name} : niveau {lvl}, capital libre {cap} -> rien à faire")
        return
    # L'API attend les points achetés (vérifié le 09/12 : envoyer le capital renvoie not_enough_capital).
    bought = l["strength"]  # approximation : force achetée = force de base (les composants ne donnent pas de force)
    pts = capital.buy("stat", cap + capital.cost("stat", bought))[0] - bought
    if pts <= 0:
        print(f"{name} : capital libre {cap} insuffisant pour un point de force -> rien à faire")
        return
    for val in (pts,):
        r = lw.api("POST", "leek/spend-capital", leek_id=lid, characteristics=json.dumps({"strength": val}))
        after = lw.leek(lid)
        if after.get("capital", 0) < cap:
            print(f"{name} : capital {cap} -> {after.get('capital', 0)}, force {st} -> {after['strength']}")
            return
        print(f"{name} : essai strength={val} refusé ou sans effet ({r})")
    print(f"{name} : ÉCHEC, capital non dépensé", file=sys.stderr)


if __name__ == "__main__":
    for n in TARGETS:
        spend(n)
