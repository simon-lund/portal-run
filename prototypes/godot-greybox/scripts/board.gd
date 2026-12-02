class_name Board
extends Node2D
## Draws a Rules state as grey-box art (everything drawn in code, no image assets) and
## animates the transitions: sliding moves, portal pops, shot beams, screen shake.
## Logic never lives here; Main feeds it states and events.

const PALETTES := {
	"garage": {"floor": Color("2b2f2a"), "floor2": Color("30352f"), "wall": Color("4a4f45"), "wall_top": Color("62685b"), "pit": Color("07090c"), "accent": Color("97ce4c")},
	"anatomy": {"floor": Color("4a2430"), "floor2": Color("552a37"), "wall": Color("8c3b4f"), "wall_top": Color("b4566c"), "pit": Color("1a050b"), "accent": Color("ff9eb5")},
	"citadel": {"floor": Color("24303d"), "floor2": Color("2a3846"), "wall": Color("4c5f73"), "wall_top": Color("6d8499"), "pit": Color("05080d"), "accent": Color("7fd3ff")},
}
const PORTAL_COLORS := [Color("6cff3c"), Color("3cb7ff")]
const RICK_HAIR := Color("a9d8f2")
const MORTY_HAIR := Color("7a4a1e")
const MORTY_SHIRT := Color("f5d630")

var rules: Rules
var state: Dictionary
var tile := 48.0
var palette: Dictionary = PALETTES.garage
var active := "rick"
var npc_name := ""
var npc_color := Color.WHITE

var _vis := {}          # "rick"/"morty" -> Vector2 pixel centre being drawn
var _crate_vis := {}    # Vector2i logical cell -> Vector2 drawn centre
var _effects: Array = []  # {kind, pos, color, t, life, ...}
var _beam: Array = []     # [from: Vector2, to: Vector2, color, t]
var _shake := 0.0
var _time := 0.0
var _origin := Vector2.ZERO


func setup(p_rules: Rules, p_state: Dictionary, p_tile: float, p_palette: String, p_origin: Vector2) -> void:
	rules = p_rules
	tile = p_tile
	palette = PALETTES.get(p_palette, PALETTES.garage)
	_origin = p_origin
	position = p_origin
	_effects.clear()
	_beam.clear()
	set_state(p_state, [], true)


## Takes the new state. `snap` skips the slide (restart, undo, level load).
func set_state(s: Dictionary, events: Array, snap := false) -> void:
	var old := state
	state = s
	for who in ["rick", "morty"]:
		var target := cell_center(s[who])
		if snap or not _vis.has(who) or "teleport" in events and old.get(who) != null and _moved_by_teleport(old, s, who):
			_vis[who] = target
	_sync_crates(old, s, events, snap)
	if not snap and old.get("portals") != null and old.portals != s.portals:
		for i in 2:
			if old.portals[i] != s.portals[i] and s.portals[i] != Rules.NONE:
				_ring(cell_center(s.portals[i]), PORTAL_COLORS[i], 0.45)
	if "teleport" in events or "crate_teleport" in events:
		for p: Vector2i in s.portals:
			if p != Rules.NONE:
				_ring(cell_center(p), Color.WHITE, 0.35)
	if "fill" in events:
		for c: Vector2i in s.filled:
			if not (old.get("filled", []) as Array).has(c):
				_ring(cell_center(c), Color("c48a4a"), 0.4)
	if "blocked" in events or "cant_push" in events:
		_shake = maxf(_shake, 4.0)


func beam(path: Array, which: int, ok: bool) -> void:
	var from := cell_center(state.rick)
	var to: Vector2 = from + Vector2(state.rf) * tile * 0.6
	if not path.is_empty():
		to = cell_center(path[path.size() - 1])
	_beam = [from, to, PORTAL_COLORS[which] if ok else Color(1, 1, 1, 0.5), 0.0]
	if not ok:
		_shake = maxf(_shake, 3.0)


func celebrate() -> void:
	for who in ["rick", "morty"]:
		for i in 3:
			_effects.append({"kind": "ring", "pos": cell_center(state[who]), "color": palette.accent, "t": -0.15 * i, "life": 0.7})


func cell_center(c: Vector2i) -> Vector2:
	return Vector2(c) * tile + Vector2.ONE * tile * 0.5


