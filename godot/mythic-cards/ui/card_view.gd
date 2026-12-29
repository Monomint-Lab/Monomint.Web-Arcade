class_name CardView
extends BaseButton
## One card, any size: shader for the card itself, text and marks drawn on top at real size.
signal picked(view: CardView)
var id := ""
var face_down := false
var missing := false
var plain := false            ## no copy marks (enemies, packs)
var stats := {}               ## duel numbers in place of the printed ones
var badge := ""               ## a word on the top edge (NEW, 중복 …)
var badge_color := UI.MINT
var note := ""                ## small line under the card
var chosen := false
var dim := false
var hover_lift := true
var tilt := Vector2.ZERO
var base := ColorRect.new()
var top := Control.new()
var rest := Vector2.ZERO
static var shader: Shader = load("res://shaders/card.gdshader")

static func make(card_id: String, w: float, opt := {}) -> CardView:
	var c := CardView.new()
	c.id = card_id
	c.custom_minimum_size = Vector2(w, roundf(w * 1.397))
	c.size = c.custom_minimum_size
	for k in opt: c.set(k, opt[k])
	return c

func _init() -> void:
	base.mouse_filter = MOUSE_FILTER_IGNORE
	top.mouse_filter = MOUSE_FILTER_IGNORE
	base.set_anchors_preset(PRESET_FULL_RECT)
	top.set_anchors_preset(PRESET_FULL_RECT)
	base.material = ShaderMaterial.new()
	base.material.shader = shader
	add_child(base)
	add_child(top)
	top.draw.connect(_draw_top)
	pressed.connect(func(): picked.emit(self))
	mouse_entered.connect(_hover.bind(true))
	mouse_exited.connect(_hover.bind(false))
	focus_entered.connect(_hover.bind(true))
	focus_exited.connect(_hover.bind(false))
	resized.connect(func():
		pivot_offset = size / 2
		queue_redraw()
		top.queue_redraw())

func _ready() -> void:
	pivot_offset = size / 2
	refresh()

func refresh() -> void:
	var c: Dictionary = DB.by_id.get(id, {})
	var m: ShaderMaterial = base.material
	m.set_shader_parameter("back", 1.0 if face_down else 0.0)
	m.set_shader_parameter("foil", 0.0 if Game.opt.calm else 1.0)
	m.set_shader_parameter("missing", 1.0 if missing else 0.0)
	if not c.is_empty():
		m.set_shader_parameter("tier", 0 if missing else c.tier)
		if not face_down: m.set_shader_parameter("art", Art.tex(id))
		var n: int = 0 if plain or c.keep or missing else Game.s.owned.get(id, 0)
		m.set_shader_parameter("gild", 2.0 if n >= 9 else 1.0 if n >= 5 else 0.0)
	base.modulate = Color(0.45, 0.43, 0.52) if dim else Color.WHITE
	top.modulate = Color(0.6, 0.58, 0.66) if dim else Color.WHITE
	queue_redraw()
	top.queue_redraw()

func set_tilt(v: Vector2) -> void:
	tilt = v
	base.material.set_shader_parameter("tilt", v)

func _hover(on: bool) -> void:
	if not hover_lift or disabled: return
	z_index = 5 if on else 0
	if on: Sfx.play("hover")
	create_tween().tween_property(self, "scale", Vector2.ONE * (1.07 if on else 1.0), 0.10)
	if not on: set_tilt(Vector2.ZERO)

func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseMotion and hover_lift and not face_down and not Game.opt.calm: set_tilt((e.position / size - Vector2(0.5, 0.5)) * 2.0)

func flip(to_down: bool, t := 0.26) -> Tween:
	var tw := create_tween()
	if Game.opt.calm: t = 0.02
	tw.tween_property(self, "scale:x", 0.02, t / 2).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_SINE)
	tw.tween_callback(func():
		face_down = to_down
		refresh())
	tw.tween_property(self, "scale:x", 1.0, t / 2).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_SINE)
	return tw

func _draw() -> void:
	var r := size.x * 0.055
	var sb := UI.box(Color(0, 0, 0, 0.35), Color.TRANSPARENT, int(r), 0, 0)
	sb.shadow_color = Color(0, 0, 0, 0.45)
	sb.shadow_size = int(size.x * 0.05)
	sb.shadow_offset = Vector2(0, size.x * 0.03)
	draw_style_box(sb, Rect2(Vector2.ZERO, size))
	if chosen or has_focus():
		var f := UI.box(Color.TRANSPARENT, UI.MINT if chosen else Color("#fff4d0"), int(r * 1.5), maxi(3, int(size.x * 0.022)), 0)
		f.draw_center = false
		f.set_expand_margin_all(size.x * 0.035)
		draw_style_box(f, Rect2(Vector2.ZERO, size))

