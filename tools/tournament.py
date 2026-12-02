#!/usr/bin/env python3
"""Tournois d'IA : rejouer une manche avec ses poireaux imposés (modèle publié par l'API).

  python3 tools/tournament.py rounds                         # manches de la semaine (mode, état, nuits)
  python3 tools/tournament.py replay --round 3 --ai OptiDev  # nos poireaux imposés (IA donnée) contre les mêmes pilotés par "@expert"

Limites : les vrais adversaires sont les IA des autres joueurs (inaccessibles) ; la guerre 8c8 et l'équipe
avec tourelles sont jouées ici en "farmer" (4 contre 4) faute de type de scénario équivalent.
"""
import argparse
import os
import sys
import time
from collections import Counter

sys.path.insert(0, os.path.dirname(__file__))
import lw  # noqa: E402

MODES = {1: "solo", 2: "éleveur", 3: "Battle Royale", 4: "équipe + tourelles", 5: "guerre 8c8"}
STATS = ("life", "strength", "wisdom", "agility", "resistance", "science", "magic", "frequency", "tp", "mp", "cores", "ram")


def week():
    return lw.get("ai-tournament/get-week/0/0")


def rounds():
    w = week()
    print("semaine du", w["tournament"]["week"])
    for t in w["tournaments"]:
        print(f"manche {t['round']} (id {t['id']}) : {MODES.get(t['mode'], t['mode']):18} état {t['state']} "
              f"| {t['participants']} participants | nuit officielle {time.strftime('%d/%m %H:%M', time.gmtime(t['night2_time']))} UTC")


def inline(l, name, ai):
    chips = lw.chips()
    e = {"name": name, "level": l["level"], "ai": ai,
         "weapons": [lw.weapon_name(w) for w in l["weapons"]],
         "chips": [chips[str(c)]["name"] for c in l["chips"] if str(c) in chips]}
    for k in STATS:
        e[k] = l[k]
    return e


def replay(round_no, ai, seeds):
    t = [x for x in week()["tournaments"] if x["round"] == round_no][0]
    leeks = t["template"]["leeks"]
    solo = t["mode"] == 1
    scenarios = []
    for seed in range(1, seeds + 1):
        for swap in (0, 1):
            a = [inline(l, f"N{i}", ai) for i, l in enumerate(leeks)]
            b = [inline(l, f"E{i}", "@expert") for i, l in enumerate(leeks)]
            t1, t2 = (b, a) if swap else (a, b)
            scenarios.append({"type": "leek-wars-scenario", "version": 1, "fight": "solo" if solo else "farmer",
                              "seed": seed * 1009, "team1": t1, "team2": t2, "_me": 2 if swap else 1})
    w = l = d = 0
    errors, dealt = Counter(), Counter()
    for fid, sc in lw.run_scenarios(scenarios):
        f = lw.wait_fight(fid)
        if not f:
            continue
        if f["winner"] == 0:
            d += 1
        elif f["winner"] == sc["_me"]:
            w += 1
        else:
            l += 1
        errors.update(lw.ai_errors(fid))
        ents = {x["id"]: x for x in f["data"]["leeks"]}
        cur = None
        for a in f["data"]["actions"]:
            if a[0] == 7:
                cur = a[1]
            elif a[0] == 101 and cur in ents and ents[cur]["team"] == sc["_me"] and not ents[cur].get("summon"):
                dealt[ents[cur]["name"]] += a[2]
    lw.api("DELETE", "ai/delete", path="test_scenario.json")
    print(f"manche {round_no} ({MODES.get(t['mode'])}) [{ai}] : V{w} D{l} N{d}")
    print("dégâts par poireau :", dict(sorted(dealt.items())))
    print("erreurs IA :", dict(errors) or "aucune")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("rounds")
    s = sub.add_parser("replay")
    s.add_argument("--round", type=int, required=True)
    s.add_argument("--ai", default="Opti")
    s.add_argument("--seeds", type=int, default=8)
    args = p.parse_args()
    if args.cmd == "rounds":
        rounds()
    else:
        replay(args.round, args.ai, args.seeds)


if __name__ == "__main__":
    main()
