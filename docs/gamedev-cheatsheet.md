# Godot 4.7 (GDScript) 2D top-down puzzle prototype cheat sheet

Distilled from community agent skills, read as data only (nothing installed). Local engine: 4.7.2.stable.
Sources: [W] wshobson/agents godot-gdscript-patterns; [G] gamedev-skills/awesome-gamedev-agent-skills
(godot-gdscript, nodes-scenes, signals-groups, 2d-movement, physics, tilemap, animation, gdscript-headless-testing,
game-feel, puzzle, level-design); [D] pluginagentmarketplace game-design-theory (core-loop only).
Hand-checked items are marked (verify) where I extrapolated beyond the sources.

## 1. Project and scene structure  (src: [W], [G] nodes-scenes, signals-groups, gdscript)
- Small single-purpose scenes (Player, Box, Door, Level) = prefabs. Script on the root, `@export` for config,
  compose into bigger scenes. Prefer child nodes over deep inheritance.
- Spawn: `var n := PACKED.instantiate()` (PACKED = `preload("res://x.tscn")`), set state, then `add_child(n)`.
- **Signals up, calls down.** A child emits; the parent connects. Calling a child you own is a plain method call.
  Never `get_parent().foo()` from a reusable child.
- Cross-scene events: signals on an autoload (event bus). Autoloads go under `[autoload]` in project.godot, with
  `*` prefix = scene-less singleton: `GameState="*res://autoload/game_state.gd"`. Load order = list order.
- Groups = broadcast / tagging: `add_to_group("boxes")`, `get_tree().call_group("boxes", "reset")`,
  `get_tree().get_nodes_in_group("goals")`. Groups can be set in the .tscn (`groups=["enemies"]`).
- Reach nodes: `@onready var x: Label = $Path`; `%UniqueName` for deep nodes; `get_node_or_null()` for optional.
- Typed everything: `var speed: float = 200.0`, `func f(a: int) -> void`. `:=` only when the RHS has a static type.
- `class_name Player` + `extends CharacterBody2D`; `signal health_changed(new: int)` with `.emit(v)`.
- `@export_range(0, 1)`, `@export_group("Combat")`, `@export var scene: PackedScene`.
- Callbacks: `_init` no tree; `_ready` children exist; `_physics_process` movement; `_process` visuals/UI.
- Typed collections: `Array[Vector2i]`, `Dictionary[String, int]` (4.4+).
- Suggested layout: `autoload/`, `scenes/`, `scripts/` (or colocated .gd), `levels/`, `tests/`, `tools/`.
- State machine [W]: `StateMachine` node whose `State` children implement `enter/exit/update/physics_update`;
  switch with `transition_to(&"Name")`. Overkill for a grid puzzler; a `enum` + `match` is enough.
- Pause/UI: `process_mode = Node.PROCESS_MODE_ALWAYS` on menus; `get_tree().paused = true`.

## 2. 2D top-down specifics  (src: [G] 2d-movement, physics, tilemap, animation)
**Free movement (CharacterBody2D)**
```gdscript
extends CharacterBody2D
@export var speed := 220.0
func _ready() -> void:
    motion_mode = CharacterBody2D.MOTION_MODE_FLOATING   # top-down: no floor/ceiling, all hits are "wall"
func _physics_process(_dt: float) -> void:
    velocity = Input.get_vector("move_left","move_right","move_up","move_down") * speed  # normalised, deadzoned
    move_and_slide()                       # no args; never multiply velocity by delta
```
Never move with `position +=` (skips collision). Read collisions *after* `move_and_slide()` via
`get_slide_collision_count()` / `get_slide_collision(i).get_collider()`.

