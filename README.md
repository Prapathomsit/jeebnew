# จีบนิ้ว

Webcam rhythm game: touch each finger to your thumb in time with the falling notes.
Play: https://prapathomsit.github.io/jeebnew/

- Hand tracking: MediaPipe Hand Landmarker, running entirely in the browser.
- Built-in songs: four public-domain carols, synthesised in the browser.
- Your own songs: pick a file (notes are charted from the audio) or paste a YouTube link and tap the beat.
- On a computer, `python3 server.py` (needs `yt-dlp` and `ffmpeg`) also charts links from other sites.

`npm test` runs the unit tests. MediaPipe is Apache-2.0, Kanit is OFL.
