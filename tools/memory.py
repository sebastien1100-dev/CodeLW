#!/usr/bin/env python3
"""Mémoire des combats du potager : on garde chaque combat pour anticiper les suivants.

  python3 tools/memory.py update           # ajoute les combats récents (l'historique du site ne garde que ~7 jours)
  python3 tools/memory.py summary          # bilan : nos bêtes noires et nos proies, par poireau et par éleveur
  python3 tools/memory.py nemeses --out tools/opponents_nemeses.json   # banc avec les adversaires qui nous battent le plus

Fichier : tools/memory.json (versionné). Utilisé par fights.py pour choisir l'adversaire dans la liste
proposée par le potager : on évite ceux qui nous battent, on préfère ceux qu'on bat.
"""
import argparse
import json
import os
import sys
import time

sys.path.insert(0, os.path.dirname(__file__))
import lw  # noqa: E402

PATH = os.path.join(os.path.dirname(__file__), "memory.json")
TYPES = {0: "solo", 1: "eleveur", 2: "equipe"}


def load():
    if os.path.exists(PATH):
        with open(PATH) as f:
            return json.load(f)
    return {"fights": {}}


def save(mem):
    mem["updated"] = time.strftime("%Y-%m-%d %H:%M")
    with open(PATH, "w") as f:
        json.dump(mem, f, ensure_ascii=False, separators=(",", ":"))


def ids(side):
    return [x["id"] if isinstance(x, dict) else x for x in side]


def update():
    mem = load()
    hist = {}
    for x in lw.get(f"history/get-farmer-history/{lw.FARMER_ID}").get("fights", []):
        hist[x["id"]] = x
    for lid in lw.LEEKS.values():
        for x in lw.get(f"history/get-leek-history/{lid}").get("fights", []):
            hist[x["id"]] = x
    ours = set(lw.LEEKS.values())
    added = 0
    for fid, x in hist.items():
        if str(fid) in mem["fights"] or x.get("context") != 2 or x.get("type") not in TYPES or x.get("status") != 2:
            continue
        l1, l2 = ids(x["leeks1"]), ids(x["leeks2"])
        side = 1 if ours & set(l1) else 2
        me, opp = (l1, l2) if side == 1 else (l2, l1)
        res = "N" if x["winner"] == 0 else ("V" if x["winner"] == side else "D")
        mem["fights"][str(fid)] = {
            "d": x["date"], "t": TYPES[x["type"]], "r": res,
            "me": [i for i in me if i in ours], "opp": opp,
            "of": x.get("farmer2" if side == 1 else "farmer1"),
            "oc": x.get("composition2" if side == 1 else "composition1"),
            "on": x.get("team2_name" if side == 1 else "team1_name") or x.get("farmer2_name" if side == 1 else "farmer1_name"),
        }
        added += 1
    save(mem)
    print(f"mémoire : +{added} combats, {len(mem['fights'])} au total")


def records(mem, kind=None):
    """{clé: [V, D, N]} : par (notre poireau, poireau adverse) en solo, par éleveur adverse, par composition."""
    rec = {}

    def add(k, r):
        v = rec.setdefault(k, [0, 0, 0])
        v["VDN".index(r)] += 1

    for f in mem["fights"].values():
        if kind and f["t"] != kind:
            continue
        if f["t"] == "solo":
            for m in f["me"]:
                for o in f["opp"]:
                    add(("solo", m, o), f["r"])
            for o in f["opp"]:
                add(("leek", o), f["r"])
        elif f["t"] == "eleveur" and f.get("of") not in (None, -1):
            add(("farmer", f["of"]), f["r"])
        elif f["t"] == "equipe" and f.get("oc"):
            add(("compo", f["oc"]), f["r"])
    return rec


def win_chance(rec, key, prior, weight=2.0):
    """Chance de victoire estimée : bilan contre cet adversaire, tiré vers notre taux habituel (prior)."""
    v, d, n = rec.get(key, (0, 0, 0))
    return (v + 0.5 * n + prior * weight) / (v + d + n + weight)


