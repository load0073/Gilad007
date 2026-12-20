#!/usr/bin/env python3
"""TubeLite - local ad-free video front-end. Runs on your own computer.

Search & playback go through yt-dlp; the browser streams video directly,
with no ads, no tracking and no account. Stdlib only besides yt-dlp.
"""
import json, os, re, socket, sys, threading, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

try:
    import yt_dlp
except ImportError:
    sys.exit("yt-dlp is missing. Run:  pip install -U \"yt-dlp[default]\"")

PORT = int(os.environ.get("PORT", "8787"))
HOST = os.environ.get("HOST", "0.0.0.0")
STATIC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
COOKIES = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cookies.txt")
VID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
CH_RE = re.compile(r"^UC[A-Za-z0-9_-]{22}$")

# ---------- small TTL cache ----------
_cache, _lock = {}, threading.Lock()
def cached(key, ttl, fn):
    now = time.time()
    with _lock:
        hit = _cache.get(key)
        if hit and hit[0] > now:
            return hit[1]
    val = fn()
    with _lock:
        _cache[key] = (now + ttl, val)
        if len(_cache) > 2000:
            for k in [k for k, v in _cache.items() if v[0] <= now]:
                _cache.pop(k, None)
    return val

def ydl(extra=None):
    opts = {"quiet": True, "no_warnings": True, "skip_download": True,
            "noplaylist": True, "socket_timeout": 15}
    if os.path.exists(COOKIES):
        opts["cookiefile"] = COOKIES
    if extra:
        opts.update(extra)
    return yt_dlp.YoutubeDL(opts)

def thumb(vid):
    return f"https://i.ytimg.com/vi/{vid}/mqdefault.jpg"

# ---------- search ----------
def search(q, n=24):
    def run():
        with ydl({"extract_flat": "in_playlist"}) as y:
            info = y.extract_info(f"ytsearch{n}:{q}", download=False)
        out = []
        for e in info.get("entries") or []:
            vid = e.get("id")
            if not vid or not VID_RE.match(vid):
                continue
            out.append({"id": vid, "title": e.get("title"), "channel": e.get("channel") or e.get("uploader"),
                        "channelId": e.get("channel_id"), "duration": e.get("duration"),
                        "views": e.get("view_count"), "thumb": thumb(vid)})
        return out
    return cached(("s", q, n), 1800, run)

# ---------- video streams ----------
def video(vid):
    def run():
        with ydl() as y:
            i = y.extract_info(f"https://www.youtube.com/watch?v={vid}", download=False)
        fmts = i.get("formats") or []
        def ok(f): return f.get("url") and f.get("protocol") in ("https", "http")
        prog = [f for f in fmts if ok(f) and f.get("vcodec") not in (None, "none")
                and f.get("acodec") not in (None, "none") and f.get("ext") == "mp4"]
        vids = [f for f in fmts if ok(f) and f.get("acodec") == "none" and f.get("ext") == "mp4"
                and (f.get("vcodec") or "").startswith("avc1") and (f.get("height") or 0) <= 1080]
        auds = [f for f in fmts if ok(f) and f.get("vcodec") == "none" and f.get("ext") == "m4a"]
        prog.sort(key=lambda f: f.get("height") or 0)
        vids.sort(key=lambda f: (f.get("height") or 0, f.get("tbr") or 0))
        auds.sort(key=lambda f: f.get("abr") or 0)
        hd = {}
        for f in vids:
            hd[f["height"]] = f["url"]          # keep best bitrate per height
        return {
            "id": vid, "title": i.get("title"), "channel": i.get("channel") or i.get("uploader"),
            "channelId": i.get("channel_id"), "description": i.get("description") or "",
            "views": i.get("view_count"), "likes": i.get("like_count"), "uploaded": i.get("upload_date"),
            "duration": i.get("duration"), "thumb": thumb(vid),
            "chapters": [{"t": c.get("start_time"), "title": c.get("title")} for c in (i.get("chapters") or [])],
            "progressive": prog[-1]["url"] if prog else None,
            "progressiveHeight": prog[-1].get("height") if prog else None,
            "hd": [{"height": h, "url": u} for h, u in sorted(hd.items(), reverse=True)],
            "audio": auds[-1]["url"] if auds else None,
            "isLive": bool(i.get("is_live")),
        }
    return cached(("v", vid), 3 * 3600, run)   # stream URLs expire after ~6h