**Grid movement via tween (the usual puzzle choice; model in data, view tweens)**
```gdscript
const TILE := 16
var cell := Vector2i.ZERO
var moving := false
func try_move(dir: Vector2i) -> void:
    if moving or not _can_enter(cell + dir): return
    moving = true
    cell += dir
    var tw := create_tween()
    tw.tween_property(self, "position", Vector2(cell * TILE) + Vector2(TILE, TILE) / 2.0, 0.12)
    tw.finished.connect(func() -> void: moving = false)   # or: await tw.finished
```
Keep the board as plain data (`Dictionary[Vector2i, ...]` or grid arrays) with a pure
`apply(state, move) -> events`; the view animates the events; lock/queue input while animating [G puzzle].
Undo from day one (snapshot state before each move) plus restart.

**TileMapLayer (replaces TileMap, deprecated since 4.3)**
- One `TileMapLayer` node per layer (floor, walls, objects) under a Node2D; all share one external TileSet `.tres`.
- API has no `layer` argument: `set_cell(coords, source_id, atlas_coords, alt=0)`, `erase_cell(coords)`,
  `get_cell_source_id(coords)` (-1 = empty), `get_cell_atlas_coords(coords)`, `get_cell_tile_data(coords)`,
  `get_used_cells()`, `set_cells_terrain_connect(cells, terrain_set, terrain, ignore_empty)`.
- Coordinates: `local_to_map(local_pos) -> Vector2i`, `map_to_local(cell) -> Vector2` (cell CENTRE). Convert
  global -> local with `to_local()` first. Mouse: `make_input_local(event)` (viewport pixels ignore camera).
- TileSet custom data layers (typed: `is_goal: bool`) read with `tile_data.get_custom_data("is_goal")` - good for
  per-tile rules without Area2Ds. Physics layers on the TileSet give walls collision; set
  `collision_enabled = false` on decorative layers.
- `.tscn` cell data is a `tile_map_data` byte array: never hand-edit; paint in the editor or generate by script
  (tool script that builds the TileSet and saves with `ResourceSaver.save`). Needs a real texture atlas; for pure
  grey-box prefer drawing cells yourself (section 4).

**Area2D triggers**
- Signals `body_entered(body)`, `area_entered(area)`; connect in code: `body_entered.connect(_on_body_entered)`.
- Needs `monitoring` on the detector, `monitorable` on the other Area, and layer/mask overlap. Changing
  `monitoring`/shapes inside a physics callback: use `set_deferred("monitoring", false)`.
- On a grid, a plain dictionary lookup of "what is on cell X" is often simpler and deterministic vs physics overlaps.

**Collision layers/masks** - layer = what I *am*, mask = what I *scan*. A detects B iff B's layer bit is in A's mask
(layer vs mask mix-up is the most common bug). Name bits in Project Settings (`[layer_names] 2d_physics/layer_1="player"`).
Code uses 1-based `set_collision_mask_value(3, true)`; raw ints use `1 << (n-1)`. Debug: `Debug > Visible Collision Shapes`
or `godot --path . --debug-collisions`.

**Input**: define actions in project.godot `[input]` (`move_left`, ...); `Input.is_action_just_pressed("x")`
or `_unhandled_input(event)` + `event.is_action_pressed("x")`. A missing action only logs an error - the game just ignores input.
Use `event.is_action_pressed("move_left", true)` (allow echo) for key-repeat stepping.

