extends Node2D
## Game coordinator: owns the screen state machine, input, undo stack and HUD.
## Rules live in Rules, drawing in Board; this script only wires them together.
##
## Screens (MECE): TITLE -> CARD -> PLAYING <-> RIDDLE -> COMPLETE -> (next CARD | END) -> TITLE.
##
## Command-line (after `--`): `autoplay` replays each level's recorded solution through real
## key events; `shots=<dir>` saves screenshots along the way. Used for verification.

enum Screen { TITLE, CARD, PLAYING, RIDDLE, COMPLETE, END }

const TOP_BAR := 72.0
const BOTTOM_BAR := 64.0
const KEY_DIRS := {
	KEY_UP: Vector2i.UP, KEY_W: Vector2i.UP, KEY_DOWN: Vector2i.DOWN, KEY_S: Vector2i.DOWN,
	KEY_LEFT: Vector2i.LEFT, KEY_A: Vector2i.LEFT, KEY_RIGHT: Vector2i.RIGHT, KEY_D: Vector2i.RIGHT,
}
const QUIPS := {
	"cant_push": ["Rick: I'm a scientist, Morty, not a forklift.", "Rick: *burp* Manual labor is your department."],
	"fizzle": ["Rick: Nowhere to put a portal there.", "Rick: The gun needs a floor to land on, genius."],
	"pit": ["Morty: Aw geez, that's a really deep hole, Rick.", "Rick: That pit goes down forever. Don't."],
	"morty_gun": ["Morty: Rick won't let me touch the portal gun!"],
	"wrong": ["Rick: Wrong. And I'm not even surprised.", "Morty: Oh man, that wasn't it, was it?"],
	"right": ["Rick: Fine, fine. The gate's open.", "Morty: Hey, I actually knew that one!"],
	"win": ["Rick: Wubba lubba dub dub! Next dimension.", "Morty: We did it, Rick! We actually did it!"],
}

var levels: Array = []
var level_index := 0
var level: Dictionary
var rules: Rules
var state: Dictionary
var history: Array[Dictionary] = []
var active := "rick"
var moves := 0
var screen := Screen.TITLE
var riddle: Dictionary
var riddle_pick := 0
var npc: Dictionary

var board: Board
var sfx: Sfx
var ui: CanvasLayer
var top_label: RichTextLabel
var hud_right: RichTextLabel
var help_label: RichTextLabel
var toast: Label
var tip_label: RichTextLabel
var overlay: ColorRect
var overlay_text: RichTextLabel
var dialog: PanelContainer
var dialog_text: RichTextLabel

var _toast_t := 0.0
var _autoplay := false
var _shots_dir := ""
var _shot_n := 0


func _ready() -> void:
	levels = LevelDb.load_levels()
	for a in OS.get_cmdline_user_args():
		if a == "autoplay":
			_autoplay = true
		elif a.begins_with("shots="):
			_shots_dir = a.trim_prefix("shots=")
			DirAccess.make_dir_recursive_absolute(_shots_dir)
	board = Board.new()
	add_child(board)
	sfx = Sfx.new()
	add_child(sfx)
	_build_ui()
	_show_title()
	if _autoplay:
		_run_autoplay.call_deferred()


# ---------------------------------------------------------------- screens

func _show_title() -> void:
	screen = Screen.TITLE
	var eps := ""
	for lv: Dictionary in levels:
		var ep := LevelDb.episode(int(lv.episode_id))
		eps += "  [color=#97ce4c]%s[/color]  %s\n" % [ep.episode, ep.name]
	_overlay("[center][font_size=64][color=#97ce4c]PORTAL RUN[/color][/font_size]\n[font_size=20][color=#9aa4ad]a Rick and Morty fan prototype · worlds, NPCs and riddles from rickandmortyapi.com[/color][/font_size]\n\n\n[font_size=22]Two characters. One portal gun. Both of you need to reach the exit.\n\n%s\n\n[color=#ffd23c]Press Enter to start[/color][/font_size][/center]" % eps)


func _show_card() -> void:
	screen = Screen.CARD
	level = levels[level_index]
	var ep := LevelDb.episode(int(level.episode_id))
	var loc := LevelDb.location(int(level.location_id))
	_overlay("[center][font_size=22][color=#9aa4ad]Episode %d of %d in this demo[/color][/font_size]\n\n[font_size=56][color=#97ce4c]%s[/color][/font_size]\n[font_size=28]%s · aired %s[/font_size]\n\n[font_size=22]Location: [b]%s[/b] (%s, %s)[/font_size]\n\n\n[font_size=24][i]\"%s\"[/i][/font_size]\n\n\n[font_size=20][color=#ffd23c]Press Enter[/color][/font_size][/center]" % [
		level_index + 1, levels.size(), ep.name, ep.episode, ep.air_date, loc.name, loc.type, loc.dimension, level.intro])