def prior_of(rec, kind_prefix):
    v = d = n = 0
    for k, (a, b, c) in rec.items():
        if k[0] == kind_prefix:
            v, d, n = v + a, d + b, n + c
    return (v + 0.5 * n + 1) / (v + d + n + 2)


def choose(candidates, key_of, kind):
    """Adversaire du potager avec la meilleure chance de victoire estimée (hasard entre les ex aequo)."""
    import random
    mem = load()
    if not mem["fights"]:
        return random.choice(candidates)
    rec = records(mem)
    prior = prior_of(rec, kind)
    # à chance estimée égale, le moins fort d'abord (talent : historique d'équipe 76 % contre le tiers le plus faible,
    # 41 % contre le tiers le plus fort), puis le hasard
    scored = [(win_chance(rec, key_of(o), prior), o.get("talent", 0), random.random(), o) for o in candidates]
    scored.sort(key=lambda s: (-s[0], s[1], s[2]))
    return scored[0][3]


def summary():
    mem = load()
    rec = records(mem)
    names = {v: k for k, v in lw.LEEKS.items()}
    print(f"{len(mem['fights'])} combats en mémoire (mise à jour {mem.get('updated')})")
    for lid in lw.LEEKS.values():
        rows = [(k[2], v) for k, v in rec.items() if k[0] == "solo" and k[1] == lid]
        tot = [sum(v[i] for _, v in rows) for i in range(3)]
        nem = sorted((r for r in rows if r[1][1] >= 2), key=lambda r: -r[1][1])[:3]
        print(f"  {names[lid]:6} solo V{tot[0]} D{tot[1]} N{tot[2]} | bêtes noires (≥2 défaites) : "
              + (", ".join(f"{o} D{v[1]}/V{v[0]}" for o, v in nem) or "aucune"))
    far = sorted(((k[1], v) for k, v in rec.items() if k[0] == "farmer" and v[1] >= 2), key=lambda r: -r[1][1])[:5]
    print("  éleveurs qui nous battent le plus :", ", ".join(f"{o} D{v[1]}/V{v[0]}" for o, v in far) or "aucun")


def nemeses(out, min_losses=2):
    """Écrit un fichier d'adversaires (format opponents.json) avec ceux qui nous ont battus au moins min_losses fois."""
    import opponents
    mem = load()
    rec = records(mem)
    solo = []
    names = {v: k for k, v in lw.LEEKS.items()}
    for k, v in sorted(rec.items(), key=lambda kv: -kv[1][1]):
        if k[0] == "solo" and v[1] >= min_losses:
            e = opponents.inline(k[2])
            if e:
                solo.append({"fight": k[2], "vs": names[k[1]], "opp": e})
    teams = []
    cache = {}
    for k, v in sorted(rec.items(), key=lambda kv: -kv[1][1]):
        if k[0] != "farmer" or v[1] < min_losses + 1:
            continue
        last = max((f for f in mem["fights"].values() if f["t"] == "eleveur" and f.get("of") == k[1]), key=lambda f: f["d"])
        entries = []
        for i in last["opp"]:
            if i not in cache:
                cache[i] = opponents.inline(i)
            if cache[i]:
                entries.append(cache[i])
        if len(entries) == len(last["opp"]):
            teams.append({"fight": k[1], "opp": entries})
    with open(out, "w") as f:
        json.dump({"collected": time.strftime("%Y-%m-%d %H:%M"), "solo": solo, "teams": teams}, f, indent=1, ensure_ascii=False)
    print(f"{len(solo)} bêtes noires solo et {len(teams)} éleveurs (≥{min_losses + 1} défaites) -> {out}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("update")
    sub.add_parser("summary")
    s = sub.add_parser("nemeses")
    s.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "opponents_nemeses.json"))
    s.add_argument("--min", type=int, default=2)
    a = p.parse_args()
    if a.cmd == "update":
        update()
    elif a.cmd == "summary":
        summary()
    else:
        nemeses(a.out, a.min)


if __name__ == "__main__":
    main()