func _process(delta: float) -> void:
	_time += delta
	var k := 1.0 - exp(-delta * 20.0)
	if state.is_empty():
		return
	for who in ["rick", "morty"]:
		_vis[who] = (_vis[who] as Vector2).lerp(cell_center(state[who]), k)
	for c: Vector2i in _crate_vis:
		_crate_vis[c] = (_crate_vis[c] as Vector2).lerp(cell_center(c), k)
	for e: Dictionary in _effects:
		e.t += delta
	_effects = _effects.filter(func(e: Dictionary) -> bool: return e.t < e.life)
	if not _beam.is_empty():
		_beam[3] += delta
		if _beam[3] > 0.25:
			_beam.clear()
	_shake = maxf(0.0, _shake - delta * 30.0)
	position = _origin + Vector2(randf_range(-1, 1), randf_range(-1, 1)) * _shake
	queue_redraw()


func _draw() -> void:
	if rules == null:
		return
	for c: Vector2i in rules.tiles:
		_draw_tile(c, rules.tiles[c])
	for i in 2:
		var p: Vector2i = state.portals[i]
		if p != Rules.NONE:
			_draw_portal(cell_center(p), PORTAL_COLORS[i], i)
	for c: Vector2i in _crate_vis:
		_draw_crate(_crate_vis[c])
	if rules.npc != Rules.NONE:
		_draw_npc(cell_center(rules.npc))
	if active == "rick":
		_draw_aim()
	_draw_character("morty", _vis.morty, state.mf)
	_draw_character("rick", _vis.rick, state.rf)
	if not _beam.is_empty():
		var a := 1.0 - (_beam[3] as float) / 0.25
		var col: Color = _beam[2]
		draw_line(_beam[0], _beam[1], Color(col, a), 5.0)
		draw_line(_beam[0], _beam[1], Color(1, 1, 1, a), 1.5)
	for e: Dictionary in _effects:
		if e.t < 0.0:
			continue
		var f: float = e.t / e.life
		draw_arc(e.pos, tile * (0.2 + 0.6 * f), 0, TAU, 32, Color(e.color, 1.0 - f), 3.0)


# Dotted preview of where Rick's next portal would land (or a red x if it would fizzle).
func _draw_aim() -> void:
	var res := rules.fire(state, 0)
	var path: Array = res.path
	var from := cell_center(state.rick)
	var landed: bool = "portal" in res.events
	if path.is_empty():
		var x := from + Vector2(state.rf) * tile * 0.55
		draw_line(x - Vector2(5, 5), x + Vector2(5, 5), Color(1, 0.3, 0.3, 0.8), 2.0)
		draw_line(x - Vector2(5, -5), x + Vector2(5, -5), Color(1, 0.3, 0.3, 0.8), 2.0)
		return
	var to := cell_center(path[path.size() - 1])
	var steps := int(from.distance_to(to) / 10.0)
	for i in range(1, steps):
		if (i + int(_time * 8.0)) % 2 == 0:
			draw_circle(from.lerp(to, float(i) / steps), 1.6, Color(1, 1, 1, 0.35))
	if landed:
		var target: Vector2i = res.state.portals[0]
		draw_arc(cell_center(target), tile * 0.4, 0, TAU, 24, Color(1, 1, 1, 0.35), 1.5)


