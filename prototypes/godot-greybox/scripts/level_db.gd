class_name LevelDb
extends RefCounted
## Loads level definitions (levels/levels.json) and the API snapshot (data/*.json).
## Levels reference API records by id; names are always read from the data.

const LEVELS_PATH := "res://levels/levels.json"
static var _cache := {}


static func load_levels() -> Array:
	return _read(LEVELS_PATH)


static func character(id: int) -> Dictionary:
	return _by_id("res://data/characters.json", id)


static func episode(id: int) -> Dictionary:
	return _by_id("res://data/episodes.json", id)


static func location(id: int) -> Dictionary:
	return _by_id("res://data/locations.json", id)


static func all(kind: String) -> Array:
	return _read("res://data/%s.json" % kind)


## Trailing number of an API url, e.g. ".../episode/28" -> 28.
static func id_from_url(url: String) -> int:
	return url.get_slice("/", url.get_slice_count("/") - 1).to_int()


static func _by_id(path: String, id: int) -> Dictionary:
	var index_key := path + "#index"
	if not _cache.has(index_key):
		var index := {}
		for rec: Dictionary in _read(path):
			index[int(rec.id)] = rec
		_cache[index_key] = index
	return (_cache[index_key] as Dictionary).get(id, {})


static func _read(path: String) -> Array:
	if not _cache.has(path):
		var text := FileAccess.get_file_as_string(path)
		var parsed: Variant = JSON.parse_string(text)
		assert(parsed is Array, "could not parse " + path)
		_cache[path] = parsed
	return _cache[path]
