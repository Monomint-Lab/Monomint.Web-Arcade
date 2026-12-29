class_name Rng
extends RefCounted
## mulberry32: the web build's random. Same seed, same numbers, so both builds can be compared.
const M := 0xFFFFFFFF
var a := 0

func _init(seed_value: int = -1) -> void:
	a = (seed_value if seed_value >= 0 else randi()) & M

func f() -> float:
	a = (a + 0x6D2B79F5) & M
	var t := a
	t = ((t ^ (t >> 15)) * (t | 1)) & M
	t = (t ^ ((t + (((t ^ (t >> 7)) * (t | 61)) & M)) & M)) & M
	return float((t ^ (t >> 14)) & M) / 4294967296.0

func pick(list: Array) -> Variant:
	return list[int(f() * list.size()) % list.size()]

static func hash_str(s: String) -> int:
	var h := 2166136261
	for i in s.length():
		h = ((h ^ s.unicode_at(i)) * 16777619) & M
	return h

static func jround(x: float) -> int:
	return int(floor(x + 0.5))
