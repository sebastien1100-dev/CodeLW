#!/usr/bin/env python3
"""Bancs de test Leek Wars, via les scénarios de test (combats gratuits et illimités).

Exemples :
  # Kador (vraie fiche) avec l'IA OptiDev contre sebo, jessy et Enzo, 8 graines x 2 côtés
  python3 tools/bench.py duel --hero Kador --ai OptiDev --opps sebo,jessy,Enzo --seeds 8

  # comparaison A/B de deux IA sur exactement les mêmes combats
  python3 tools/bench.py ab --hero Kador --ai Opti --ai2 OptiDev --opps sebo,jessy,Enzo --seeds 8

  # clone de Kador avec une autre répartition de capital (tools/builds.json)
  python3 tools/bench.py duel --hero Kador --build equilibre --opps sebo,jessy,Enzo --seeds 8

  # Kador avec un autre équipement (tools/kits.json)
  python3 tools/bench.py duel --hero Kador --kit kitC --opps Enzo --seeds 15

  # 4 contre 4 : nos poireaux contre les bots "expert"
  python3 tools/bench.py team --ai Opti --seeds 6

  # 4 contre 4 avec jessy remplacé par un clone "soutien" (répartition + équipement)
  python3 tools/bench.py team --ai OptiDev --clone jessy=soutien_sci400:kit_soutien --seeds 6

  # envoyer un fichier d'IA du dépôt sur Leek Wars
  python3 tools/bench.py upload ais/Opti.leek --as OptiDev

Méthode : chaque graine est jouée des deux côtés de la carte. Un écart de moins de ~10 points
sur 48 combats est du bruit ; refaire une série avec --seed0 différent avant de conclure.
"""
import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import lw  # noqa: E402
import capital  # noqa: E402

HERE = os.path.dirname(__file__)
STATS = ("life", "strength", "wisdom", "agility", "resistance", "science", "magic",
         "frequency", "tp", "mp", "cores", "ram")


def load(name):
    with open(os.path.join(HERE, name)) as f:
        return json.load(f)


def opponent(o, ai):
    if o in lw.BOTS:
        return {"bot": o, "ai": "@expert"}
    return {"leek": o, "ai": ai}


def clone_entry(name, build, kit, ai, verbose=True):
    """Clone "inline" d'un poireau : stats recalculées depuis une répartition de capital (builds.json),
    bonus de composants conservés, armes/puces actuelles ou celles d'un kit (kits.json)."""
    lid = lw.LEEKS[name]
    l = lw.leek(lid)
    b = load("builds.json")[build]
    if l["level"] >= 301 and build + "_niv301" in load("builds.json"):
        b = load("builds.json")[build + "_niv301"]
    stats, bought, spent = capital.build_stats(b, l["level"])
    for k in STATS:  # bonus des composants = total - base achetée (les scénarios refusent les valeurs négatives)
        stats[k] = max(0, stats[k] + l["total_" + k] - l[k])
    lo = dict(lw.loadout(lid))
    if kit:
        lo.update({k: v for k, v in load("kits.json")[kit].items() if k in ("weapons", "chips")})
    if verbose:
        print(f"  clone {name} [{build}{'/' + kit if kit else ''}] capital {spent}/{capital.total_capital(l['level'])} -> "
              + ", ".join(f"{k} {stats[k]}" for k in ("life", "strength", "wisdom", "resistance", "science", "agility", "tp", "mp")))
    return {"name": (name + "_" + build)[:20], "level": l["level"], "ai": ai,
            "weapons": lo["weapons"], "chips": lo["chips"], **stats}


def hero_entry(args, ai):
    if args.build:
        return clone_entry(args.hero, args.build, args.kit, ai)
    entry = {"leek": args.hero, "ai": ai}
    if args.kit:
        kit = dict(load("kits.json")[args.kit])
        kit.setdefault("components", lw.loadout(lw.LEEKS[args.hero])["components"])  # sans composants : 1 cœur, l'IA plante
        entry["loadout"] = kit
    return entry


