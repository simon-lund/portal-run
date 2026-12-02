# Portal Run

A small puzzle prototype: Rick has the portal gun, Morty pushes crates, and both have to
reach the exit. Worlds, NPCs and riddles come from the public
[Rick and Morty API](https://rickandmortyapi.com).

Unofficial, non-commercial fan project, not affiliated with Adult Swim. Characters belong to their owners.

**Play:** https://simon-lund.github.io/portal-run/

| Key | |
|---|---|
| ←↑↓→ / WASD | move |
| Shift + direction | aim |
| Tab | switch Rick / Morty |
| Q / E | green / blue portal (Rick) |
| U · R · H · M | undo · restart · controls · mute |

On touch devices, on-screen buttons appear instead.

## Run locally
```bash
python3 -m http.server 8000
```
Then open http://localhost:8000. There's no build step: it's Phaser 3.90 (vendored) and ES modules.

## How it's built
| Path | |
|---|---|
| `src/rules.js` | pure grid rules, shared by the game and the checks |
| `src/game.js` | Phaser scenes: title, card, play, end |
| `src/solver.js` · `tools/check_levels.mjs` | solver and level checks |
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
