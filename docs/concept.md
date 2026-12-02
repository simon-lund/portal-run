# Portal Run — concept & prototype plan

Working title. A personal, non-commercial fan prototype: top-down grid puzzles with two
playable characters and one portal gun. Worlds, NPCs and riddles come from the public
Rick and Morty API (`data/*.json`, crawled by `tools/crawl_api.py`).

## Pillars
1. **Two heads, one puzzle.** Every level needs *both* characters' abilities. Switch at will.
2. **One mechanic, explored many ways.** The portal pair is the only "verb" that bends space.
3. **The show is the content, the API is the source.** Level worlds, NPC names, species and
   riddle answers are read from API data by id at runtime, never hard-coded strings.

## Core loop
Enter world (episode card) → read the room → talk to the NPC (riddle opens gates) →
combine Rick's portals and Morty's pushing → both stand on the exit pad → next episode.
Undo and restart are always available, so there is no unrecoverable state.

## Verbs (MECE: who can do what)
| Verb | Rick | Morty |
|---|---|---|
| Walk (4-dir grid) | yes | yes |
| Push one crate | **no** ("I don't do manual labor, Morty") | **yes** |
| Fire portal (Q = green, E = blue) along facing direction | **yes** | no |
| Talk to NPC (bump into it) | yes | yes |
| Use portals (step in → come out of the other) | yes | yes (crates too) |

## Rules (frozen for the prototype, implemented in `src/rules.js`)
Tiles: `#` wall, `.` floor, `~` pit, `_` pressure plate, `D` door, `?` riddle gate, `X` exit pad.
Entities: `R` Rick, `M` Morty, `B` crate, `N` NPC (one per level, blocks a cell).
- **Moving** into a wall, pit, closed door, closed gate, NPC or the other character is blocked
  (the mover still turns to face that way: that's how Rick aims). Bumping the NPC = talk.
- **Pushing**: Morty moving into a crate pushes it one cell if that cell is floor-like and empty.
  A crate pushed into a pit fills it (both vanish → floor). Rick can't push.
- **Doors** are open while *every* plate is held (by a character or crate), or while something
  stands in the doorway.
- **Riddle gates** open permanently once the NPC's riddle is answered correctly.
- **Portal shot**: a ray from Rick in his facing direction flies over floor, plates, pits, exits,
  open doors/gates and portals; it stops at walls, closed doors/gates, crates, NPC and characters.
  The portal lands on the last non-pit cell the ray crossed before stopping. If there is none,
  the shot fizzles. A new portal of a colour replaces the old one; it can't land on the other portal.
- **Teleport**: anything that *enters* a portal cell (walk or push) while both portals exist
  pops out on the other portal, if that cell is empty; otherwise it just stands on the portal.
- **Win**: Rick and Morty both stand on exit pads.

## Levels: teach → test → twist, plus a bonus (one episode each)
1. **Pilot (S01E01)**: teaches the portal across a pit, plus the riddle gate. Morty pushes one crate.
2. **Anatomy Park (S01E03, microverse)**: tests sending a crate through a portal onto a plate across a pit.
3. **Close Rick-counters (S01E10, Citadel of Ricks)**: twist. A plate must be held while the other
   character crosses, then portals bring the holder over.
4. **Ricksy Business (S01E11), bonus:** combines both ideas. Two plates; one is held by a crate sent through a portal, the other by Morty.

Every level is proved solvable by a BFS solver that uses the same rules code (`tools/check_levels.mjs`).
It is also proved **unsolvable without portals** and **unsolvable without pushing**, so neither
character is cosmetic.

## Riddles from data
The NPC asks one multiple-choice question generated from its API record: species, origin,
first episode, or number of episodes. Distractors are drawn from other records with a
seeded RNG. A wrong answer gets a quip and you try again; a right one opens `?` gates.

## Game states (MECE)
Title → (Playing, opening with an episode banner ⇄ Riddle → Level complete)×N → End → Title.
In Playing: Undo (U/Backspace), Restart (R), and Esc to return to the title.

## Explicitly cut from the prototype
Licensed art and audio (sprites are original SVG fan art; sound is synthesized), save games beyond best scores, more than
4 levels, enemies or timing, portal momentum/flinging, menus beyond title.

## Prototype → next steps (if the loop is fun)
Portal momentum (flinging), Meeseeks helper (a third temporary character with one task),
episode-specific mechanics (Citadel: swap with an alternate Morty), real art pass, sound.
