# จีบนิ้ว

Webcam rhythm game: touch each finger to your thumb in time with the falling notes.
Play: https://prapathomsit.github.io/jeebnew/

- Hand tracking: MediaPipe Hand Landmarker, running entirely in the browser.
- Built-in songs: four public-domain carols, synthesised in the browser.
- Your own songs: paste a link, type a song name, or pick a file. Notes are always charted from the audio itself.
- On the web, a link gives the track's official 30-second preview (Apple's search API), because a page cannot read YouTube audio. A file gives the whole song.
- On a computer, `python3 server.py` (needs `yt-dlp` and `ffmpeg`) charts whole songs from links.

`npm test` runs the unit tests. MediaPipe is Apache-2.0, Kanit is OFL.
