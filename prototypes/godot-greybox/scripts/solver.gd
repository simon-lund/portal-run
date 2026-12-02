class_name Solver
extends RefCounted
## Breadth-first solver over Rules. Used by tests (solvability + ablation proofs) and
## by the in-game hint. Actions are compact tokens:
##   "R<d>" / "M<d>"  move Rick / Morty (d = u d l r)
##   "G<d>" / "B<d>"  Rick turns to d and fires the green / blue portal
## A move into the NPC counts as answering its riddle.

const DIR_CHARS := {"u": Vector2i.UP, "d": Vector2i.DOWN, "l": Vector2i.LEFT, "r": Vector2i.RIGHT}


## Returns {solved: bool, moves: Array[String], explored: int, capped: bool}.
static func solve(rules: Rules, max_nodes := 400000) -> Dictionary:
	var start := rules.initial_state()
	var seen := {rules.key(start): true}
	var queue: Array = [[start, []]]
	var head := 0
	while head < queue.size():
		if seen.size() > max_nodes:
			return {"solved": false, "moves": [], "explored": seen.size(), "capped": true}
		var item: Array = queue[head]
		head += 1
		var s: Dictionary = item[0]
		var path: Array = item[1]
		for action in actions(rules):
			var ns: Variant = apply(rules, s, action)
			if ns == null:
				continue
			var k := rules.key(ns)
			if seen.has(k):
				continue
			seen[k] = true
			var npath := path.duplicate()
			npath.append(action)
			if rules.is_won(ns):
				return {"solved": true, "moves": npath, "explored": seen.size(), "capped": false}
			queue.append([ns, npath])
		item.clear()
	return {"solved": false, "moves": [], "explored": seen.size(), "capped": false}


## Weighted A* for finding *a* solution fast (not proven shortest). Exhaustive BFS above is
## still what proves unsolvability in the ablation tests.
static func solve_fast(rules: Rules, start: Dictionary = {}, max_nodes := 300000, weight := 3.0) -> Dictionary:
	if start.is_empty():
		start = rules.initial_state()
	var exits: Array[Vector2i] = []
	for c: Vector2i in rules.tiles:
		if rules.tiles[c] == "X":
			exits.append(c)
	var seen := {rules.key(start): true}
	var heap: Array = []  # [f, counter, state, path]
	var counter := 0
	_push(heap, [weight * _h(rules, start, exits), counter, start, []])
	while not heap.is_empty():
		if seen.size() > max_nodes:
			return {"solved": false, "moves": [], "explored": seen.size(), "capped": true}
		var item: Array = _pop(heap)
		var s: Dictionary = item[2]
		var path: Array = item[3]
		for action in actions(rules):
			var ns: Variant = apply(rules, s, action)
			if ns == null:
				continue
			var k := rules.key(ns)
			if seen.has(k):
				continue
			seen[k] = true
			var npath := path.duplicate()
			npath.append(action)
			if rules.is_won(ns):
				return {"solved": true, "moves": npath, "explored": seen.size(), "capped": false}
			counter += 1
			_push(heap, [npath.size() + weight * _h(rules, ns, exits), counter, ns, npath])
	return {"solved": false, "moves": [], "explored": seen.size(), "capped": false}


## Replays tokens from the start; returns {ok: bool, state, at: index of first no-op token}.
static func replay(rules: Rules, moves: Array) -> Dictionary:
	var s := rules.initial_state()
	for i in moves.size():
		var ns: Variant = apply(rules, s, moves[i])
		if ns == null:
			return {"ok": false, "state": s, "at": i}
		s = ns
	return {"ok": rules.is_won(s), "state": s, "at": moves.size()}


static func _h(rules: Rules, s: Dictionary, exits: Array[Vector2i]) -> float:
	var h := 0.0
	for who in ["rick", "morty"]:
		var best := 999
		var p: Vector2i = s[who]
		for e in exits:
			best = mini(best, absi(e.x - p.x) + absi(e.y - p.y))
		h += best
	if rules.npc != Rules.NONE and not s.riddle:
		h += 4.0
	return h


static func _push(heap: Array, item: Array) -> void:
	heap.append(item)
	var i := heap.size() - 1
	while i > 0:
		var parent := (i - 1) / 2
		if _less(heap[i], heap[parent]):
			var tmp: Array = heap[i]
			heap[i] = heap[parent]
			heap[parent] = tmp
			i = parent
		else:
			break


static func _pop(heap: Array) -> Array:
	var top: Array = heap[0]
	var last: Array = heap.pop_back()
	if heap.is_empty():
		return top
	heap[0] = last
	var i := 0
	while true:
		var l := 2 * i + 1
		var r := l + 1
		var m := i
		if l < heap.size() and _less(heap[l], heap[m]):
			m = l
		if r < heap.size() and _less(heap[r], heap[m]):
			m = r
		if m == i:
			break
		var tmp: Array = heap[i]
		heap[i] = heap[m]
		heap[m] = tmp
		i = m
	return top


static func _less(a: Array, b: Array) -> bool:
	return a[0] < b[0] or (a[0] == b[0] and a[1] < b[1])


static func actions(rules: Rules) -> Array[String]:
	var out: Array[String] = []
	for d in DIR_CHARS:
		out.append("R" + d)
		out.append("M" + d)
		if rules.allow_portals:
			out.append("G" + d)
			out.append("B" + d)
	return out


## Applies one token; returns the new state, or null if nothing changed.
static func apply(rules: Rules, s: Dictionary, action: String) -> Variant:
	var dir: Vector2i = DIR_CHARS[action[1]]
	var kind := action[0]
	var res: Dictionary
	if kind == "R" or kind == "M":
		res = rules.move(s, "rick" if kind == "R" else "morty", dir)
		if "talk" in res.events:
			return null if s.riddle else rules.solve_riddle(res.state)
		if "moved" not in res.events:
			return null
		return res.state
	var turned: Dictionary = rules.turn(s, "rick", dir).state
	res = rules.fire(turned, 0 if kind == "G" else 1)
	if "portal" not in res.events:
		return null
	return res.state