## 3. Godot 3 -> 4 API gotchas LLMs get wrong  (src: [G] gdscript, 2d-movement, tilemap, animation, nodes-scenes, signals-groups)
| Godot 3 (wrong) | Godot 4 |
|---|---|
| `yield(obj, "sig")` / `yield(get_tree().create_timer(1), "timeout")` | `await obj.sig` / `await get_tree().create_timer(1.0).timeout` |
| `export var x`, `onready var`, `tool` | `@export var x`, `@onready var`, `@tool` |
| `obj.connect("sig", self, "_method")` | `obj.sig.connect(_method)`; `.connect(f.bind(arg))`; flags `CONNECT_ONE_SHOT` |
| `emit_signal("sig", a)` | `sig.emit(a)` |
| `Tween` node, `tween.interpolate_property(...)`, `tween.start()` | `var tw := create_tween()`; `tw.tween_property(node, "position", target, 0.2)`; `.set_trans()/.set_ease()`; `.set_parallel(true)`; auto-starts, one-shot (make a new one each time) |
| `PackedScene.instance()` | `.instantiate()` |
| `KinematicBody2D`, `move_and_slide(vel, Vector2.UP)` | `CharacterBody2D`; set `velocity`, `up_direction`, call `move_and_slide()` with no args |
| `TileMap.set_cell(x, y, id)` / `set_cell(layer, ...)` | `TileMapLayer.set_cell(Vector2i, source, atlas)`; `world_to_map` -> `local_to_map`, `map_to_world` -> `map_to_local` |
| `setget` | `var x: int: set(v): ... get: ...` |
| `Vector2` for cells | `Vector2i` (ints) for grid coords; mixing `Vector2` and `Vector2i` needs explicit conversion |
| `randi() % n`, `rand_range` | `randi() % n` ok, `randf_range(a,b)`, `randi_range(a,b)`, `RandomNumberGenerator` |
| `get_tree().change_scene("res://x.tscn")` | `change_scene_to_file("res://x.tscn")` / `change_scene_to_packed(p)` |
| `OS.get_ticks_msec()`, `rect_position`, `Control.rect_*` | `Time.get_ticks_msec()`, `position`, `size` |
| `Position2D` | `Marker2D` |
| `update()` | `queue_redraw()` |
| `instance().connect` ordering | add children *after* setting state; instantiate does not call `_ready` until `add_child` |
| `Sprite` | `Sprite2D`; `AnimatedSprite` -> `AnimatedSprite2D`; `Area2D.get_overlapping_bodies()` unchanged |
| `func _unhandled_key_input` | still exists; also `_input`, `_unhandled_input` |
Additional traps:
- `max/min/clamp/abs` return Variant -> `:=` warning-as-error. Use `maxi/maxf/clampi/clampf/absf/absi`.
- `get_node("X").prop` is `Node`-typed: `var p: Vector2 = ...` or cast `as`. `:=` on a Variant fails to parse.
- `5 / 2 == 2` (int division). Use `5 / 2.0`.
- `await` after a freed node = coroutine silently dropped. Re-check `is_inside_tree()` / `is_instance_valid()` after waking.
- `Tween` bound to a node dies with it; `node.create_tween()` pauses when the node leaves the tree. Tweening `modulate` overwrites
  all channels; use `"modulate:a"` for alpha. Scale/rotate tweens on Container children snap back.
- `.tscn` and `.tres` are text but UIDs: moving files by shell breaks `uid://` refs; run `--import` / re-save, move via editor.
- `--check-only` parses one file with no autoloads, so scripts naming an autoload false-fail (see section 7).
- 4.7 notes [G]: an override now inherits the parent's return type ("Not all code paths return a value" - return on every path);
  `points[0] = v` on a packed-array property no longer calls the setter - reassign the whole array.
- `Engine.time_scale` affects timers/tweens; `create_timer(t, true, false, true)` ignores it (4th arg).

## 4. Grey-box art in code  (src: [G] godot-ui-control / tilemap idioms; (verify) for exact snippets)
- Fastest: `ColorRect` (size + color) as sprite; `Label` for glyphs ("@", "#", "B"). Zero imports, instant iteration.
- Own cell rendering with `_draw()` (override on any `Node2D`/`Control`; call `queue_redraw()` when state changes):
```gdscript
extends Node2D
const TILE := 16
var grid: Dictionary[Vector2i, StringName] = {}
func _draw() -> void:
    for c: Vector2i in grid:
        var col := {&"wall": Color.DIM_GRAY, &"goal": Color.GOLD, &"box": Color.SADDLE_BROWN}.get(grid[c], Color.BLACK) as Color
        draw_rect(Rect2(Vector2(c * TILE), Vector2(TILE, TILE)), col)
        draw_rect(Rect2(Vector2(c * TILE), Vector2(TILE, TILE)), Color(0, 0, 0, .4), false, 1.0)  # outline
```
- Also: `draw_circle(pos, r, col)`, `draw_line(a, b, col, width)`, `draw_string(font, pos, text)` (font from
  `ThemeDB.fallback_font`), `draw_polygon`.
