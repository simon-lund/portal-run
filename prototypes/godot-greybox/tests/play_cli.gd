extends SceneTree
## Text-mode playtest harness: applies tokens to a level and prints the board after each.
## godot --headless --path . --script res://tests/play_cli.gd -- <level_id> "<tokens>"
## Tokens: R<d>/M<d> move, G<d>/B<d> Rick turns+fires green/blue, d in u d l r.
## Output legend: r=Rick m=Morty b=crate n=NPC g/o=green/blue portal (o) plus the tile legend.


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var lv: Dictionary = {}
	for l: Dictionary in LevelDb.load_levels():
		if args.size() > 0 and l.id == args[0]:
			lv = l
	if lv.is_empty():
		print("usage: -- <level_id> \"<tokens>\"; levels: ", LevelDb.load_levels().map(func(l: Dictionary) -> String: return l.id))
		quit(2)
		return
	var rules := Rules.new(PackedStringArray(lv.map))
	var s := rules.initial_state()
	print("Level ", lv.id, " start:")
	_print(rules, s)
	var tokens := (args[1] if args.size() > 1 else "").split(" ", false)
	for t in tokens:
		var ns: Variant = Solver.apply(rules, s, t)
		if ns == null:
			var why := "no effect"
			if t[0] in ["R", "M"]:
				why = ", ".join(rules.move(s, "rick" if t[0] == "R" else "morty", Solver.DIR_CHARS[t[1]]).events)
			else:
				why = "portal shot fizzled"
			print("%s -> nothing happened (%s)" % [t, why])
			continue
		s = ns
		print("%s ->" % t)
		_print(rules, s)
		if rules.is_won(s):
			print("WON after %d tokens" % tokens.size())
			break
	quit()


func _print(rules: Rules, s: Dictionary) -> void:
	for y in rules.height:
		var row := ""
		for x in rules.width:
			var c := Vector2i(x, y)
			var ch := rules.tile(c)
			if ch == "~" and (s.filled as Array).has(c):
				ch = "."
			if ch == "D" and rules.door_open(s, c):
				ch = "d"
			if ch == "?" and s.riddle:
				ch = ","
			if c == s.portals[0]:
				ch = "g"
			if c == s.portals[1]:
				ch = "o"
			match rules.occupant(s, c):
				"rick": ch = "r"
				"morty": ch = "m"
				"crate": ch = "b"
				"npc": ch = "n"
			row += ch
		print("  " + row)
	print("  riddle solved: %s | portals green=%s blue=%s" % [s.riddle, s.portals[0], s.portals[1]])
