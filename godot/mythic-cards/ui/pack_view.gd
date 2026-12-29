class_name PackView
extends BaseButton
## A foil booster of one region. torn() plays the opening.
signal opened
var peel := 0.0
var swipeable := false          ## set for the pack being opened
var from_x := -1.0
var from_right := false
var done := false
var ticks := 0
var reg := ""
var gold := false
var body := ColorRect.new()
var strip := ColorRect.new()
var top := Control.new()
static var shader: Shader = load("res://shaders/pack.gdshader")

static func make(region: String, w: float, is_gold := false) -> PackView:
	var p := PackView.new()
	p.reg = region
	p.gold = is_gold
	p.custom_minimum_size = Vector2(w, roundf(w * 1.52))
	p.size = p.custom_minimum_size
	return p

func _init() -> void:
	for r in [body, strip]:
		r.material = ShaderMaterial.new()
		r.material.shader = shader
	strip.material.set_shader_parameter("strip", 1.0)
	strip.visible = false
	for r in [body, strip, top]:
		r.mouse_filter = MOUSE_FILTER_IGNORE
		r.set_anchors_preset(PRESET_FULL_RECT)
		add_child(r)
	top.draw.connect(_text)
	resized.connect(func(): pivot_offset = size / 2)

func _ready() -> void:
	pivot_offset = size / 2
	refresh()

func refresh() -> void:
	var boss: Dictionary = DB.by_reg[reg][-1]
	for r in [body, strip]:
		r.material.set_shader_parameter("art", Art.tex(boss.id))
		r.material.set_shader_parameter("gold", 1.0 if gold else 0.0)
		r.material.set_shader_parameter("calm", 1.0 if Game.opt.calm else 0.0)
		var e := UI.el_color(boss.el)
		r.material.set_shader_parameter("el", Vector3(e.r, e.g, e.b))
	top.queue_redraw()
	queue_redraw()

func _text() -> void:
	var w := size.x
	var h := size.y
	if swipeable and peel <= 0.0:          ## where to drag
		for i in 14:
			var x := w * (0.07 + i * 0.064)
			top.draw_line(Vector2(x, h * CUT), Vector2(x + w * 0.034, h * CUT), Color(1, 0.93, 0.7, 0.95), 4)
	var name := Game.nm(DB.region(reg))
	var fs := int(w * 0.13)
	while UI.display.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > w * 0.84: fs -= 1
	top.draw_string(UI.display, Vector2(0, h * 0.835), name, HORIZONTAL_ALIGNMENT_CENTER, w, fs, Color("#fff3d6"))
	top.draw_string(UI.bold, Vector2(0, h * 0.885), Game.t("황금 팩 · 카드 5장", "Golden · 5 cards") if gold else Game.t("신화 카드 5장", "5 mythic cards"), HORIZONTAL_ALIGNMENT_CENTER, w, int(w * 0.062), UI.GOLD)

func _draw() -> void:
	if has_focus():
		var f := UI.box(Color.TRANSPARENT, Color("#fff4d0"), 14, 4, 0)
		f.draw_center = false
		f.set_expand_margin_all(8)
		draw_style_box(f, Rect2(Vector2.ZERO, size))

const CUT := 0.115

## How far the foil is torn, 0..1. The torn flap lifts from the tear point.
func set_peel(v: float) -> void:
	peel = clampf(v, 0, 1)
	for r in [body, strip]:
		r.material.set_shader_parameter("peel", peel)
		r.material.set_shader_parameter("from_right", 1.0 if from_right else 0.0)
	strip.visible = peel > 0.0
	strip.pivot_offset = Vector2((1.0 - peel if from_right else peel) * size.x, CUT * size.y)
	strip.rotation = (-1.0 if from_right else 1.0) * 0.24 * minf(1.0, peel * 2.5)
	queue_redraw()
	top.queue_redraw()

func _tear_point() -> Vector2:
	return get_global_transform() * Vector2((1.0 - peel if from_right else peel) * size.x, CUT * size.y)

func _gui_input(e: InputEvent) -> void:
	if not swipeable or done: return
	if e is InputEventMouseButton and e.button_index == MOUSE_BUTTON_LEFT:
		if e.pressed:
			from_x = e.position.x
			from_right = e.position.x > size.x / 2
		elif from_x >= 0:
			from_x = -1.0
			if peel >= 0.55: finish()
			else:
				create_tween().tween_method(set_peel, peel, 0.0, 0.2)
		accept_event()
	elif e is InputEventMouseMotion and from_x >= 0:
		var d: float = (from_x - e.position.x if from_right else e.position.x - from_x) / (size.x * 0.85)
		set_peel(d)
		if int(peel * 12) > ticks:
			ticks = int(peel * 12)
			Sfx.play("deal", 1.4 + peel)
			UI.burst(_tear_point(), Color("#ffe2a0"), 9, 300)
		if peel >= 1.0: finish()
		accept_event()

## Tears the rest of the way (also what Enter and the pad button do).
func finish() -> void:
	if done: return
	done = true
	from_x = -1.0
	Sfx.play("tear")
	var tw := create_tween()
	tw.tween_method(func(v: float):
		set_peel(v)
		if int(v * 10) > ticks:
			ticks = int(v * 10)
			UI.burst(_tear_point(), Color("#ffe2a0"), 10, 340), peel, 1.0, 0.02 if Game.opt.calm else 0.08 + 0.3 * (1.0 - peel))
	tw.tween_callback(func(): opened.emit())

func tear() -> Tween:
	body.material.set_shader_parameter("torn", 1.0)
	set_peel(1.0)
	var tw := create_tween()
	var t := 0.05 if Game.opt.calm else 0.45
	tw.tween_property(strip, "position", Vector2(size.x * 0.7, -size.y * 0.35), t).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	tw.parallel().tween_property(strip, "rotation", 0.7, t)
	tw.parallel().tween_property(strip, "modulate:a", 0.0, t)
	return tw