def score(fights, side_of):
    w = l = d = 0
    errors = {}
    for fid, sc in fights:
        r = lw.wait_fight(fid)
        if not r or "winner" not in r:
            continue
        side = side_of(sc)
        if r["winner"] == 0:
            d += 1
        elif r["winner"] == side:
            w += 1
        else:
            l += 1
        for k, n in lw.ai_errors(fid).items():
            errors[k] = errors.get(k, 0) + n
    n = w + l + d
    return w, l, d, n, errors


def report(label, res):
    w, l, d, n, errors = res
    pct = 100 * w // max(1, n)
    print(f"{label} : V{w} D{l} N{d} sur {n} ({pct}%)" + (f"  erreurs IA={errors}" if errors else ""))


def duel(args, ai):
    me = hero_entry(args, ai)
    opps = [o for o in args.opps.split(",") if o != args.hero]
    scenarios = []
    for seed in range(args.seed0, args.seed0 + args.seeds):
        for o in opps:
            for swap in (0, 1):
                t1, t2 = [me], [opponent(o, args.opp_ai)]
                if swap:
                    t1, t2 = t2, t1
                scenarios.append({"type": "leek-wars-scenario", "version": 1, "fight": "solo",
                                  "seed": seed * 7919 + len(o) * 13, "team1": t1, "team2": t2,
                                  "_hero_team": 2 if swap else 1})
    fights = lw.run_scenarios(scenarios, args.path)
    return score(fights, lambda sc: sc["_hero_team"])


def team(args):
    clones = {}
    for c in args.clone or []:  # nom=répartition[:kit]
        name, spec = c.split("=")
        build, _, kit = spec.partition(":")
        clones[name] = clone_entry(name, build, kit or None, args.ai)
    mine = [clones.get(n, {"leek": n, "ai": args.ai}) for n in lw.LEEKS]
    bots = [{"bot": b, "ai": "@expert"} for b in lw.BOTS[:4]]
    scenarios = []
    for seed in range(args.seed0, args.seed0 + args.seeds):
        for swap in (0, 1):
            t1, t2 = (bots, mine) if swap else (mine, bots)
            scenarios.append({"type": "leek-wars-scenario", "version": 1, "fight": "farmer",
                              "seed": seed * 104729, "team1": t1, "team2": t2, "_hero_team": 2 if swap else 1})
    fights = lw.run_scenarios(scenarios, args.path)
    return score(fights, lambda sc: sc["_hero_team"])