func _start_level() -> void:
	screen = Screen.PLAYING
	overlay.visible = false
	rules = Rules.new(PackedStringArray(level.map))
	state = rules.initial_state()
	history.clear()
	moves = 0
	active = "rick"
	npc = LevelDb.character(int(level.npc_id))
	riddle = Riddle.make(npc, level.riddle)
	var area := Vector2(1280.0 - 80.0, 720.0 - TOP_BAR - BOTTOM_BAR - 24.0)
	var t := floorf(minf(minf(area.x / rules.width, area.y / rules.height), 64.0))
	var size := Vector2(rules.width, rules.height) * t
	var origin := Vector2((1280.0 - size.x) * 0.5, TOP_BAR + 12.0 + (area.y - size.y) * 0.5)
	board.npc_name = npc.get("name", "?")
	board.npc_color = _species_color(npc.get("species", ""))
	board.setup(rules, state, t, level.palette, origin)
	board.active = active
	_refresh_hud()


func _show_complete() -> void:
	screen = Screen.COMPLETE
	var ep := LevelDb.episode(int(level.episode_id))
	var tokens := (level.get("solution", "") as String).split(" ", false)
	var replayed := Solver.replay(Rules.new(PackedStringArray(level.map)), tokens)
	var par := tokens.size() - (1 if replayed.state.riddle else 0)
	var last := level_index == levels.size() - 1
	_overlay("[center][font_size=52][color=#97ce4c]Dimension cleared[/color][/font_size]\n[font_size=26]%s · %s[/font_size]\n\n[font_size=24]%d moves (designer's route: %d)[/font_size]\n\n\n[font_size=20][color=#ffd23c]Enter: %s · U: undo last move[/color][/font_size][/center]" % [
		ep.episode, ep.name, moves, par, "finish demo" if last else "next episode"], 0.82)


func _show_end() -> void:
	screen = Screen.END
	_overlay("[center][font_size=52][color=#97ce4c]End of the demo[/color][/font_size]\n\n[font_size=24]You cleared %d dimensions.\n\nThis is a prototype: grey-box art, three levels, one mechanic.\nIf the loop is fun, next up are portal momentum, a Meeseeks helper,\nmore episodes from the API, and a real art and sound pass.[/font_size]\n\n\n[font_size=20][color=#ffd23c]Press Enter for the title screen[/color][/font_size][/center]" % levels.size())


func _open_riddle() -> void:
	screen = Screen.RIDDLE
	riddle_pick = 0
	dialog.visible = true
	_refresh_dialog()


func _refresh_dialog() -> void:
	# Show what the API knows about the NPC, minus whatever the riddle asks for.
	var facts: Array[String] = []
	if level.riddle != "species":
		facts.append(npc.species)
	facts.append(npc.status)
	if level.riddle != "origin" and npc.origin.name != "unknown":
		facts.append("from " + String(npc.origin.name))
	var body := "[font_size=24][color=#ffd23c]%s[/color][/font_size]  [color=#9aa4ad]%s[/color]\n\n[font_size=22]%s[/font_size]\n\n" % [
		npc.name, " · ".join(facts), riddle.question]
	for i in (riddle.options as Array).size():
		var sel := i == riddle_pick
		var line := "%s%d. %s" % ["▶ " if sel else "    ", i + 1, riddle.options[i]]
		body += "[font_size=22][color=%s]%s[/color][/font_size]\n" % ["#97ce4c" if sel else "#e6e9ec", line]
	body += "\n[color=#9aa4ad]↑↓ or 1-3 to choose · Enter to answer · Esc to walk away[/color]"
	dialog_text.text = body


func _answer(i: int) -> void:
	if i == int(riddle.answer):
		_push_history()
		state = rules.solve_riddle(state)
		board.set_state(state, [])
		sfx.play("right")
		dialog.visible = false
		screen = Screen.PLAYING
		_say("right")
	else:
		_say("wrong")
		sfx.play("wrong")
	_refresh_hud()


# ---------------------------------------------------------------- input