func _draw_tile(c: Vector2i, t: String) -> void:
	var r := Rect2(Vector2(c) * tile, Vector2.ONE * tile)
	var checker: Color = palette.floor if (c.x + c.y) % 2 == 0 else palette.floor2
	match t:
		"#":
			draw_rect(r, palette.wall)
			draw_rect(Rect2(r.position, Vector2(tile, tile * 0.25)), palette.wall_top)
		"~":
			if (state.filled as Array).has(c):
				draw_rect(r, checker)
				draw_rect(r.grow(-tile * 0.12), Color("6b4a2b"))
				draw_rect(r.grow(-tile * 0.12), Color("8a6239"), false, 2.0)
			else:
				draw_rect(r, palette.pit)
				for i in 4:
					var seed_v := float(c.x * 31 + c.y * 17 + i * 7)
					var p := r.position + Vector2(fmod(seed_v * 13.7, tile), fmod(seed_v * 7.3 + _time * 6.0, tile))
					draw_circle(p, 1.2, Color(palette.accent, 0.35))
		_:
			draw_rect(r, checker)
	match t:
		"_":
			var held := rules.occupant(state, c) != ""
			draw_rect(r.grow(-tile * 0.18), Color("8a8f99") if not held else palette.accent)
			draw_rect(r.grow(-tile * 0.18), Color(0, 0, 0, 0.4), false, 2.0)
		"D":
			if rules.door_open(state, c):
				draw_rect(r.grow(-2), Color(palette.accent, 0.35), false, 2.0)
			else:
				draw_rect(r.grow(-2), Color("3a3f4a"))
				for i in 4:
					var x := r.position.x + tile * (0.2 + 0.2 * i)
					draw_line(Vector2(x, r.position.y + 3), Vector2(x, r.end.y - 3), Color("c9a227"), 3.0)
		"?":
			if state.riddle:
				draw_rect(r.grow(-2), Color(0.7, 0.4, 1.0, 0.25), false, 2.0)
			else:
				draw_rect(r.grow(-2), Color(0.45, 0.2, 0.7, 0.85 + 0.1 * sin(_time * 3.0)))
				_text(r.get_center() + Vector2(0, tile * 0.18), "?", int(tile * 0.55), Color.WHITE)
		"X":
			var pulse := 0.5 + 0.5 * sin(_time * 3.0)
			draw_circle(r.get_center(), tile * 0.38, Color(palette.accent, 0.25 + 0.2 * pulse))
			draw_arc(r.get_center(), tile * 0.38, 0, TAU, 32, palette.accent, 2.0)
			draw_arc(r.get_center(), tile * 0.22, 0, TAU, 24, Color(palette.accent, 0.6), 1.5)


func _draw_portal(p: Vector2, col: Color, which: int) -> void:
	draw_set_transform(p, _time * (2.0 if which == 0 else -2.0), Vector2(1.0, 0.8))
	draw_circle(Vector2.ZERO, tile * 0.42, Color(col, 0.35))
	for i in 3:
		var a0 := float(i) * TAU / 3.0
		draw_arc(Vector2.ZERO, tile * (0.18 + 0.08 * i), a0, a0 + PI * 1.2, 16, Color(col.lightened(0.3), 0.9), 2.5)
	draw_arc(Vector2.ZERO, tile * 0.42, 0, TAU, 32, col, 3.0)
	draw_set_transform(Vector2.ZERO)


func _draw_crate(p: Vector2) -> void:
	var r := Rect2(p - Vector2.ONE * tile * 0.38, Vector2.ONE * tile * 0.76)
	draw_rect(r, Color("8a6239"))
	draw_rect(r, Color("4d331b"), false, 2.5)
	draw_line(r.position, r.end, Color("4d331b"), 2.0)
	draw_line(Vector2(r.end.x, r.position.y), Vector2(r.position.x, r.end.y), Color("4d331b"), 2.0)


func _draw_npc(p: Vector2) -> void:
	var bob := sin(_time * 2.0) * 2.0
	draw_circle(p + Vector2(0, bob), tile * 0.36, npc_color)
	draw_arc(p + Vector2(0, bob), tile * 0.36, 0, TAU, 24, npc_color.darkened(0.5), 2.0)
	draw_circle(p + Vector2(-tile * 0.12, -tile * 0.05 + bob), tile * 0.07, Color.WHITE)
	draw_circle(p + Vector2(tile * 0.12, -tile * 0.05 + bob), tile * 0.07, Color.WHITE)
	draw_circle(p + Vector2(-tile * 0.12, -tile * 0.05 + bob), tile * 0.03, Color.BLACK)
	draw_circle(p + Vector2(tile * 0.12, -tile * 0.05 + bob), tile * 0.03, Color.BLACK)
	if not state.riddle:
		_text(p + Vector2(0, -tile * 0.5 + bob), "!", int(tile * 0.4), Color("ffd23c"))
	_text(p + Vector2(0, tile * 0.72), npc_name, int(tile * 0.24), Color(1, 1, 1, 0.85))


