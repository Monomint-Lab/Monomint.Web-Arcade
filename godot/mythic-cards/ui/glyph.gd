class_name Glyph
extends Control
## Small drawn icons, so the build needs no picture files.
var kind := ""
var col := UI.TEXT

func _init(k := "", s := 32.0, c := UI.TEXT) -> void:
	kind = k
	col = c
	custom_minimum_size = Vector2(s, s)
	size = Vector2(s, s)
	mouse_filter = MOUSE_FILTER_IGNORE
	size_flags_vertical = SIZE_SHRINK_CENTER
	size_flags_horizontal = SIZE_SHRINK_CENTER

func _draw() -> void: paint(self, kind, size / 2, minf(size.x, size.y) / 2, col)

static func star(c: Vector2, r: float, n := 5, inner := 0.45) -> PackedVector2Array:
	var p := PackedVector2Array()
	for i in n * 2: p.append(c + Vector2.from_angle(-PI / 2 + i * PI / n) * (r if i % 2 == 0 else r * inner))
	return p

static func paint(ci: CanvasItem, k: String, c: Vector2, r: float, col: Color) -> void:
	var w := r * 0.18
	var L := func(a: Vector2, b: Vector2): ci.draw_line(c + a * r, c + b * r, col, w, true)
	var P := func(a: Array): ci.draw_colored_polygon(PackedVector2Array(a.map(func(v): return c + v * r)), col)
	var PL := func(a: Array): ci.draw_polyline(PackedVector2Array(a.map(func(v): return c + v * r)), col, w, true)
	var V := func(x: float, y: float): return Vector2(x, y)
	match k:
		"coin":
			ci.draw_circle(c, r * 0.95, Color("#8a5a16"), true, -1, true)
			ci.draw_circle(c, r * 0.84, Color("#f2c661"), true, -1, true)
			ci.draw_circle(c, r * 0.62, Color("#c98f2f"), false, r * 0.1, true)
			ci.draw_colored_polygon(star(c, r * 0.45, 4, 0.35), Color("#fff0c0"))
		"shard":
			var a := [V.call(0, -0.95), V.call(0.6, -0.2), V.call(0, 0.95), V.call(-0.6, -0.2)].map(func(v): return c + v * r)
			ci.draw_colored_polygon(PackedVector2Array(a), Color("#8f7bf0"))
			ci.draw_colored_polygon(PackedVector2Array([a[0], a[1], c + V.call(0, -0.05) * r]), Color("#cfc2ff"))
			ci.draw_colored_polygon(PackedVector2Array([a[3], c + V.call(0, -0.05) * r, a[2]]), Color("#6a55c8"))
		"back": PL.call([V.call(0.3, -0.75), V.call(-0.45, 0), V.call(0.3, 0.75)])
		"next": PL.call([V.call(-0.3, -0.75), V.call(0.45, 0), V.call(-0.3, 0.75)])
		"x":
			L.call(V.call(-0.7, -0.7), V.call(0.7, 0.7))
			L.call(V.call(0.7, -0.7), V.call(-0.7, 0.7))
		"gear":
			for i in 8: L.call(Vector2.from_angle(i * PI / 4) * 0.62, Vector2.from_angle(i * PI / 4) * 0.98)
			ci.draw_circle(c, r * 0.56, col, false, w * 1.3, true)
		"fight", "boss", "atk":
			if k == "boss":
				P.call([V.call(-0.9, 0.7), V.call(-1, -0.5), V.call(-0.45, 0), V.call(0, -0.85), V.call(0.45, 0), V.call(1, -0.5), V.call(0.9, 0.7)])
			elif k == "atk":
				P.call([V.call(0.95, -0.95), V.call(0.85, -0.45), V.call(-0.2, 0.55), V.call(-0.55, 0.2), V.call(0.45, -0.85)])
				L.call(V.call(-0.75, 0.05), V.call(-0.05, 0.75))
				L.call(V.call(-0.4, 0.4), V.call(-0.85, 0.85))
			else:
				for s in [1.0, -1.0]:
					L.call(V.call(-0.8 * s, -0.85), V.call(0.55 * s, 0.5))
					L.call(V.call(0.75 * s, 0.2), V.call(0.25 * s, 0.7))
					L.call(V.call(0.5 * s, 0.45), V.call(0.85 * s, 0.85))
		"hp":
			var pts := PackedVector2Array()
			for i in 30:
				var t := i / 30.0 * TAU
				pts.append(c + Vector2(16 * pow(sin(t), 3), -(13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t))) / 17.0 * r)
			ci.draw_colored_polygon(pts, col)
		"event":
			ci.draw_arc(c + V.call(0, -0.4) * r, r * 0.42, PI, TAU + PI * 0.5, 20, col, w * 1.2, true)
			L.call(V.call(0, 0.02), V.call(0, 0.35))
			ci.draw_circle(c + V.call(0, 0.75) * r, w * 0.8, col, true, -1, true)
		"shop":
			P.call([V.call(-0.75, -0.2), V.call(0.75, -0.2), V.call(0.9, 0.9), V.call(-0.9, 0.9)])
			ci.draw_arc(c + V.call(0, -0.2) * r, r * 0.42, PI, TAU, 16, col, w, true)
		"spring":
			P.call([V.call(0, -0.95), V.call(0.5, 0), V.call(0.55, 0.4), V.call(0.3, 0.8), V.call(0, 0.92), V.call(-0.3, 0.8), V.call(-0.55, 0.4), V.call(-0.5, 0)])
		"star": ci.draw_colored_polygon(star(c, r), col)
		"check": PL.call([V.call(-0.7, 0.05), V.call(-0.2, 0.55), V.call(0.75, -0.55)])
		"lock":
			P.call([V.call(-0.6, -0.1), V.call(0.6, -0.1), V.call(0.6, 0.85), V.call(-0.6, 0.85)])
			ci.draw_arc(c + V.call(0, -0.15) * r, r * 0.4, PI, TAU, 16, col, w, true)
		"up": P.call([V.call(0, -0.7), V.call(0.8, 0.6), V.call(-0.8, 0.6)])
		"down": P.call([V.call(0, 0.7), V.call(-0.8, -0.6), V.call(0.8, -0.6)])
		"water": P.call([V.call(0, -0.95), V.call(0.45, -0.1), V.call(0.58, 0.35), V.call(0.35, 0.78), V.call(0, 0.92), V.call(-0.35, 0.78), V.call(-0.58, 0.35), V.call(-0.45, -0.1)])
		"fire": P.call([V.call(0.05, -1), V.call(0.3, -0.45), V.call(0.62, -0.2), V.call(0.68, 0.35), V.call(0.4, 0.82), V.call(0, 0.95), V.call(-0.42, 0.82), V.call(-0.68, 0.3), V.call(-0.5, -0.2), V.call(-0.25, 0.02), V.call(-0.15, -0.5)])
		"spirit":
			ci.draw_arc(c, r * 0.72, -PI * 0.3, PI * 1.35, 28, col, w * 1.7, true)
			ci.draw_circle(c, r * 0.28, col, true, -1, true)
		"earth":
			P.call([V.call(-0.95, 0.75), V.call(-0.25, -0.65), V.call(0.1, -0.05), V.call(0.35, -0.4), V.call(0.95, 0.75)])
		"storm": P.call([V.call(0.2, -0.95), V.call(-0.6, 0.15), V.call(-0.08, 0.15), V.call(-0.25, 0.95), V.call(0.6, -0.2), V.call(0.08, -0.2)])
