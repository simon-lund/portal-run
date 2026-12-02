class_name Rules
extends RefCounted
## Pure grid rules for Portal Run: a parsed level plus state-in/state-out transitions.
## No nodes and no rendering, so the game, the solver and the tests share one source of truth.
## Rules are specified in docs/concept.md.
##
## State is a Dictionary so it can be deep-copied for undo and hashed for the solver:
##   rick, morty: Vector2i         rf, mf: Vector2i facing
##   crates: Array[Vector2i]       portals: [green, blue] (NONE when unplaced)
##   filled: Array[Vector2i]       riddle: bool (true once the NPC's riddle is answered)

const NONE := Vector2i(-1, -1)
const DIRS: Array[Vector2i] = [Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT]
const FLOORLIKE := [".", "_", "X"]

var width := 0
var height := 0
var tiles := {}            # Vector2i -> base tile char (entities replaced by ".")
var plates: Array[Vector2i] = []
var npc := NONE
var start := {}

## Ablation switches used by the solver to prove both characters are needed.
var allow_portals := true
var allow_push := true


func _init(map: PackedStringArray) -> void:
	height = map.size()
	var crates: Array[Vector2i] = []
	for y in height:
		var row: String = map[y]
		width = maxi(width, row.length())
		for x in row.length():
			var c := Vector2i(x, y)
			var ch := row[x]
			match ch:
				"R":
					start["rick"] = c
					ch = "."
				"M":
					start["morty"] = c
					ch = "."
				"B":
					crates.append(c)
					ch = "."
				"N":
					npc = c
					ch = "."
				" ":
					ch = "#"
			tiles[c] = ch
			if ch == "_":
				plates.append(c)
	assert(start.has("rick") and start.has("morty"), "level needs R and M")
	start["rf"] = Vector2i.DOWN
	start["mf"] = Vector2i.DOWN
	start["crates"] = crates
	start["portals"] = [NONE, NONE]
	start["filled"] = []
	start["riddle"] = false


func initial_state() -> Dictionary:
	return start.duplicate(true)


func tile(c: Vector2i) -> String:
	return tiles.get(c, "#")


## What stands on a cell: "rick", "morty", "crate", "npc" or "".
func occupant(s: Dictionary, c: Vector2i) -> String:
	if s.rick == c:
		return "rick"
	if s.morty == c:
		return "morty"
	if c == npc:
		return "npc"
	if (s.crates as Array).has(c):
		return "crate"
	return ""


func plates_held(s: Dictionary) -> bool:
	for p in plates:
		if occupant(s, p) == "":
			return false
	return true


func door_open(s: Dictionary, c: Vector2i) -> bool:
	return plates_held(s) or occupant(s, c) != ""


## Whether a cell can be stood on, ignoring who stands there.
func walkable(s: Dictionary, c: Vector2i) -> bool:
	var t := tile(c)
	if t in FLOORLIKE:
		return true
	if t == "D":
		return door_open(s, c)
	if t == "?":
		return s.riddle
	if t == "~":
		return (s.filled as Array).has(c)
	return false


func is_pit(s: Dictionary, c: Vector2i) -> bool:
	return tile(c) == "~" and not (s.filled as Array).has(c)


func is_won(s: Dictionary) -> bool:
	return tile(s.rick) == "X" and tile(s.morty) == "X"


## Turn in place (how the player aims Rick without moving).
func turn(s: Dictionary, who: String, dir: Vector2i) -> Dictionary:
	var ns := s.duplicate(true)
	ns[_facing_key(who)] = dir
	return {"state": ns, "events": ["turn"]}


## Try to move a character one cell. Returns {state, events}.
## Events: moved, blocked, cant_push, pushed, fill, teleport, crate_teleport, talk, win.
func move(s: Dictionary, who: String, dir: Vector2i) -> Dictionary:
	var ns := s.duplicate(true)
	ns[_facing_key(who)] = dir
	var events: Array[String] = []
	var from: Vector2i = ns[who]
	var target := from + dir
	var occ := occupant(ns, target)
	if occ == "npc":
		events.append("talk")
		return {"state": ns, "events": events}
	if not walkable(ns, target) or occ == "rick" or occ == "morty":
		events.append("blocked")
		return {"state": ns, "events": events}
	if occ == "crate":
		if who != "morty" or not allow_push:
			events.append("cant_push")
			return {"state": ns, "events": events}
		var beyond := target + dir
		var crates: Array = ns.crates
		if is_pit(ns, beyond) and occupant(ns, beyond) == "":
			crates.erase(target)
			(ns.filled as Array).append(beyond)
			events.append_array(["pushed", "fill"])
		elif walkable(ns, beyond) and occupant(ns, beyond) == "":
			crates.erase(target)
			var landed := _through_portal(ns, beyond)
			crates.append(landed)
			events.append("pushed")
			if landed != beyond:
				events.append("crate_teleport")
		else:
			events.append("blocked")
			return {"state": ns, "events": events}
	var dest := _through_portal(ns, target)
	ns[who] = dest
	events.append("moved")
	if dest != target:
		events.append("teleport")
	if is_won(ns):
		events.append("win")
	return {"state": ns, "events": events}


## Rick fires portal `which` (0 green, 1 blue) along his facing. Returns {state, events, path}.
## Events: portal, fizzle. `path` is the list of cells the shot crossed (for drawing the beam).
func fire(s: Dictionary, which: int) -> Dictionary:
	var ns := s.duplicate(true)
	var path: Array[Vector2i] = []
	if not allow_portals:
		return {"state": ns, "events": ["fizzle"], "path": path}
	var dir: Vector2i = ns.rf
	var c: Vector2i = ns.rick + dir
	var last := NONE
	while tiles.has(c):
		var t := tile(c)
		if t == "#" or occupant(ns, c) != "":
			break
		if (t == "D" or t == "?") and not walkable(ns, c):
			break
		path.append(c)
		if not is_pit(ns, c):
			last = c
		c += dir
	var portals: Array = ns.portals
	if last == NONE or last == portals[1 - which]:
		return {"state": ns, "events": ["fizzle"], "path": path}
	portals[which] = last
	return {"state": ns, "events": ["portal"], "path": path}


func solve_riddle(s: Dictionary) -> Dictionary:
	var ns := s.duplicate(true)
	ns.riddle = true
	return ns


## Stable hash key of the puzzle-relevant state (facing excluded: firing picks its direction).
func key(s: Dictionary) -> String:
	var crates: Array = (s.crates as Array).duplicate()
	crates.sort()
	var filled: Array = (s.filled as Array).duplicate()
	filled.sort()
	return "%s|%s|%s|%s|%s|%s" % [s.rick, s.morty, crates, s.portals, filled, s.riddle]


# Something entering a portal cell pops out of the other one if that cell is free.
func _through_portal(s: Dictionary, c: Vector2i) -> Vector2i:
	var portals: Array = s.portals
	var a: Vector2i = portals[0]
	var b: Vector2i = portals[1]
	if a == NONE or b == NONE:
		return c
	var other := NONE
	if c == a:
		other = b
	elif c == b:
		other = a
	if other == NONE or occupant(s, other) != "" or not walkable(s, other):
		return c
	return other


func _facing_key(who: String) -> String:
	return "rf" if who == "rick" else "mf"
