class_name Fx
extends Node2D
## Drawn, additive battle and pack effects. One node per effect; it frees itself.
var kind := ""
var col := Color.WHITE
var t := 0.0
var life := 0.5
var from := Vector2.ZERO
var to := Vector2.ZERO
var power := 1.0
var el := ""
var bits: Array = []

static func _add(k: String, c: Color, dur: float) -> Fx:
	var f := Fx.new()
	f.kind = k
	f.col = c
	f.life = dur
	var m := CanvasItemMaterial.new()
	m.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	f.material = m
	Game.main.fx.add_child(f)
	return f

static func flash(c: Color, strength := 0.45, dur := 0.25) -> void:
	if Game.opt.calm: return
	_add("flash", c, dur).power = strength

static func rays(at: Vector2, c: Color, size := 700.0, dur := 0.9) -> void:
	if Game.opt.calm: return
	var f := _add("rays", c, dur)
	f.to = at
	f.power = size

## A bolt of the element flying from one card to the other.
static func bolt(a: Vector2, b: Vector2, element: String, c: Color, dur := 0.2) -> void:
	if Game.opt.calm: return
	var f := _add("bolt", c, dur + 0.12)
	f.from = a
	f.to = b
	f.el = element
	f.power = dur

static func impact(at: Vector2, element: String, c: Color, size := 1.0) -> void:
	if Game.opt.calm: return
	var f := _add("impact", c, 0.55)
	f.to = at
	f.el = element
	f.power = size
	for i in int(26 * size):
		var a := randf() * TAU
		f.bits.append([Vector2.from_angle(a), randf_range(160, 620) * size, randf_range(10, 30) * size])

static func rise(at: Vector2, c: Color) -> void:
	if Game.opt.calm: return
	var f := _add("rise", c, 0.9)
	f.to = at
	for i in 22: f.bits.append([Vector2(randf_range(-170, 170), randf_range(-60, 220)), randf_range(120, 320), randf_range(9, 22)])

static func guard(at: Vector2, c: Color) -> void:
	if Game.opt.calm: return
	_add("guard", c, 0.7).to = at

func _process(d: float) -> void:
	t += d
	queue_redraw()
	if t >= life: queue_free()

func _glow(p: Vector2, r: float, c: Color, a: float) -> void:
	for i in 4: draw_circle(p, r * (1.0 - i * 0.22), Color(c, a * (0.16 + i * 0.12)), true, -1, true)

func _mark(p: Vector2, r: float, c: Color) -> void:
	match el:
		"fire": draw_colored_polygon(PackedVector2Array([p + Vector2(0, -r * 1.7), p + Vector2(r * 0.8, 0), p + Vector2(0, r * 0.8), p + Vector2(-r * 0.8, 0)]), c)
		"water": draw_circle(p, r * 0.75, c, false, maxf(2.0, r * 0.22), true)
		"storm": draw_polyline(PackedVector2Array([p + Vector2(-r, -r), p + Vector2(r * 0.1, -r * 0.2), p + Vector2(-r * 0.2, r * 0.2), p + Vector2(r, r)]), c, maxf(2.0, r * 0.28), true)
		"earth": draw_rect(Rect2(p - Vector2.ONE * r * 0.65, Vector2.ONE * r * 1.3), c)
		_: draw_colored_polygon(Glyph.star(p, r * 1.2, 4, 0.3), c)

