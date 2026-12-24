#!/bin/zsh
# Mac: double-click to play with full link support (YouTube, TikTok, SoundCloud ...)
cd "${0:A:h}"
(sleep 1; open "http://localhost:5240/") &
exec python3 server.py