func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey) or not event.pressed:
		return
	var key := (event as InputEventKey).keycode
	var shift := (event as InputEventKey).shift_pressed
	match screen:
		Screen.TITLE:
			if key in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE]:
				level_index = 0
				_show_card()
		Screen.CARD:
			if key in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE]:
				_start_level()
			elif key == KEY_ESCAPE:
				_show_title()
		Screen.COMPLETE:
			if key in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE]:
				if level_index + 1 < levels.size():
					level_index += 1
					_show_card()
				else:
					_show_end()
			elif key in [KEY_U, KEY_BACKSPACE, KEY_Z]:
				overlay.visible = false
				screen = Screen.PLAYING
				_undo()
		Screen.END:
			if key in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE, KEY_ESCAPE]:
				_show_title()
		Screen.RIDDLE:
			if key in [KEY_1, KEY_2, KEY_3]:
				riddle_pick = mini(key - KEY_1, (riddle.options as Array).size() - 1)
				_refresh_dialog()
				_answer(riddle_pick)
			elif key in [KEY_UP, KEY_W]:
				riddle_pick = wrapi(riddle_pick - 1, 0, (riddle.options as Array).size())
				_refresh_dialog()
			elif key in [KEY_DOWN, KEY_S]:
				riddle_pick = wrapi(riddle_pick + 1, 0, (riddle.options as Array).size())
				_refresh_dialog()
			elif key in [KEY_ENTER, KEY_KP_ENTER, KEY_SPACE]:
				_answer(riddle_pick)
			elif key == KEY_ESCAPE:
				dialog.visible = false
				screen = Screen.PLAYING
		Screen.PLAYING:
			_playing_input(key, shift)
	get_viewport().set_input_as_handled()


func _playing_input(key: Key, shift: bool) -> void:
	if KEY_DIRS.has(key):
		var dir: Vector2i = KEY_DIRS[key]
		if shift:
			state = rules.turn(state, active, dir).state
			board.set_state(state, [])
		else:
			_move(dir)
	elif key == KEY_TAB or key == KEY_SPACE:
		active = "morty" if active == "rick" else "rick"
		board.active = active
		sfx.play("switch")
	elif key == KEY_1:
		active = "rick"
		board.active = active
	elif key == KEY_2:
		active = "morty"
		board.active = active
	elif key == KEY_Q or key == KEY_E:
		_fire(0 if key == KEY_Q else 1)
	elif key in [KEY_U, KEY_BACKSPACE, KEY_Z]:
		_undo()
	elif key == KEY_R:
		_start_level()
		_toast("Restarted.")
	elif key == KEY_H:
		_toast("Hint: " + String(level.hint), 6.0)
	elif key == KEY_ESCAPE:
		_show_title()
	_refresh_hud()


func _move(dir: Vector2i) -> void:
	var res := rules.move(state, active, dir)
	var events: Array = res.events
	if "talk" in events:
		state = res.state
		board.set_state(state, events)
		if state.riddle:
			_toast("%s: We're square. Go on." % npc.name)
		else:
			_open_riddle()
		return
	if "moved" in events:
		_push_history()
		moves += 1
	elif "cant_push" in events:
		_say("cant_push")
	elif "blocked" in events and rules.is_pit(state, state[active] + dir):
		_say("pit")
	state = res.state
	board.set_state(state, events)
	for e in ["teleport", "crate_teleport", "pushed", "moved", "cant_push", "blocked"]:
		if e in events:
			sfx.play({"crate_teleport": "teleport", "pushed": "push", "moved": "step", "cant_push": "blocked"}.get(e, e))
			break
	if "win" in events:
		sfx.play("win")
		board.celebrate()
		_say("win")
		_show_complete()


func _fire(which: int) -> void:
	if active != "rick":
		_say("morty_gun")
		return
	var res := rules.fire(state, which)
	var ok: bool = "portal" in res.events
	board.beam(res.path, which, ok)
	sfx.play("portal" if ok else "fizzle")
	if ok:
		_push_history()
		moves += 1
		state = res.state
		board.set_state(state, res.events)
	else:
		_say("fizzle")


func _push_history() -> void:
	history.append(state.duplicate(true))


func _undo() -> void:
	if history.is_empty():
		_toast("Nothing to undo.")
		return
	state = history.pop_back()
	moves = maxi(0, moves - 1)
	board.set_state(state, [], true)


# ---------------------------------------------------------------- HUD

