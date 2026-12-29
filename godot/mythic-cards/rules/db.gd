class_name DB
extends RefCounted
## Card list and rule tables, read once from data/ (made by tools/export_data.js).
static var g: Dictionary = {}
static var by_id: Dictionary = {}
static var all: Array = []
static var by_reg: Dictionary = {}
static var reg_ids: Array = []
static var _svg: Dictionary = {}

static func ready() -> void:
	if not g.is_empty(): return
	g = ints(JSON.parse_string(FileAccess.get_file_as_string("res://data/game.json")))
	for r in g.regions:
		by_reg[r.id] = []
		reg_ids.append(r.id)
	for c in g.cards:
		by_id[c.id] = c
		if not c.keep:
			all.append(c)
			by_reg[c.reg].append(c)

## JSON gives every number as a float; whole ones become ints again.
static func ints(v: Variant) -> Variant:
	match typeof(v):
		TYPE_FLOAT:
			return int(v) if v == floor(v) and absf(v) < 9e15 else v
		TYPE_ARRAY:
			for i in v.size(): v[i] = ints(v[i])
		TYPE_DICTIONARY:
			for k in v: v[k] = ints(v[k])
	return v

static func svg(id: String) -> String:
	if _svg.is_empty():
		var raw := FileAccess.get_file_as_bytes("res://data/art.gz").decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
		_svg = JSON.parse_string(raw.get_string_from_utf8())
	return _svg.get(id, "")

static func region(id: String) -> Dictionary:
	return g.regions[reg_ids.find(id)]

static func matchup(a: String, d: String) -> float:
	if g.elements[a].beats == d: return 1.5
	if g.elements[d].beats == a: return 0.7
	return 1.0

## JS sort is stable, Godot's is not: ties must keep their order for the same results.
static func stable_sort(list: Array, before: Callable) -> Array:
	var out: Array = []
	for x in list:
		var i := out.size()
		while i > 0 and before.call(x, out[i - 1]): i -= 1
		out.insert(i, x)
	return out
