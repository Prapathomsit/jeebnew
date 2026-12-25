#!/usr/bin/env python3
"""Local helper: serves the game and turns any link yt-dlp understands into an audio file.
The public site is just docs/ and does not need this."""
import json, os, re, shutil, subprocess, sys, tempfile, threading, time, uuid
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

PORT = int(os.environ.get("PORT", 5240))
ROOT = Path(__file__).parent / "docs"
TMP = Path(tempfile.mkdtemp(prefix="jeebnew-"))
JOBS: dict[str, dict] = {}
IDLE = int(os.environ.get("IDLE", 43200))  # stop after 12 h unused; browsers freeze background tabs, so a short limit cuts off open games
seen = time.time()
os.environ["PATH"] += ":/opt/homebrew/bin:/usr/local/bin"


def work(jid: str, url: str) -> None:
    job, out = JOBS[jid], TMP / jid
    out.mkdir()
    cmd = ["yt-dlp", "--ignore-config", "--no-playlist", "--newline", "--max-filesize", "200M", "--match-filter", "duration<=?900 & !is_live",
           "-f", "ba/b", "-x", "--audio-format", "m4a", "--print", "before_dl:TITLE %(title)s", "--no-simulate", "--progress",
           "-o", str(out / "song.%(ext)s"), "--", url]
    try:
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace")
        tail = ""
        for line in p.stdout:
            if line.startswith("TITLE "):
                job["title"] = line[6:].strip()
            elif m := re.search(r"([\d.]+)%", line):
                job["pct"] = int(float(m[1]))
            if "ERROR" in line:
                tail = line.strip()
        p.wait()
        f = out / "song.m4a"
        if f.exists():
            job.update(state="done", file=f)
        else:
            print(tail, file=sys.stderr)
            why = "เว็บนี้ล็อกเพลงไว้ (DRM) โหลดไม่ได้" if "DRM" in tail else "โหลดเพลงจาก link นี้ไม่ได้ เพลงต้องเปิดเป็นสาธารณะและยาวไม่เกิน 15 นาที"
            job.update(state="error", error=why)
    except FileNotFoundError:
        job.update(state="error", error="ยังไม่ได้ติดตั้ง yt-dlp ให้รัน: brew install yt-dlp ffmpeg")


class H(SimpleHTTPRequestHandler):
    def local(self) -> bool:
        ok = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in ok and (not origin or urlparse(origin).netloc in ok)

    def send(self, code: int, obj: dict) -> None:
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self) -> None:
        global seen
        seen = time.time()
        path = urlparse(self.path).path
        if not path.startswith("/api/"):
            return super().do_GET()
        if not self.local():
            return self.send(403, {"error": "forbidden"})
        if path == "/api/health":
            return self.send(200, {"ok": True})
        kind, _, jid = path[5:].partition("/")
        job = JOBS.get(jid)
        if not job:
            return self.send(404, {"error": "ไม่พบงานนี้"})
        if kind == "job":
            return self.send(200, {k: v for k, v in job.items() if k != "file"})
        if kind == "audio" and job["state"] == "done":
            data = job["file"].read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "audio/mp4")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            shutil.rmtree(job["file"].parent, ignore_errors=True)
            JOBS.pop(jid, None)
            return
        self.send(404, {"error": "ไม่พบไฟล์"})

    def do_POST(self) -> None:
        if not self.local() or self.path != "/api/fetch" or self.headers.get_content_type() != "application/json":
            return self.send(403, {"error": "forbidden"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            url = json.loads(self.rfile.read(min(n, 8192)))["url"]
            u = urlparse(url)
            if u.scheme in ("http", "https"):
                assert u.hostname
            else:  # a typed song name
                assert url.strip()
                url = "ytsearch1:" + url.strip()[:200]
        except Exception:
            return self.send(400, {"error": "link นี้ไม่ถูกต้อง"})
        jid = uuid.uuid4().hex
        JOBS[jid] = {"state": "work", "pct": 0, "title": "เพลงจาก link"}
        threading.Thread(target=work, args=(jid, url), daemon=True).start()
        self.send(200, {"id": jid})

    def log_message(self, *a) -> None: ...


if __name__ == "__main__":
    H.extensions_map |= {".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json"}
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), partial(H, directory=str(ROOT)))
    def watch() -> None:
        while time.time() - seen < IDLE:
            time.sleep(min(20, IDLE))
        srv.shutdown()

    threading.Thread(target=watch, daemon=True).start()
    print(f"จีบนิ้ว: http://localhost:{PORT}")
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        shutil.rmtree(TMP, ignore_errors=True)
