#!/usr/bin/env python3
"""Client local Leek Wars : un petit serveur web (bibliothèque standard uniquement) qui sert
l'interface de client/static/ et relaie les appels vers https://leekwars.com/api/.

  python3 client/server.py              # puis ouvrir http://127.0.0.1:8765
  python3 client/server.py --port 9000

Authentification, au choix :
  - variable d'environnement LW_TOKEN (jeton de connexion Leek Wars) ;
  - formulaire de connexion de l'interface (identifiant + mot de passe -> farmer/login-token) ;
    le jeton reste en mémoire, ou dans ~/.config/lwclient/token si « se souvenir » est coché ;
  - aucun des deux : les requêtes partent sans en-tête (environnement où un proxy injecte la clé).

Le serveur n'écoute que sur 127.0.0.1 et exige l'en-tête X-LW-Client sur toutes les routes
d'API, ce qu'un autre site ouvert dans le navigateur ne peut pas envoyer (pas de CORS).
"""
import argparse
import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(HERE, "static")
CACHE = os.path.join(HERE, "cache")
API = "https://leekwars.com/api/"
TOKEN_FILE = os.path.join(os.path.expanduser("~"), ".config", "lwclient", "token")
GAMEDATA_TTL = 24 * 3600

state = {"token": os.environ.get("LW_TOKEN") or None}
if not state["token"] and os.path.exists(TOKEN_FILE):
    with open(TOKEN_FILE) as f:
        state["token"] = f.read().strip() or None

_rate_lock = threading.Lock()
_last_call = [0.0]


def lw_call(method, endpoint, params=None, token=True):
    """Appel à l'API Leek Wars, limité à 5 req/s, avec nouvelle tentative sur rate_limit.

    GET : paramètres dans l'URL ; DELETE : corps JSON (le serveur ignore les formulaires
    sur DELETE) ; POST/PUT : formulaire. Renvoie (code HTTP, objet JSON ou texte).
    """
    params = params or {}
    url = API + endpoint.lstrip("/")
    data, headers = None, {"Accept": "application/json"}
    if method == "GET":
        if params:
            url += "?" + urllib.parse.urlencode(params)
    elif method == "DELETE":
        data = json.dumps(params).encode()
        headers["Content-Type"] = "application/json"
    else:
        data = urllib.parse.urlencode(params).encode()
        headers["Content-Type"] = "application/x-www-form-urlencoded"
    if token and state["token"]:
        headers["Authorization"] = "Bearer " + state["token"]
    code, body = 0, None
    for _ in range(5):
        with _rate_lock:
            wait = 0.22 - (time.time() - _last_call[0])
            if wait > 0:
                time.sleep(wait)
            _last_call[0] = time.time()
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                code, raw = r.status, r.read()
        except urllib.error.HTTPError as e:
            code, raw = e.code, e.read()
        except urllib.error.URLError as e:
            return 502, {"error": "network", "detail": str(e.reason)}
        try:
            body = json.loads(raw)
        except ValueError:
            body = raw.decode("utf-8", "replace")
        if isinstance(body, dict) and body.get("error") == "rate_limit":
            time.sleep(float(body.get("retry_after", 1)))
            continue
        return code, body
    return code, body


def gamedata():
    """Données du jeu (objets, armes, puces, composants) extraites de la page d'accueil du site,
    réduites à ce dont l'interface a besoin et gardées 24 h en cache."""
    path = os.path.join(CACHE, "gamedata.json")
    if os.path.exists(path) and time.time() - os.path.getmtime(path) < GAMEDATA_TTL:
        with open(path) as f:
            return json.load(f)
    try:
        req = urllib.request.Request("https://leekwars.com/", headers={"Accept": "text/html"})
        with urllib.request.urlopen(req, timeout=30) as r:
            html = r.read().decode("utf-8", "replace")
        i = html.find("var __DATA__=")
        raw, _ = json.JSONDecoder().raw_decode(html[i + len("var __DATA__="):])
        d = raw["data"]
    except Exception:  # noqa: BLE001 - site injoignable : dernière copie si elle existe
        if os.path.exists(path):
            with open(path) as f:
                return json.load(f)
        raise
    keep = ("id", "name", "level", "min_range", "max_range", "cost", "cooldown", "effects",
            "area", "los", "max_uses", "template", "item", "launch_type")
    out = {
        "items": {k: {"id": v["id"], "name": v["name"], "type": v["type"], "level": v["level"]}
                  for k, v in d["items"].items()},
        "weapons": {k: {f: v.get(f) for f in keep} for k, v in d["weapons"].items()},
        "chips": {k: {f: v.get(f) for f in keep} for k, v in d["chips"].items()},
        "components": {str(v["template"]): {"name": v["name"], "stats": v["stats"]}
                       for v in d["components"].values()},
    }
    os.makedirs(CACHE, exist_ok=True)
    with open(path, "w") as f:
        json.dump(out, f)
    return out


