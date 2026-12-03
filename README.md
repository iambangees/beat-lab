# Beat Lab

A drum machine that lives in your browser. Every sound is synthesized live
with WebAudio — oscillators and filtered noise, no audio samples.

**Live:** https://iambangees.github.io/beat-lab/

## What it does

- **8 playable pads** — Kick, Snare, Clap, Hat, Open Hat, Tom, Rim, Crash —
  tap them, or use keys **A S D F G H J K**
- **16-step sequencer** — tap squares to program a loop; lookahead scheduler
  keeps timing tight; Space starts/stops
- **Tempo (60–180 BPM) and swing** controls
- **Preset patterns** — Afro bounce, House, Hip hop, Dancehall — plus Clear
- **Record & download** — captures the output to a `.webm` audio file
- Pattern, tempo and swing auto-save on the device (localStorage)
- Installable PWA; works offline after the first visit

## Tech

Fully client-side static site (`site/`), no build step, no server, no
accounts, nothing uploaded. Drum voices are classic synth recipes: pitch-swept
sine for the kick and tom, band-passed noise for snare/clap/rim, high-passed
noise for hats and crash.

## Run locally

```sh
cd site && python3 -m http.server 8000
# open http://localhost:8000
```
