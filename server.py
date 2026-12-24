"""ObsidianFeed local HTTP API and SQLite event store. Run with Python 3.10+."""
import argparse
import json
import secrets
import sqlite3
import threading
import webbrowser
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from engine import POSTS, ROOT, TOPICS, WEIGHTS, recommend


def init(path):
    Path(path).parent.mkdir(exist_ok=True, parents=True)
    with closing(sqlite3.connect(path)) as con:
        con.executescript("""
            CREATE TABLE IF NOT EXISTS feedback(
                seq INTEGER PRIMARY KEY, post TEXT NOT NULL, kind TEXT NOT NULL,
                UNIQUE(post,kind));
            CREATE TABLE IF NOT EXISTS follows(creator TEXT PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS prefs(id INTEGER PRIMARY KEY, boosts TEXT,
                discovery INTEGER, seed INTEGER);
            INSERT OR IGNORE INTO prefs VALUES(1,'[]',35,0);
        """)


def change(con, data):
    if not isinstance(data, dict):
        raise ValueError("Expected a JSON object")
    kind = data.get("action")
    if kind == "reset":
        con.execute("DELETE FROM feedback")
        con.execute("DELETE FROM follows")
        con.execute("UPDATE prefs SET boosts='[]', discovery=35, seed=0")
    elif kind == "shuffle":
        con.execute("UPDATE prefs SET seed=?", (secrets.randbits(32),))
    elif kind == "tune":
        boosts, level = data.get("boosts"), data.get("discovery")
        if (not isinstance(boosts, list) or not all(t in TOPICS for t in boosts)
                or type(level) is not int or not 0 <= level <= 100):
            raise ValueError("Invalid preferences")
        con.execute("UPDATE prefs SET boosts=?, discovery=?", (json.dumps(sorted(set(boosts))), level))
    else:
        key, enabled = data.get("id"), data.get("enabled")
        if (not isinstance(key, str) or key not in POSTS or type(enabled) is not bool
                or not isinstance(kind, str) or kind not in {*WEIGHTS, "follow"}):
            raise ValueError("Invalid action or post")
        if kind == "follow":
            con.execute("INSERT OR IGNORE INTO follows VALUES(?)" if enabled else
                        "DELETE FROM follows WHERE creator=?", (POSTS[key]["creator"],))
        else:
            if enabled and kind in ("skip", "hide"):
                con.execute("DELETE FROM feedback WHERE post=? AND kind='view'", (key,))
            if enabled and kind in ("like", "save"):
                con.execute("DELETE FROM feedback WHERE post=? AND kind='skip'", (key,))
            con.execute("INSERT OR IGNORE INTO feedback(post,kind) VALUES(?,?)" if enabled else
                        "DELETE FROM feedback WHERE post=? AND kind=?", (key, kind))


def feed(path, data=None):
    with closing(sqlite3.connect(path, timeout=10)) as con, con:
        con.execute("BEGIN IMMEDIATE" if data is not None else "BEGIN")
        if data is not None:
            change(con, data)
        boosts, discovery, seed = con.execute("SELECT boosts,discovery,seed FROM prefs").fetchone()
        state = dict(boosts=json.loads(boosts), discovery=discovery, seed=seed,
                     following=[row[0] for row in con.execute("SELECT creator FROM follows")],
                     actions=con.execute("SELECT post,kind FROM feedback ORDER BY seq DESC").fetchall())
    return recommend(state)


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, data, mime="application/json", cache=False):
        body = data if isinstance(data, bytes) else json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "public, max-age=86400" if cache else "no-store")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        host = self.headers.get("Host")
        port = self.server.server_port
        if host not in (f"localhost:{port}", f"127.0.0.1:{port}") or self.headers.get("Origin", "http://"+host) != "http://"+host:
            self.reply(403, {"error": "Local requests only"})
            return False
        return True

    def do_GET(self):
        if not self.local():
            return
        route = urlsplit(self.path).path
        if route == "/api/feed":
            return self.reply(200, feed(self.server.db))
        root = ROOT / "static"
        target = (root / ("index.html" if route == "/" else route.lstrip("/"))).resolve()
        if not target.is_relative_to(root) or not target.is_file():
            return self.reply(404, {"error": "Not found"})
        mime = {".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml",
                ".html": "text/html; charset=utf-8", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png"}.get(target.suffix)
        self.reply(200, target.read_bytes(), mime or "application/octet-stream", target.suffix in (".jpg", ".png", ".woff2", ".svg"))

    def do_POST(self):
        if not self.local():
            return
        if self.path != "/api/action":
            return self.reply(404, {"error": "Not found"})
        try:
            n = int(self.headers.get("Content-Length", "0"))
            if not 1 <= n <= 4096 or self.headers.get_content_type() != "application/json":
                raise ValueError("Expected a small JSON request")
            data = json.loads(self.rfile.read(n))
            if data is None:
                raise ValueError("Expected an action")
            result = feed(self.server.db, data)
        except (ValueError, RecursionError):
            return self.reply(400, {"error": "Invalid request"})
        self.reply(200, result)


def serve(port=8765, db=None):
    db = db or ROOT / "data" / "feed.sqlite3"
    init(db)
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.db = db
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--open", action="store_true", help="open the feed in your browser")
    args = parser.parse_args()
    with serve(args.port) as server:
        url = f"http://127.0.0.1:{server.server_port}"
        print(f"ObsidianFeed is running at {url}  (Ctrl+C to stop)", flush=True)
        if args.open:
            threading.Timer(.3, webbrowser.open, [url]).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
