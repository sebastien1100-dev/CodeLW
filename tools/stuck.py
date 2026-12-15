"""Combats où un de nos poireaux reste longtemps sans faire de dégâts (enlisement, poireau bloqué).

  python3 tools/stuck.py                 # combats du jour (tools/cache/fights_log.json)
  python3 tools/stuck.py --all           # tous les journaux gardés (fights_log*.json)
  python3 tools/stuck.py --min 10        # seuil : tours consécutifs sans dégât (défaut 10)

Ne compte que les dégâts directs faits pendant le tour du poireau (le poison tombe au tour de la victime) ;
les trois premiers tours (approche) sont ignorés.
"""
import argparse
import glob
import json
import os
import sys
import time

import lw

CACHE = os.path.join(os.path.dirname(__file__), "cache")
DONE = os.path.join(CACHE, "stuck.json")  # combat -> séries déjà calculées (évite de relire un combat)


def get_fight(fid):
    """Lit un combat en respectant le quota de lecture du site (fight_read_quota -> attente)."""
    while True:
        f = lw.get(f"fight/get/{fid}")
        if isinstance(f, dict) and f.get("error") == "fight_read_quota":
            wait = int(f.get("retry_after", 60)) + 2
            print(f"  quota de lecture atteint, pause de {wait} s", file=sys.stderr)
            time.sleep(wait)
            continue
        return f


def fight_ids(all_logs):
    paths = sorted(glob.glob(os.path.join(CACHE, "fights_log*.json"))) if all_logs else [os.path.join(CACHE, "fights_log.json")]
    seen = {}
    for p in paths:
        if not os.path.exists(p):
            continue
        for e in json.load(open(p)):
            seen.setdefault(e["fight"], e)
    return seen


def streaks(fid):
    """Plus longue série de tours sans dégât pour chacun de nos poireaux : {nom: (longueur, tour début, tour fin)}."""
    f = get_fight(fid)
    f = f.get("fight", f)
    d = f["data"]
    ents = {l["id"]: l for l in d["leeks"]}
    ours = {i for i, l in ents.items() if l.get("type") == 0 and not l.get("summon") and l["name"] in lw.LEEKS}
    turn, cur, dealt = 0, None, 0
    run, best = {}, {}

    def close():
        if cur in ours and turn > 3:
            n = ents[cur]["name"]
            r = run.get(n)
            if dealt == 0:
                run[n] = (r[0] + 1, r[1], turn) if r else (1, turn, turn)
                if run[n][0] > best.get(n, (0,))[0]:
                    best[n] = run[n]
            else:
                run[n] = None

    for a in d["actions"]:
        k = a[0]
        if k == 6:
            turn = a[1]
        elif k == 7:
            close()
            cur, dealt = a[1], 0
        elif k == 101 and cur in ents and a[1] in ents and ents[a[1]]["team"] != ents[cur]["team"]:
            dealt += a[2]
        elif k == 5 and a[1] in ours:
            run[ents[a[1]]["name"]] = None
    close()
    return best, f.get("winner")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--min", type=int, default=10)
    args = ap.parse_args()
    found = 0
    done = json.load(open(DONE)) if os.path.exists(DONE) else {}
    for fid, e in fight_ids(args.all).items():
        if str(fid) in done:
            best = {k: tuple(v) for k, v in done[str(fid)].items()}
        else:
            try:
                best, _ = streaks(fid)
            except Exception as exc:  # combat illisible : on passe
                print(f"  {fid} : illisible ({exc})", file=sys.stderr)
                continue
            done[str(fid)] = best
            json.dump(done, open(DONE, "w"))
        for name, (n, t0, t1) in best.items():
            if n >= args.min:
                found += 1
                print(f"  {fid} {e.get('mode', '?'):6} {name:6} {n} tours sans dégât (T{t0}-T{t1}) "
                      f"contre {e.get('opp', '?')} -> {e.get('result', '?')}")
    print(f"combats bloqués (≥ {args.min} tours sans dégât) : {found}")


if __name__ == "__main__":
    main()
