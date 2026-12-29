class_name PackView
extends BaseButton
## A foil booster of one region. torn() plays the opening.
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

func tear() -> Tween:
	body.material.set_shader_parameter("torn", 1.0)
	strip.visible = true
	Sfx.play("tear")
	var tw := create_tween()
	var t := 0.05 if Game.opt.calm else 0.45
	tw.tween_property(strip, "position", Vector2(size.x * 0.7, -size.y * 0.35), t).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	tw.parallel().tween_property(strip, "rotation", 0.7, t)
	tw.parallel().tween_property(strip, "modulate:a", 0.0, t)
	return tw