func _build_ui() -> void:
	ui = CanvasLayer.new()
	add_child(ui)
	var bar := ColorRect.new()
	bar.color = Color(0, 0, 0, 0.45)
	bar.position = Vector2.ZERO
	bar.size = Vector2(1280, TOP_BAR)
	ui.add_child(bar)
	top_label = _rich(Vector2(24, 10), Vector2(820, TOP_BAR))
	hud_right = _rich(Vector2(860, 10), Vector2(400, TOP_BAR))
	var bottom := ColorRect.new()
	bottom.color = Color(0, 0, 0, 0.45)
	bottom.position = Vector2(0, 720 - BOTTOM_BAR)
	bottom.size = Vector2(1280, BOTTOM_BAR)
	ui.add_child(bottom)
	help_label = _rich(Vector2(24, 720 - BOTTOM_BAR + 10), Vector2(1232, BOTTOM_BAR))
	help_label.text = "[color=#9aa4ad][b]Arrows/WASD[/b] move · [b]Shift+dir[/b] aim · [b]Tab[/b] switch · [b]Q[/b]/[b]E[/b] green/blue portal (Rick) · Morty pushes crates · bump the NPC to talk\n[b]U[/b] undo · [b]R[/b] restart · [b]H[/b] hint · [b]Esc[/b] title[/color]"
	tip_label = _rich(Vector2(140, TOP_BAR + 8), Vector2(1000, 40))
	tip_label.visible = false
	toast = Label.new()
	toast.position = Vector2(0, 720 - BOTTOM_BAR - 46)
	toast.size = Vector2(1280, 36)
	toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast.add_theme_font_size_override("font_size", 22)
	toast.add_theme_color_override("font_outline_color", Color.BLACK)
	toast.add_theme_constant_override("outline_size", 6)
	ui.add_child(toast)
	dialog = PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.06, 0.08, 0.1, 0.96)
	sb.border_color = Color("97ce4c")
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(10)
	sb.set_content_margin_all(20)
	dialog.add_theme_stylebox_override("panel", sb)
	dialog.position = Vector2(190, 300)
	dialog.size = Vector2(900, 300)
	dialog_text = RichTextLabel.new()
	dialog_text.bbcode_enabled = true
	dialog_text.fit_content = true
	dialog_text.custom_minimum_size = Vector2(860, 0)
	dialog.add_child(dialog_text)
	dialog.visible = false
	ui.add_child(dialog)
	overlay = ColorRect.new()
	overlay.size = Vector2(1280, 720)
	ui.add_child(overlay)
	overlay_text = RichTextLabel.new()
	overlay_text.bbcode_enabled = true
	overlay_text.position = Vector2(80, 90)
	overlay_text.size = Vector2(1120, 600)
	overlay.add_child(overlay_text)


func _rich(pos: Vector2, size: Vector2) -> RichTextLabel:
	var l := RichTextLabel.new()
	l.bbcode_enabled = true
	l.position = pos
	l.size = size
	l.scroll_active = false
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(l)
	return l


func _overlay(bbcode: String, alpha := 0.92) -> void:
	if tip_label:
		tip_label.visible = false
	overlay.color = Color(0.03, 0.04, 0.06, alpha)
	overlay_text.text = bbcode
	overlay.visible = true
	dialog.visible = false


func _refresh_hud() -> void:
	if level.is_empty() or rules == null:
		return
	var ep := LevelDb.episode(int(level.episode_id))
	var loc := LevelDb.location(int(level.location_id))
	top_label.text = "[font_size=22][color=#97ce4c]%s[/color] [b]%s[/b][/font_size]\n[font_size=16][color=#9aa4ad]%s · %s · %s[/color][/font_size]" % [ep.episode, ep.name, loc.name, loc.type, loc.dimension]
	var who := "[color=#a9d8f2]RICK[/color] (portal gun)" if active == "rick" else "[color=#f5d630]MORTY[/color] (pushes crates)"
	var gate := "" if state.riddle else " · [color=#b77cff]riddle gate locked[/color]"
	_refresh_tip()
	hud_right.text = "[right][font_size=20]Playing as %s[/font_size]\n[font_size=16][color=#9aa4ad]moves %d%s[/color][/font_size][/right]" % [who, moves, gate]