func _text(ci: Control, font: Font, s: String, at: Vector2, width: float, fs: int, col: Color, align := HORIZONTAL_ALIGNMENT_CENTER, outline := 0) -> void:
	while fs > 7 and font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x > width: fs -= 1
	if outline: ci.draw_string_outline(font, at, s, align, width, fs, outline, Color(0.03, 0.02, 0.05, 0.9))
	ci.draw_string(font, at, s, align, width, fs, col)

func _draw_top() -> void:
	var w := size.x
	var h := size.y
	var c: Dictionary = DB.by_id.get(id, {})
	if not face_down and not c.is_empty():
		if missing:
			_text(top, UI.display, "%03d" % c.n if not c.keep else "★", Vector2(w * 0.1, h * 0.86), w * 0.8, int(w * 0.11), Color(0.62, 0.58, 0.72))
			Glyph.paint(top, "lock", Vector2(w / 2, h * 0.42), w * 0.10, Color(0.62, 0.58, 0.72, 0.7))
		else:
			var tc: Color = UI.RAR[c.tier]
			## element gem, top left
			var g := Vector2(w * 0.135, w * 0.135)
			top.draw_circle(g, w * 0.082, Color(0.04, 0.035, 0.065, 0.92), true, -1, true)
			top.draw_circle(g, w * 0.082, UI.el_color(c.el), false, maxf(1.0, w * 0.011), true)
			Glyph.paint(top, c.el, g, w * 0.050, UI.el_color(c.el))
			## rarity marks, top right: count and shape, not colour alone
			var n: int = [1, 1, 1, 2, 3, 1][c.tier]
			var mr := w * 0.032
			var box := Rect2(w * 0.93 - n * mr * 2.2 - mr, w * 0.135 - mr * 1.55, n * mr * 2.2 + mr, mr * 3.1)
			top.draw_style_box(UI.box(Color(0.04, 0.035, 0.065, 0.92), Color.TRANSPARENT, int(mr * 1.5), 0, 0), box)
			for i in n:
				var p := Vector2(box.position.x + mr * 1.6 + i * mr * 2.2, box.get_center().y)
				if c.tier == 0: top.draw_circle(p, mr * 0.75, tc, true, -1, true)
				elif c.tier == 1: top.draw_colored_polygon(Glyph.star(p, mr, 2, 0.98), tc)
				elif c.tier == 5: top.draw_colored_polygon(Glyph.star(p, mr * 1.25, 4, 0.38), tc)
				else: top.draw_colored_polygon(Glyph.star(p, mr), tc)
			_text(top, UI.display, Game.nm(c), Vector2(w * 0.07, h * 0.805), w * 0.86, int(w * 0.098), Color("#fff6e2") if c.tier < 3 else tc.lightened(0.25))
			if w >= 190: _text(top, UI.body, c.sko if Game.ko() else c.sen, Vector2(w * 0.08, h * 0.862), w * 0.84, int(w * 0.056), Color("#cfc5dd"))
			var fs := int(w * (0.098 if w >= 190 else 0.115))
			var y := h * (0.945 if w >= 190 else 0.925)
			var atk: int = stats.get("atk", c.atk)
			var hp: int = stats.get("hp", c.hp)
			Glyph.paint(top, "atk", Vector2(w * 0.145, y - fs * 0.36), fs * 0.40, Color("#ff9b78"))
			_text(top, UI.bold, str(atk), Vector2(w * 0.215, y), w * 0.28, fs, Color.WHITE, HORIZONTAL_ALIGNMENT_LEFT)
			var hw := UI.bold.get_string_size(str(hp), HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
			_text(top, UI.bold, str(hp), Vector2(w * 0.90 - hw, y), w * 0.4, fs, Color.WHITE if not stats.has("max") or stats.hp >= stats.max else Color("#ffb09c"), HORIZONTAL_ALIGNMENT_LEFT)
			Glyph.paint(top, "hp", Vector2(w * 0.90 - hw - fs * 0.60, y - fs * 0.36), fs * 0.40, UI.MINT)
	if badge != "":
		var fs2 := maxi(13, int(w * 0.085))
		var bw := UI.bold.get_string_size(badge, HORIZONTAL_ALIGNMENT_LEFT, -1, fs2).x + fs2 * 1.1
		var rc := Rect2((w - bw) / 2, -fs2 * 0.75, bw, fs2 * 1.5)
		top.draw_style_box(UI.box(badge_color, Color(0.03, 0.02, 0.05), int(fs2 * 0.75), 2, 0), rc)
		top.draw_string(UI.bold, Vector2(rc.position.x + fs2 * 0.55, rc.position.y + fs2 * 1.1), badge, HORIZONTAL_ALIGNMENT_LEFT, -1, fs2, Color("#0c1210"))
	if note != "": _text(top, UI.bold, note, Vector2(0, h + w * 0.13), w, maxi(15, int(w * 0.09)), UI.DIM)
