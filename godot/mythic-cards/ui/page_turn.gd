class_name PageTurn
extends Control
## A leaf swinging over the spine of the book: its front is a picture of the old page, its back is paper.
var front: Texture2D
var still: Texture2D           ## the other old page, which stays until the leaf lands on it
var leaf := Rect2()            ## the page it lifts from
var other := Rect2()           ## the page it lands on
var spine := 0.0
var dir := 1.0                 ## 1 = turning forward (right to left)
var p := 0.0

func _ready() -> void:
	mouse_filter = MOUSE_FILTER_IGNORE
	var tw := create_tween()
	tw.tween_method(func(x: float):
		p = x
		queue_redraw(), 0.0, 1.0, 0.62).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	tw.tween_property(self, "modulate:a", 0.0, 0.18)
	tw.tween_callback(queue_free)

func _draw() -> void:
	if p < 0.999 and still: draw_texture_rect(still, other, false)
	const N := 24
	var a := p * PI
	var w := leaf.size.x
	var x := spine
	var lift := 0.0
	var shade_w := w * absf(cos(a)) * 0.35 * sin(a)
	draw_rect(Rect2(spine - (shade_w if cos(a) < 0 else 0.0) * dir, leaf.position.y, shade_w * dir, leaf.size.y).abs(), Color(0, 0, 0, 0.28))
	for i in N:
		var bend := clampf(a - sin(a) * 0.75 * float(i) / N, 0.0, PI)
		var nx := x + dir * w / N * cos(bend)
		var nl := lift + w / N * sin(bend) * 0.16
		var top := leaf.position.y
		var bot := leaf.end.y
		var quad := PackedVector2Array([Vector2(x, top - lift), Vector2(nx, top - nl), Vector2(nx, bot + nl), Vector2(x, bot + lift)])
		if absf(nx - x) > 0.4:
			var lit := 1.0 - 0.45 * sin(bend)
			if cos(bend) >= 0 and front:
				var u0 := float(i) / N
				var u1 := float(i + 1) / N
				if dir < 0:
					u0 = 1.0 - u0
					u1 = 1.0 - u1
				var c := Color(lit, lit, lit)
				draw_polygon(quad, PackedColorArray([c, c, c, c]), PackedVector2Array([Vector2(u0, 0), Vector2(u1, 0), Vector2(u1, 1), Vector2(u0, 1)]), front)
			else:
				draw_colored_polygon(quad, Color("#e8dcc0") * Color(lit, lit, lit))
		x = nx
		lift = nl
	draw_line(Vector2(x, leaf.position.y - lift), Vector2(x, leaf.end.y + lift), Color(1, 0.96, 0.85, 0.8 * sin(a)), 3, true)