- Placeholder collision: `CollisionShape2D` with `RectangleShape2D.new()` assigned in code (`shape.size = Vector2(16,16)`).
- Consistent palette (5-6 named `Color` consts), one tile size, `Camera2D` with `zoom = Vector2(3,3)` or
  stretch mode `canvas_items` + base viewport (e.g. 320x180) and `texture_filter = nearest` for crisp pixels.
- Placeholder `PlaceholderTexture2D` / `GradientTexture2D` give a sized texture without a file.

## 5. Game feel / juice  (src: [G] game-feel, animation; [D] none)
Fire a small bundle from one `feedback(tier, pos)` call so everything stays proportional:
| Tier | Trauma | Hit-stop | Particles | Examples |
|---|---|---|---|---|
| small | 0.10-0.20 | none | 0-4 | step, pickup, UI hover |
| medium | 0.30-0.50 | 0.04-0.06 s | 6-12 | box lands on goal, door opens |
| large | 0.70-1.00 | 0.10-0.15 s | 20-40 | level complete, death |
- Start with 2-3 channels per event (sound, particles, shake), add until it reads. Shake + hit-stop are strongest; keep for impacts.
- **Shake** = decaying trauma, shake = trauma^2, write `Camera2D.offset` (not position), use summed sines not per-frame random,
  decay in real time. `add_trauma(x)` adds, never resets. Provide a strength setting (0 = off).
- **Hit-stop**: `Engine.time_scale = 0.05`, restore after `create_timer(d, true, false, true)`; only the newest call restores.
- **Tween pop / squash-stretch**:
```gdscript
var tw := create_tween().set_parallel(true)
tw.tween_property(node, "scale", Vector2.ONE, 0.2).from(Vector2(1.3, 0.7)).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
tw.tween_property(node, "modulate:a", 1.0, 0.2)
```
  Easing: overshoot (`TRANS_BACK`) for pops, ease-out for settling, ease-in only for anticipation. Squash on land, stretch on move.
- **Flash**: `modulate = Color(2,2,2)` then tween to `Color.WHITE` (values > 1 overbright in the default renderer).
- **Particles**: `CPUParticles2D` (`one_shot = true`, `emitting = true`, `amount`, `lifetime`, `explosiveness = 1`) - simple, works headless;
  free after `finished`.
- **Sound**: `AudioStreamPlayer` (non-positional); pitch-randomise `pitch_scale = randf_range(0.95, 1.05)`; tiny SFX per
  step/push/goal/undo; generate bleeps with sfxr-style tools or `AudioStreamGenerator`.
- Add accessibility toggles (shake %, reduce flashing) and verify: tweens end exactly at rest value, time_scale returns to 1.
- Anticipate, act, react: input -> immediate visible response (<100 ms) beats polish.

## 6. Puzzle design and prototyping principles  (src: [G] puzzle, level-design; [D] core-loop)
- **Core loop first**: Action -> feedback -> outcome -> next decision. If the 10-second loop isn't fun grey-boxed, juice won't fix it.
  Documented loop + feedback fast enough ([D]).
- **One mechanic, explored many ways.** Pick one verb (push, swap, rotate, teleport...) and exhaust it; add a second only after the
  first is mined out. Then combine.
- **Teach - test - twist** [G puzzle/level-design]: level 1 teaches the mechanic alone where failure is cheap; level 2 tests it;
  level 3 twists/combines with a known mechanic. Introduce one new idea per level. Sawtooth difficulty with a rest before each spike.
