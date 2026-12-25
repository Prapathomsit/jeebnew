#!/bin/zsh
# Mac: double-click to play with full link support (YouTube, TikTok, SoundCloud ...).
# The helper keeps running on its own, so this window can be closed. It stops 30 minutes after the last game tab closes.
cd "${0:A:h}"
up() { curl -s -m 2 http://127.0.0.1:5240/api/health | grep -q ok }
if ! up; then
  nohup python3 server.py </dev/null >"${TMPDIR:-/tmp}/jeebnew.log" 2>&1 &!
  for i in {1..40}; do up && break; sleep 0.25; done
fi
if up; then open "http://localhost:5240/"; echo "เปิดเกมแล้ว ปิดหน้าต่างนี้ได้เลย"
else echo "เปิดเกมไม่สำเร็จ:"; cat "${TMPDIR:-/tmp}/jeebnew.log"; fi