# Level 1 teaches one verb at a time: the first stage whose goal isn't met yet is shown.
func _refresh_tip() -> void:
	tip_label.visible = screen == Screen.PLAYING and level.get("tutorial", false)
	if not tip_label.visible:
		return
	var tip := ""
	var portals: Array = state.portals
	var placed := portals.count(Rules.NONE)
	if state.crates == rules.start.crates:
		tip = "Morty pushes crates, Rick won't. Press [b]Tab[/b] to switch to Morty and push the crate out of the doorway."
	elif not state.riddle:
		tip = "Walk into the alien to talk. Its riddle opens the purple [b]?[/b] gate."
	elif placed == 2:
		tip = "As Rick, stand at the gate, aim with [b]Shift+→[/b] and press [b]Q[/b]. The dotted line shows where the portal lands."
	elif placed == 1:
		tip = "Now aim somewhere near you and press [b]E[/b] for the blue portal. Step into one, come out of the other."
	else:
		tip = "Get both of them through. Rick and Morty each need to stand on a green exit pad."
	tip_label.text = "[center][font_size=18][color=#ffd23c]%s[/color][/font_size][/center]" % tip


func _say(kind: String) -> void:
	var lines: Array = QUIPS[kind]
	_toast(lines[randi() % lines.size()])


func _toast(text: String, secs := 2.5) -> void:
	toast.text = text
	toast.modulate.a = 1.0
	_toast_t = secs


func _process(delta: float) -> void:
	if _toast_t > 0.0:
		_toast_t -= delta
		toast.modulate.a = clampf(_toast_t / 0.4, 0.0, 1.0)


func _species_color(species: String) -> Color:
	match species:
		"Human":
			return Color("e0b48a")
		"Alien":
			return Color("8fd16a")
		"Disease":
			return Color("c45ab3")
		"Robot":
			return Color("a7b4c2")
		"Humanoid":
			return Color("6fb7c9")
		_:
			return Color("d98f4a")


# ---------------------------------------------------------------- verification driver

# Feeds real key events: title -> each level's recorded solution (answering riddles
# correctly after one wrong try) -> end screen. Saves screenshots if shots= is given.
func _run_autoplay() -> void:
	await _wait(0.5)
	await _shot("title")
	await _press(KEY_ENTER)
	for i in levels.size():
		await _shot("card_%d" % i)
		await _press(KEY_ENTER)
		await _wait(0.3)
		await _shot("level_%d_start" % i)
		var tokens := (levels[i].get("solution", "") as String).split(" ", false)
		var shot_at := tokens.size() / 2
		for n in tokens.size():
			await _play_token(tokens[n])
			if n == shot_at:
				await _shot("level_%d_mid" % i)
		await _wait(0.4)
		await _shot("level_%d_complete" % i)
		if screen != Screen.COMPLETE:
			push_error("AUTOPLAY: level %s did not complete (screen %d)" % [levels[i].id, screen])
			get_tree().quit(1)
			return
		print("AUTOPLAY: level %s complete in %d moves" % [levels[i].id, moves])
		await _press(KEY_ENTER)
	await _shot("end")
	print("AUTOPLAY: done, screen=%d" % screen)
	get_tree().quit(0 if screen == Screen.END else 1)


func _play_token(t: String) -> void:
	var dirs := {"u": KEY_UP, "d": KEY_DOWN, "l": KEY_LEFT, "r": KEY_RIGHT}
	var who := "morty" if t[0] == "M" else "rick"
	if active != who:
		await _press(KEY_TAB)
	if t[0] == "G" or t[0] == "B":
		await _press(dirs[t[1]], true)
		await _press(KEY_Q if t[0] == "G" else KEY_E)
		return
	await _press(dirs[t[1]])
	if screen == Screen.RIDDLE:
		await _shot("riddle")
		var wrong := wrapi(int(riddle.answer) + 1, 0, (riddle.options as Array).size())
		await _press(KEY_1 + wrong)
		await _press(KEY_1 + int(riddle.answer))


func _press(key: Key, shift := false) -> void:
	var ev := InputEventKey.new()
	ev.keycode = key
	ev.physical_keycode = key
	ev.shift_pressed = shift
	ev.pressed = true
	Input.parse_input_event(ev)
	var up := ev.duplicate() as InputEventKey
	up.pressed = false
	Input.parse_input_event(up)
	await _wait(0.12)


func _wait(secs: float) -> void:
	await get_tree().create_timer(secs).timeout


func _shot(name: String) -> void:
	if _shots_dir == "":
		return
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	_shot_n += 1
	img.save_png("%s/%02d_%s.png" % [_shots_dir, _shot_n, name])