func _draw_character(who: String, p: Vector2, facing: Vector2i) -> void:
	var is_active := who == active
	if is_active:
		var pulse := 0.5 + 0.5 * sin(_time * 5.0)
		draw_arc(p + Vector2(0, tile * 0.3), tile * 0.34, 0, TAU, 32, Color(1, 1, 1, 0.4 + 0.4 * pulse), 2.0)
	var squash := 1.0 + 0.04 * sin(_time * 4.0 + (0.0 if who == "rick" else 1.7))
	draw_set_transform(p, 0.0, Vector2(1.0 / squash, squash))
	var head_r := tile * 0.2
	if who == "rick":
		draw_rect(Rect2(-tile * 0.2, -tile * 0.02, tile * 0.4, tile * 0.36), Color("e8eef2"))  # lab coat
		draw_rect(Rect2(-tile * 0.06, -tile * 0.02, tile * 0.12, tile * 0.3), Color("7fb6d1"))  # shirt
		var spikes := PackedVector2Array()
		for i in 9:
			var a := PI + PI * float(i) / 8.0
			var rad := head_r * (1.55 if i % 2 == 0 else 1.05)
			spikes.append(Vector2(cos(a), sin(a) * 0.9) * rad + Vector2(0, -tile * 0.2))
		draw_colored_polygon(spikes, RICK_HAIR)
		draw_circle(Vector2(0, -tile * 0.2), head_r, Color("d9c2a7"))
		draw_line(Vector2(-head_r * 0.7, -tile * 0.27), Vector2(head_r * 0.7, -tile * 0.27), RICK_HAIR.darkened(0.3), 2.0)  # unibrow
	else:
		draw_rect(Rect2(-tile * 0.18, -tile * 0.02, tile * 0.36, tile * 0.3), MORTY_SHIRT)
		draw_rect(Rect2(-tile * 0.15, tile * 0.26, tile * 0.3, tile * 0.08), Color("3b5fa8"))  # jeans
		draw_circle(Vector2(0, -tile * 0.2), head_r * 1.08, Color("f0d0b0"))
		draw_arc(Vector2(0, -tile * 0.2), head_r * 1.08, PI * 1.05, TAU * 0.98, 16, MORTY_HAIR, head_r * 0.5)
	var eye := Vector2(facing) * head_r * 0.35
	for sx in [-1.0, 1.0]:
		var e := Vector2(sx * head_r * 0.38, -tile * 0.2) + eye * 0.5
		draw_circle(e, head_r * 0.28, Color.WHITE)
		draw_circle(e + eye * 0.45, head_r * 0.12, Color.BLACK)
	if who == "rick":
		# portal gun points where Rick aims
		var gun := Vector2(facing) * tile * 0.32 + Vector2(0, tile * 0.08)
		draw_line(Vector2(0, tile * 0.08), gun, Color("cfd6dc"), 4.0)
		draw_circle(gun, 3.5, PORTAL_COLORS[0])
	draw_set_transform(Vector2.ZERO)


func _text(center_baseline: Vector2, s: String, size: int, col: Color) -> void:
	var font := ThemeDB.fallback_font
	var w := font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	draw_string_outline(font, center_baseline - Vector2(w * 0.5, 0), s, HORIZONTAL_ALIGNMENT_LEFT, -1, size, 4, Color(0, 0, 0, 0.7))
	draw_string(font, center_baseline - Vector2(w * 0.5, 0), s, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)


func _ring(pos: Vector2, col: Color, life: float) -> void:
	_effects.append({"kind": "ring", "pos": pos, "color": col, "t": 0.0, "life": life})


func _moved_by_teleport(old: Dictionary, s: Dictionary, who: String) -> bool:
	var a: Vector2i = old[who]
	var b: Vector2i = s[who]
	return absi(a.x - b.x) + absi(a.y - b.y) > 1


# Keeps one drawn position per crate; the pushed crate slides from where it was.
func _sync_crates(old: Dictionary, s: Dictionary, events: Array, snap: bool) -> void:
	var new_vis := {}
	var old_cells: Array = old.get("crates", [])
	var gone: Array = old_cells.filter(func(c: Vector2i) -> bool: return not (s.crates as Array).has(c))
	for c: Vector2i in s.crates:
		if not snap and _crate_vis.has(c):
			new_vis[c] = _crate_vis[c]
		elif not snap and not gone.is_empty() and not ("crate_teleport" in events):
			new_vis[c] = _crate_vis.get(gone[0], cell_center(c))
		else:
			new_vis[c] = cell_center(c)
	_crate_vis = new_vis