- **Model the board as plain data**; pure `apply(state, move)`; view replays events. Undo (snapshot incl. counters + RNG state) and restart
  from day one; input locked or queued during animation.
- **Write a solver early** (BFS/A* over states). It validates every level is solvable, prints min moves/states per level, orders
  difficulty by measured effort not designer guess, and can drive hints. Generate levels backwards from the solved state if procedural.
- **Soft-lock detection**: dead squares / no-move states -> offer restart or flag it.
- Difficulty from depth of reasoning, not board size. Unique-solution or no-guess where it is a logic puzzle.
- Playtest questions (ask, don't explain): What did you think the goal was? What did you try first? Where did you get stuck/bored?
  Was there a moment you felt clever? Was any failure unclear (did you know why)? Would you play another? Watch silently; note
  hesitations and undo/restart hotspots (log them).
- Blockout first (grey boxes at true scale), dress last; re-run solver checks after any geometry change.

## 7. Headless testing / CLI  (src: [G] gdscript-headless-testing, gdscript; flag details marked (verify) from Godot docs knowledge)
Binary: `godot` (4.7.2 here). `--headless` is in every 4.x editor binary.
- `godot --headless --path <proj> --import` : import assets, build `.godot/` cache and `class_name` registry. Run on fresh
  checkout and after adding files/classes, else `Identifier "X" not declared`.
- `godot --headless --path <proj> --check-only --script res://x.gd` : parse-check one script (`--check-only` needs `--script`);
  false failures on scripts naming autoloads/class_names not registered. Better: loop-load every `.gd` in a SceneTree script and report.
- `godot --headless --path <proj> --script res://tests/test_runner.gd` : run a `SceneTree` script. **Exit code is only what you
  pass to `quit()`**: SCRIPT ERROR, `push_error`, failed `assert` do not change it. Count failures yourself, `quit(1 if failed > 0 else 0)`.
  Avoid bare `assert()` in runners (debug builds stop `_initialize` before `quit`). Break one assertion on purpose to prove the runner fails.
```gdscript
extends SceneTree
var failed := 0
func _initialize() -> void:
    var level: Node = load("res://levels/level_01.tscn").instantiate()
    root.add_child(level)
    await process_frame              # `root` joins the tree on the first frame
    _eq(level.has_method("apply"), true, "level api")
    quit(1 if failed > 0 else 0)
func _eq(a, b, label: String) -> void:
    if a != b:
        failed += 1
        push_error("FAIL %s: expected %s got %s" % [label, b, a])
```
- Smoke-run a scene: `godot --headless --path <proj> --quit-after 300 res://main.tscn > run.log 2>&1; grep -nE "SCRIPT ERROR|^ERROR:" run.log`
  (exit code stays 0 after runtime errors, so grep the log). Add `--fixed-fps 60` for determinism.
- `--quit-after N` quits after N frames (works with or without headless).
- **Movie Maker mode** (needs a real renderer; NOT `--headless`, use xvfb/virtual display if no GPU session):
  `godot --path <proj> --write-movie out/frame.png --fixed-fps 30 --quit-after 120 res://main.tscn`
  writes numbered PNG frames (`frame00000000.png`...), runs at deterministic fixed fps; `.avi` extension writes an AVI instead.
  Feed scripted inputs (e.g. an autoload that injects `Input.parse_input_event`) to capture a playthrough, then view frames to verify visuals.
  (verify: flag names `--write-movie`, `--fixed-fps` confirmed in Godot 4 docs; output naming may vary.)
- Useful extras: `--path`, `--scene`/positional scene, `--debug-collisions`, `--debug-navigation`, `--resolution WxH`, `--verbose`,
  `--disable-render-loop`, `--` then user args read with `OS.get_cmdline_user_args()`.
- Test targets worth automating for a puzzler: every level solvable by the solver; undo(random move) == original state (hash) x1000;
  input during animation ignored; win condition fires once.
- CI: import step -> test runner with step timeout, capture stdout+stderr to files; verify runner itself first.