def error_messages():
    """Messages d'erreur LeekScript en français, lus dans les traductions du client officiel
    (dépôt GitHub leek-wars/leek-wars) et gardés en cache ; {} si indisponibles."""
    path = os.path.join(CACHE, "errors_fr.json")
    if os.path.exists(path) and time.time() - os.path.getmtime(path) < 7 * GAMEDATA_TTL:
        with open(path) as f:
            return json.load(f)
    url = "https://raw.githubusercontent.com/leek-wars/leek-wars/master/src/lang/fr/leekscript.json"
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            d = json.load(r)
        out = {k[len("error_"):]: v for k, v in d.items() if k.startswith("error_")}
    except Exception:  # noqa: BLE001
        if os.path.exists(path):
            with open(path) as f:
                return json.load(f)
        return {}
    os.makedirs(CACHE, exist_ok=True)
    with open(path, "w") as f:
        json.dump(out, f)
    return out


KITS = os.path.join(os.path.dirname(HERE), "tools", "kits.json")
_kits_lock = threading.Lock()


def read_kits():
    if not os.path.exists(KITS):
        return {}
    with open(KITS, encoding="utf-8") as f:
        return json.load(f)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=STATIC, **kw)

    def log_message(self, fmt, *args):  # journal discret : seulement les appels d'API
        if self.path.startswith(("/api/", "/local/")):
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if not n:
            return {}
        try:
            return json.loads(self.rfile.read(n))
        except ValueError:
            return {}

    def _guard(self):
        """Refuse les appels qui ne viennent pas de l'interface (anti-CSRF)."""
        if self.headers.get("X-LW-Client") != "1":
            self._json(403, {"error": "forbidden"})
            return False
        return True

    def _dispatch(self, method):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path.startswith("/api/"):
            if not self._guard():
                return
            params = dict(urllib.parse.parse_qsl(parsed.query)) if method == "GET" else self._body()
            # les valeurs non textuelles (listes, objets) partent en JSON, comme le client officiel
            params = {k: v if isinstance(v, str) else json.dumps(v) if isinstance(v, (list, dict)) else str(v)
                      for k, v in params.items()}
            code, body = lw_call(method, parsed.path[len("/api/"):], params)
            return self._json(code or 502, body if isinstance(body, (dict, list)) else {"raw": body})
        if parsed.path.startswith("/local/"):
            if not self._guard():
                return
            return self._local(method, parsed.path[len("/local/"):])
        if method != "GET":
            return self._json(405, {"error": "method"})
        return super().do_GET()

    def _local(self, method, route):
        if route == "status":
            return self._json(200, {"token": bool(state["token"]), "remembered": os.path.exists(TOKEN_FILE)})
        if route == "gamedata":
            try:
                return self._json(200, gamedata())
            except Exception as e:  # noqa: BLE001
                return self._json(502, {"error": "gamedata", "detail": str(e)})
        if route == "kits":
            if method == "POST":
                return self._save_kit(self._body())
            kits = read_kits()
            return self._json(200, {k: v for k, v in kits.items() if isinstance(v, dict)})
        if route == "errors":
            return self._json(200, error_messages())
        if route == "login" and method == "POST":
            b = self._body()
            code, r = lw_call("POST", "farmer/login-token",
                              {"login": b.get("login", ""), "password": b.get("password", "")}, token=False)
            if isinstance(r, dict) and r.get("token"):
                state["token"] = r["token"]
                if b.get("remember"):
                    os.makedirs(os.path.dirname(TOKEN_FILE), exist_ok=True)
                    fd = os.open(TOKEN_FILE, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
                    with os.fdopen(fd, "w") as f:
                        f.write(r["token"])
                return self._json(200, {"ok": True})
            return self._json(401, {"error": (r or {}).get("error", "login_failed") if isinstance(r, dict) else "login_failed"})
        if route == "logout" and method == "POST":
            state["token"] = None
            if os.path.exists(TOKEN_FILE):
                os.remove(TOKEN_FILE)
            return self._json(200, {"ok": True})
        return self._json(404, {"error": "not_found"})

    def _save_kit(self, b):
        """Ajoute ou remplace un kit dans tools/kits.json (même format que le fichier existant)."""
        name, kit = str(b.get("name", "")).strip(), b.get("kit") or {}
        if not name or name.startswith("_") or len(name) > 60 or not all(c.isalnum() or c in "_-" for c in name):
            return self._json(400, {"error": "nom invalide (lettres, chiffres, _ et -)"})
        clean = {}
        for k in ("weapons", "chips"):
            v = kit.get(k)
            if not isinstance(v, list) or not all(isinstance(x, str) and x for x in v):
                return self._json(400, {"error": f"liste {k} invalide"})
            clean[k] = v
        with _kits_lock:
            kits = read_kits()
            if name in kits and not b.get("overwrite"):
                return self._json(409, {"error": "exists"})
            kits[name] = clean
            tmp = KITS + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(kits, f, indent=1, ensure_ascii=False)
            os.replace(tmp, KITS)
        return self._json(200, {"ok": True})

    def do_GET(self):
        self._dispatch("GET")

    def do_POST(self):
        self._dispatch("POST")

    def do_PUT(self):
        self._dispatch("PUT")

    def do_DELETE(self):
        self._dispatch("DELETE")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--port", type=int, default=8765)
    args = p.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Client Leek Wars : http://127.0.0.1:{args.port}  (Ctrl+C pour arrêter)")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
