# Portal Run

A small puzzle prototype: Rick has the portal gun, Morty pushes crates, and both have to
reach the exit. Worlds, NPCs and riddles come from the public
[Rick and Morty API](https://rickandmortyapi.com).

Unofficial, non-commercial fan project, not affiliated with Adult Swim. Characters belong to their owners.

**Play:** https://docs.simon-lund.com/portal-run/

| Key | |
|---|---|
| ←↑↓→ / WASD | move |
| Shift + direction | aim |
| Tab | switch Rick / Morty |
| Q / E | green / blue portal (Rick) |
| U · R · H · M | undo · restart · controls · mute |

On touch devices, basic on-screen buttons appear (not yet tested on a real phone).

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000. There's no build step: it's Phaser 3.90 (vendored) and ES modules.

## How it's built
| Path | |
|---|---|
| `src/rules.js` | pure grid rules, shared by the game and the checks |
| `src/game.js` | Phaser scenes: title, play, end |
| `src/solver.js` · `tools/check_levels.mjs` | solver and level checks |
| `tools/keytest.mjs` · `tools/record.sh` | real-keyboard test (CDP) and the demo recorder |
| `levels/levels.json` | ASCII maps, API ids, riddle kind, recorded solution |
| `data/` · `tools/crawl_api.py` | API snapshot (S01–S05; the API stops there) and the crawler |
| `assets/` | SVG art |
| `docs/` | concept, research, game-dev notes |
| `prototypes/godot-greybox/` | the first grey-box prototype, in Godot 4.7 |

## Checks
```bash
node tools/check_levels.mjs
```
For each level this checks that the recorded solution wins, and that the level can't be
solved without portals or without pushing (so both characters matter). Add `--optimal`
for the shortest solution, which takes a few minutes.

```bash
tools/record.sh out 120
```
This plays every level through `?autoplay=1` in Chrome on a virtual display and records an mp4.

## Level legend
`#` wall · `.` floor · `~` pit · `_` plate · `D` door · `?` riddle gate · `X` exit ·
`R` Rick · `M` Morty · `B` crate · `N` NPC

## Third party
[Phaser](https://phaser.io) 3.90 (MIT), vendored in `vendor/`. The
[Gloria Hallelujah](https://fonts.google.com/specimen/Gloria+Hallelujah) font (SIL OFL 1.1)
is in `assets/fonts/`. Episode, character and location data come from
[rickandmortyapi.com](https://rickandmortyapi.com). All sprite art is original fan art.
