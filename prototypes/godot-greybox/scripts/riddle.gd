class_name Riddle
extends RefCounted
## Builds a multiple-choice question about an NPC purely from its API record.
## Distractors come from other API records; a seeded RNG keeps it stable per character.

const KINDS := ["species", "origin", "first_episode", "episode_count"]


## Returns {question: String, options: Array[String], answer: int}.
static func make(npc: Dictionary, kind: String) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = int(npc.get("id", 0)) * 7919 + KINDS.find(kind)
	var question := ""
	var correct := ""
	var pool: Array[String] = []
	match kind:
		"species":
			question = "Quick quiz, organic. What species am I?"
			correct = npc.species
			for c: Dictionary in LevelDb.all("characters"):
				_add_unique(pool, c.species)
		"origin":
			question = "Prove you know your multiverse. Where am I from?"
			correct = npc.origin.name
			for l: Dictionary in LevelDb.all("locations"):
				_add_unique(pool, l.name)
		"first_episode":
			question = "In which adventure did I first show up?"
			var ep := LevelDb.episode(LevelDb.id_from_url(npc.episode[0]))
			correct = "%s · %s" % [ep.episode, ep.name]
			for e: Dictionary in LevelDb.all("episodes"):
				_add_unique(pool, "%s · %s" % [e.episode, e.name])
		"episode_count":
			question = "How many adventures have I been in so far?"
			var n: int = (npc.episode as Array).size()
			correct = str(n)
			for d in [1, 2, 3, 4, 5, 7]:
				_add_unique(pool, str(n + d))
				if n - d > 0:
					_add_unique(pool, str(n - d))
		_:
			push_error("unknown riddle kind: " + kind)
	pool.erase(correct)
	pool.erase("unknown")
	var options: Array[String] = [correct]
	while options.size() < 3 and not pool.is_empty():
		var pick: String = pool[rng.randi_range(0, pool.size() - 1)]
		pool.erase(pick)
		options.append(pick)
	# Fisher-Yates with the seeded rng so the answer position is stable but not always first.
	for i in range(options.size() - 1, 0, -1):
		var j := rng.randi_range(0, i)
		var tmp := options[i]
		options[i] = options[j]
		options[j] = tmp
	return {"question": question, "options": options, "answer": options.find(correct)}


static func _add_unique(pool: Array[String], value: String) -> void:
	if value != "" and not pool.has(value):
		pool.append(value)