func _draw() -> void:
	var k := clampf(t / life, 0, 1)
	var fade := 1.0 - k
	match kind:
		"flash":
			draw_rect(Rect2(Vector2(-200, -200), get_viewport_rect().size + Vector2(400, 400)), Color(col, power * fade * fade))
		"rays":
			var r := power * minf(1.0, k * 4.0)
			var a := minf(1.0, fade * 1.6) * 0.34
			for i in 18:
				var d := i * TAU / 18 + t * 0.5
				var w := 0.07 + 0.04 * (i % 3)
				draw_polygon(PackedVector2Array([to, to + Vector2.from_angle(d - w) * r, to + Vector2.from_angle(d + w) * r]),
					PackedColorArray([Color(col, a), Color(col, 0), Color(col, 0)]))
			_glow(to, r * 0.28, col, a)
		"bolt":
			var q := clampf(t / power, 0, 1)
			var head := from.lerp(to, q * q)
			var side := (to - from).orthogonal().normalized()
			for i in 14:
				var s := q * q - i * 0.035
				if s < 0: break
				var p := from.lerp(to, s) + side * sin(s * 22.0 + i) * (26.0 if el in ["storm", "fire"] else 12.0)
				var rr := 30.0 * (1.0 - i / 14.0)
				_glow(p, rr, col, 0.55 * (1.0 if t < power else fade * 2))
				if i % 2 == 0: _mark(p, rr * 0.45, Color(col.lightened(0.5), 0.8 if t < power else 0.0))
			if t < power:
				_glow(head, 70, col, 0.8)
				_mark(head, 30, Color.WHITE)
		"impact":
			var out := 1.0 - pow(fade, 3)
			_glow(to, 190 * power * (0.4 + out), col, fade * fade)
			draw_circle(to, 300 * power * out, Color(col.lightened(0.3), fade), false, 16 * fade + 1, true)
			draw_circle(to, 190 * power * out, Color(1, 1, 1, fade * 0.7), false, 8 * fade + 1, true)
			if t < 0.22:
				var s := t / 0.22
				for a in [-0.7, 0.55]:
					var dir := Vector2.from_angle(a)
					var n := dir.orthogonal() * 22 * (1.0 - s) * power
					var l := 330.0 * power * minf(1.0, s * 2.2)
					draw_colored_polygon(PackedVector2Array([to - dir * l, to + n, to + dir * l, to - n]), Color(1, 0.97, 0.9, 1.0 - s * 0.6))
			for b in bits:
				var p: Vector2 = to + b[0] * b[1] * (1.0 - pow(fade, 2)) * 0.62 + Vector2(0, 240 * k * k)
				_mark(p, b[2] * fade, Color(col.lightened(0.35), fade))
		"rise":
			_glow(to + Vector2(0, 60), 220, col, 0.45 * sin(k * PI))
			for b in bits:
				var p: Vector2 = to + b[0] - Vector2(0, b[1] * k)
				var r: float = b[2] * sin(k * PI)
				draw_line(p + Vector2(-r, 0), p + Vector2(r, 0), Color(col, fade), r * 0.45)
				draw_line(p + Vector2(0, -r), p + Vector2(0, r), Color(col, fade), r * 0.45)
		"guard":
			var r := 210.0 + 30.0 * minf(1.0, k * 5.0)
			var pts := PackedVector2Array()
			for i in 7: pts.append(to + Vector2.from_angle(i * TAU / 6 + PI / 2) * r)
			draw_colored_polygon(pts.slice(0, 6), Color(col, 0.20 * fade))
			draw_polyline(pts, Color(col.lightened(0.4), fade), 7, true)

## A band across the table with the card's face and the skill's name.
static func cut_in(cd: Dictionary, left := true) -> void:
	if Game.opt.calm: return
	var w: float = Game.main.get_viewport_rect().size.x
	var band := ColorRect.new()
	band.color = Color(UI.el_color(cd.el).darkened(0.68), 0.95)
	band.mouse_filter = Control.MOUSE_FILTER_IGNORE
	band.size = Vector2(w + 200, 230)
	band.position = Vector2(-w - 200 if left else w, Game.main.get_viewport_rect().size.y * 0.30)
	band.rotation = -0.04
	for y in [0.0, 222.0]:
		var edge := ColorRect.new()
		edge.color = UI.el_color(cd.el).lightened(0.3)
		edge.position.y = y
		edge.size = Vector2(w + 200, 8)
		band.add_child(edge)
	var face := CardView.make(cd.id, 230, {"plain": true, "hover_lift": false, "focus_mode": Control.FOCUS_NONE})
	face.mouse_filter = Control.MOUSE_FILTER_IGNORE
	face.position = Vector2(w * (0.14 if left else 0.74), -48)
	face.rotation = -0.09 if left else 0.09
	band.add_child(face)
	var name := UI.label(cd.sko if Game.ko() else cd.sen, 96, Color("#fff6e2"), UI.display, HORIZONTAL_ALIGNMENT_CENTER)
	name.add_theme_color_override("font_outline_color", Color(0.03, 0.02, 0.05))
	name.add_theme_constant_override("outline_size", 18)
	name.position = Vector2(w * (0.30 if left else 0.16), 48)
	name.size = Vector2(w * 0.54, 130)
	band.add_child(name)
	Game.main.fx.add_child(band)
	var k := 0.45 if Game.opt.x2 else 1.0
	var tw := band.create_tween()
	tw.tween_property(band, "position:x", -100.0, 0.2 * k).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	tw.tween_interval(0.5 * k)
	tw.tween_property(band, "position:x", w if left else -w - 200.0, 0.18 * k).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_CUBIC)
	tw.tween_callback(band.queue_free)