# ---------- channels via public RSS (fast, no scraping) ----------
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015",
      "m": "http://search.yahoo.com/mrss/"}
def channel(cid):
    def run():
        url = f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        root = ET.fromstring(urllib.request.urlopen(req, timeout=10).read())
        name = root.findtext("a:title", default="", namespaces=NS)
        items = []
        for e in root.findall("a:entry", NS):
            vid = e.findtext("yt:videoId", namespaces=NS)
            stats = e.find("m:group/m:community/m:statistics", NS)
            items.append({"id": vid, "title": e.findtext("a:title", namespaces=NS), "channel": name,
                          "channelId": cid, "published": e.findtext("a:published", namespaces=NS),
                          "views": int(stats.get("views")) if stats is not None else None,
                          "thumb": thumb(vid)})
        return {"id": cid, "name": name, "videos": items}
    return cached(("c", cid), 900, run)

POOL = ThreadPoolExecutor(8)
def feed(ids):
    ids = [c for c in ids if CH_RE.match(c)][:60]
    res = list(POOL.map(lambda c: _safe(channel, c), ids))
    vids = [v for r in res if r for v in r["videos"]]
    vids.sort(key=lambda v: v.get("published") or "", reverse=True)
    return vids[:120]

def _safe(fn, *a):
    try: return fn(*a)
    except Exception: return None

# ---------- HTTP ----------
class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=STATIC, **kw)

    def log_message(self, *a):
        pass

    def send_json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        qs = urllib.parse.parse_qs(u.query)
        g = lambda k: (qs.get(k) or [""])[0].strip()
        try:
            if u.path == "/api/search":
                q = g("q")[:200]
                return self.send_json(search(q) if q else [])
            if u.path == "/api/video":
                vid = g("id")
                if not VID_RE.match(vid): return self.send_json({"error": "bad id"}, 400)
                return self.send_json(video(vid))
            if u.path == "/api/channel":
                cid = g("id")
                if not CH_RE.match(cid): return self.send_json({"error": "bad id"}, 400)
                return self.send_json(channel(cid))
            if u.path == "/api/feed":
                return self.send_json(feed(g("ids").split(",")))
            if u.path == "/api/prefetch":            # warm cache when user hovers a card
                vid = g("id")
                if VID_RE.match(vid): POOL.submit(_safe, video, vid)
                return self.send_json({"ok": True})
        except Exception as e:
            msg = str(e).replace("\n", " ")[:300]
            return self.send_json({"error": msg}, 502)
        if u.path.startswith("/watch") or u.path.startswith("/channel"):
            self.path = "/index.html"
        return super().do_GET()

def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]; s.close(); return ip
    except Exception:
        return "127.0.0.1"

if __name__ == "__main__":
    srv = None
    for port in range(PORT, PORT + 10):      # if the port is busy, try the next one
        try:
            srv = ThreadingHTTPServer((HOST, port), H); PORT = port; break
        except OSError:
            continue
    if not srv:
        sys.exit(f"Ports {PORT}-{PORT+9} are all busy. Close other copies of TubeLite and try again.")
    if os.environ.get("NO_BROWSER") != "1":    # open the browser only once the server is ready
        import webbrowser
        threading.Timer(0.8, lambda: webbrowser.open(f"http://localhost:{PORT}")).start()
    print(f"TubeLite is running:\n  on this computer: http://localhost:{PORT}\n"
          f"  on your phone (same Wi-Fi): http://{lan_ip()}:{PORT}\nPress Ctrl+C to stop.", flush=True)
    try: srv.serve_forever()
    except KeyboardInterrupt: pass
