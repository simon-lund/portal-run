extends SceneTree
## Headless level checks: every level is solvable, and unsolvable without portals and
## without pushing (so both characters matter). Also replays any recorded solution.
## Run: godot --headless --path . --script res://tests/run_tests.gd [-- level_id]

var failed := 0


func _initialize() -> void:
	var only := ""
	var args := OS.get_cmdline_user_args()
	if args.size() > 0:
		only = args[0]
	var levels: Array = LevelDb.load_levels()
	for lv: Dictionary in levels:
		if only != "" and lv.id != only:
			continue
		_check_level(lv)
	print("RESULT: %s (%d failure%s)" % ["PASS" if failed == 0 else "FAIL", failed, "" if failed == 1 else "s"])
	quit(1 if failed > 0 else 0)


func _check_level(lv: Dictionary) -> void:
	var t0 := Time.get_ticks_msec()
	var rules := Rules.new(PackedStringArray(lv.map))
	if lv.has("solution"):
		var rp := Solver.replay(rules, (lv.solution as String).split(" ", false))
		_expect(rp.ok, "%s: recorded solution wins" % lv.id, "stopped at token %d" % rp.at)
	var full := Solver.solve_fast(rules)
	_expect(full.solved, "%s: solver finds a solution" % lv.id, "%d moves, %d states: %s" % [full.moves.size(), full.explored, " ".join(full.moves)])
	rules = Rules.new(PackedStringArray(lv.map))
	rules.allow_portals = false
	var no_portal := Solver.solve(rules)
	_expect(not no_portal.solved and not no_portal.capped, "%s: needs portals" % lv.id, "%d states%s" % [no_portal.explored, " (CAPPED)" if no_portal.capped else ""])
	rules = Rules.new(PackedStringArray(lv.map))
	rules.allow_push = false
	var no_push := Solver.solve(rules)
	_expect(not no_push.solved and not no_push.capped, "%s: needs pushing" % lv.id, "%d states%s" % [no_push.explored, " (CAPPED)" if no_push.capped else ""])
	print("  (%s took %d ms)" % [lv.id, Time.get_ticks_msec() - t0])


func _expect(ok: bool, what: String, detail: String) -> void:
	print("%s %s — %s" % ["ok  " if ok else "FAIL", what, detail])
	if not ok:
		failed += 1