def real(args, ai):
    """Nos poireaux (vrais, ou clones via --clone) contre les adversaires réels qui nous ont battus (opponents.json)."""
    data = load(getattr(args, "data", None) or "opponents.json")
    opp_ai = getattr(args, "opp_ai_real", None)
    strip = lambda e: {k: v for k, v in e.items() if not k.startswith("_")} | ({"ai": opp_ai} if opp_ai else {})  # noqa: E731
    clones = {}
    for c in getattr(args, "clone", None) or []:
        name, spec = c.split("=")
        build, _, kit = spec.partition(":")
        clones[name] = clone_entry(name, build, kit or None, ai)
    def me(n):
        if n in clones:
            return clones[n]
        e = {"leek": n, "ai": ai}
        if getattr(args, "kit", None) and n == (args.hero or n):
            kit = dict(load("kits.json")[args.kit])
            kit.setdefault("components", lw.loadout(lw.LEEKS[n])["components"])
            e["loadout"] = kit
        return e
    scenarios = []
    for seed in range(args.seed0, args.seed0 + args.seeds):
        if args.mode == "solo":
            for o in data["solo"]:
                hero = args.hero or o["vs"]
                for swap in (0, 1):
                    t1, t2 = [me(hero)], [strip(o["opp"])]
                    if swap:
                        t1, t2 = t2, t1
                    scenarios.append({"type": "leek-wars-scenario", "version": 1, "fight": "solo",
                                      "seed": seed * 7919 + o["fight"] % 1000, "team1": t1, "team2": t2,
                                      "_hero_team": 2 if swap else 1})
        else:
            for t in data["teams"]:
                mine = [me(n) for n in lw.LEEKS]
                opp = [strip(e) for e in t["opp"]]
                for swap in (0, 1):
                    t1, t2 = (opp, mine) if swap else (mine, opp)
                    scenarios.append({"type": "leek-wars-scenario", "version": 1, "fight": "farmer",
                                      "seed": seed * 104729 + t["fight"] % 1000, "team1": t1, "team2": t2,
                                      "_hero_team": 2 if swap else 1})
    fights = lw.run_scenarios(scenarios, args.path)
    return score(fights, lambda sc: sc["_hero_team"])


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("duel", "ab"):
        s = sub.add_parser(name)
        s.add_argument("--hero", required=True, choices=list(lw.LEEKS))
        s.add_argument("--ai", default="Opti")
        if name == "ab":
            s.add_argument("--ai2", required=True)
        s.add_argument("--opp-ai", default="Opti", help="IA de nos poireaux adverses")
        s.add_argument("--opps", default="sebo,jessy,Enzo,Kador", help="poireaux du compte et/ou bots, séparés par des virgules")
        s.add_argument("--kit", help="équipement de tools/kits.json")
        s.add_argument("--build", help="répartition de capital de tools/builds.json (clone inline)")
    s = sub.add_parser("team")
    s.add_argument("--ai", default="Opti")
    s.add_argument("--clone", action="append", help="remplacer un poireau par un clone : nom=répartition[:kit] (répétable)")
    s = sub.add_parser("real", help="contre les adversaires réels qui nous ont battus (tools/opponents.json)")
    s.add_argument("--mode", choices=["solo", "team"], default="team")
    s.add_argument("--ai", default="Opti")
    s.add_argument("--hero", choices=list(lw.LEEKS), help="mode solo : ce poireau contre tous (sinon le poireau qui a perdu)")
    s.add_argument("--clone", action="append", help="remplacer un poireau par un clone : nom=répartition[:kit]")
    s.add_argument("--kit", help="équipement (kits.json, composants compris) pour --hero")
    s.add_argument("--data", help="fichier d'adversaires dans tools/ (défaut opponents.json)")
    s.add_argument("--opp-ai", dest="opp_ai_real", help="IA des adversaires (défaut @expert), ex. un fichier de l'éditeur")
    s = sub.add_parser("upload")
    s.add_argument("file")
    s.add_argument("--as", dest="target", required=True, help="chemin du fichier sur Leek Wars")
    for s in sub.choices.values():
        if s.prog.split()[-1] != "upload":
            s.add_argument("--seeds", type=int, default=8)
            s.add_argument("--seed0", type=int, default=1)
            s.add_argument("--path", default="test_scenario.json", help="fichier de scénario (un par banc parallèle)")
    args = p.parse_args()

    if args.cmd == "upload":
        with open(args.file) as f:
            problems = lw.upload_ai(args.target, f.read())
        print("compilé sans erreur" if problems == [] else problems)
    elif args.cmd == "duel":
        report(f"{args.hero} [{args.ai}]", duel(args, args.ai))
    elif args.cmd == "ab":
        report(f"{args.hero} [{args.ai}]", duel(args, args.ai))
        report(f"{args.hero} [{args.ai2}]", duel(args, args.ai2))
    elif args.cmd == "team":
        report(f"4c4 [{args.ai}] contre bots", team(args))
    elif args.cmd == "real":
        report(f"{args.mode} [{args.ai}] contre adversaires réels", real(args, args.ai))
    if args.cmd != "upload":
        lw.api("DELETE", "ai/delete", path=args.path)  # ne pas laisser le fichier de scénario dans l'éditeur


if __name__ == "__main__":
    main()
