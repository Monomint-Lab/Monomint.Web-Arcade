class_name UI
extends RefCounted
## Colours, theme and small builders shared by every screen.
const INK := Color("#0a0912")
const PANEL := Color(0.075, 0.068, 0.12, 0.90)
const LINE := Color(0.80, 0.66, 0.40, 0.28)
const TEXT := Color("#f3ecdc")
const DIM := Color("#b9b0c8")
const GOLD := Color("#f0c878")
const MINT := Color("#6fe3b4")
const RED := Color("#ff8069")
const RAR := [Color("#cda382"), Color("#d5e0f2"), Color("#f2cf7d"), Color("#ff9a68"), Color("#ffe9a0"), Color("#cdb4ff")]
static var body: Font = load("res://fonts/body.ttf")
static var bold: Font = load("res://fonts/bold.ttf")
static var display: Font = load("res://fonts/display.ttf")

static func box(bg: Color, line := Color.TRANSPARENT, r := 14, w := 2, pad := 18) -> StyleBoxFlat:
	var b := StyleBoxFlat.new()
	b.bg_color = bg
	b.border_color = line
	b.set_border_width_all(w if line.a > 0 else 0)
	b.set_corner_radius_all(r)
	b.set_content_margin_all(pad)
	b.anti_aliasing_size = 0.8
	return b

static func make_theme() -> Theme:
	if display.fallbacks.is_empty(): display.fallbacks = [bold]
	var th := Theme.new()
	th.default_font = body
	th.default_font_size = 24
	th.set_color("font_color", "Label", TEXT)
	for k in ["", "Primary", "Danger", "Plain"]:
		var n: String = "Button" if k == "" else k
		if k != "": th.set_type_variation(n, "Button")
		var bg := Color(0.13, 0.115, 0.20, 0.92)
		var ln := Color(0.80, 0.66, 0.40, 0.45)
		var fg := TEXT
		if k == "Primary":
			bg = Color("#e6b659")
			ln = Color("#ffe7ad")
			fg = Color("#241503")
		elif k == "Danger":
			bg = Color(0.36, 0.10, 0.09, 0.95)
			ln = Color("#ff8069")
		elif k == "Plain":
			bg = Color(1, 1, 1, 0.0)
			ln = Color.TRANSPARENT
		var normal := box(bg, ln, 12, 2, 14)
		normal.content_margin_left = 26
		normal.content_margin_right = 26
		if k == "Primary":
			normal.shadow_color = Color(0.95, 0.70, 0.25, 0.25)
			normal.shadow_size = 14
		var hover: StyleBoxFlat = normal.duplicate()
		hover.bg_color = bg.lightened(0.12) if bg.a > 0 else Color(1, 1, 1, 0.07)
		var down: StyleBoxFlat = normal.duplicate()
		down.bg_color = bg.darkened(0.18)
		var off: StyleBoxFlat = normal.duplicate()
		off.bg_color = Color(0.12, 0.11, 0.16, 0.75)
		off.border_color = Color(1, 1, 1, 0.08)
		off.shadow_size = 0
		var foc := box(Color.TRANSPARENT, Color("#fff4d0"), 15, 3, 0)
		foc.draw_center = false
		foc.set_expand_margin_all(5)
		for x in [["normal", normal], ["hover", hover], ["pressed", down], ["hover_pressed", down], ["disabled", off], ["focus", foc]]: th.set_stylebox(x[0], n, x[1])
		for c in ["font_color", "font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]: th.set_color(c, n, fg)
		th.set_color("font_disabled_color", n, Color(0.70, 0.67, 0.76, 0.8))
		th.set_font("font", n, bold)
		th.set_font_size("font_size", n, 26)
	th.set_stylebox("panel", "PanelContainer", box(PANEL, LINE, 18, 2, 28))
	th.set_stylebox("panel", "TooltipPanel", box(Color(0.05, 0.045, 0.08, 0.97), LINE, 8, 2, 12))
	th.set_font_size("font_size", "TooltipLabel", 22)
	th.set_stylebox("background", "ProgressBar", box(Color(0, 0, 0, 0.5), Color(1, 1, 1, 0.08), 6, 1, 0))
	th.set_stylebox("fill", "ProgressBar", box(GOLD, Color.TRANSPARENT, 6, 0, 0))
	for k in ["VScrollBar", "HScrollBar"]:
		th.set_stylebox("scroll", k, box(Color(1, 1, 1, 0.05), Color.TRANSPARENT, 5, 0, 5))
		for q in ["grabber", "grabber_highlight", "grabber_pressed"]: th.set_stylebox(q, k, box(Color(0.8, 0.66, 0.4, 0.55), Color.TRANSPARENT, 5, 0, 5))
	th.set_stylebox("slider", "HSlider", box(Color(1, 1, 1, 0.12), Color.TRANSPARENT, 5, 0, 5))
	th.set_stylebox("grabber_area", "HSlider", box(GOLD, Color.TRANSPARENT, 5, 0, 5))
	th.set_stylebox("grabber_area_highlight", "HSlider", box(GOLD, Color.TRANSPARENT, 5, 0, 5))
	return th

static func label(text: String, size := 24, color := TEXT, font: Font = null, align := HORIZONTAL_ALIGNMENT_LEFT) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	if font: l.add_theme_font_override("font", font)
	l.horizontal_alignment = align
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l

static func para(text: String, size := 24, color := TEXT, width := 0.0) -> Label:
	var l := label(keep(text), size, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART if not Game.ko() else TextServer.AUTOWRAP_WORD
	l.vertical_alignment = VERTICAL_ALIGNMENT_TOP
	l.custom_minimum_size.x = width
	return l

## Korean may break a line between any two letters; a word joiner keeps each word whole.
static func keep(text: String) -> String:
	if not Game.ko(): return text
	var o := ""
	for i in text.length():
		o += text[i]
		if i + 1 < text.length() and text[i] > " " and text[i + 1] > " ": o += "\u2060"
	return o

static func button(text: String, fn: Callable, kind := "", width := 0.0, height := 68.0) -> Button:
	var b := Button.new()
	b.text = text
	b.theme_type_variation = kind
	b.custom_minimum_size = Vector2(width, height)
	if kind == "Primary": b.set_meta("primary", true)
	b.mouse_entered.connect(func(): if not b.disabled: Sfx.play("hover"))
	b.pressed.connect(func():
		Sfx.play("click")
		fn.call())
	return b

static func vbox(gap := 12) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", gap)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return v

static func hbox(gap := 12) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", gap)
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return h

static func grow() -> Control:
	var c := Control.new()
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return c

static func pin(c: Control, l: float, t: float, r: float, b: float, ol := 0.0, ot := 0.0, or_ := 0.0, ob := 0.0) -> Control:
	c.anchor_left = l
	c.anchor_top = t
	c.anchor_right = r
	c.anchor_bottom = b
	c.offset_left = ol
	c.offset_top = ot
	c.offset_right = or_
	c.offset_bottom = ob
	return c

static func panel(line := LINE, bg := PANEL, pad := 24) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", box(bg, line, 18, 2, pad))
	return p

## Coins and shards, drawn (no image files).
static func wallet() -> Control:
	var h := hbox(26)
	for x in [["coin", "coins"], ["shard", "shards"]]:
		var one := hbox(10)
		var ic := Glyph.new(x[0], 34)
		var l := label(Game.fmt(Game.s[x[1]]), 28, TEXT, bold)
		var key: String = x[1]
		var shown := [Game.s[key]]
		var upd := func():
			if not is_instance_valid(l) or not l.is_inside_tree(): return
			var to: int = Game.s[key]
			if to == shown[0]: return
			var tw := l.create_tween()
			tw.tween_method(func(v: float): l.text = Game.fmt(int(v)), float(shown[0]), float(to), 0.5)
			shown[0] = to
			l.modulate = Color(1.4, 1.3, 0.9)
			l.create_tween().tween_property(l, "modulate", Color.WHITE, 0.6)
		Game.wallet_changed.connect(upd)
		l.tree_exited.connect(func(): if Game.wallet_changed.is_connected(upd): Game.wallet_changed.disconnect(upd))
		one.add_child(ic)
		one.add_child(l)
		one.tooltip_text = Game.t("코인", "Coins") if x[0] == "coin" else Game.t("카드 조각 · 없는 카드를 만들어요", "Shards · craft missing cards")
		one.mouse_filter = Control.MOUSE_FILTER_STOP
		h.add_child(one)
	return h

## The bar on every screen but the hub: back, title, coins, settings.
static func top_bar(host: Control, title: String, back: Callable, extra: Array = []) -> HBoxContainer:
	var h := hbox(20)
	pin(h, 0, 0, 1, 0, 48, 26, -48, 94)
	var b := button("", back, "", 68, 68)
	b.add_child(_centered(Glyph.new("back", 30)))
	b.tooltip_text = Game.t("뒤로 (Esc)", "Back (Esc)")
	h.add_child(b)
	h.add_child(label(title, 40, TEXT, display))
	h.add_child(grow())
	for e in extra: h.add_child(e)
	h.add_child(wallet())
	h.add_child(gear())
	host.add_child(h)
	return h

static func gear() -> Button:
	var g := button("", settings, "", 68, 68)
	g.add_child(_centered(Glyph.new("gear", 32)))
	g.tooltip_text = Game.t("설정", "Settings")
	return g

static func _centered(c: Control) -> Control:
	pin(c, 0.5, 0.5, 0.5, 0.5, -c.custom_minimum_size.x / 2, -c.custom_minimum_size.y / 2, c.custom_minimum_size.x / 2, c.custom_minimum_size.y / 2)
	return c

## A dimmed sheet with a centred panel. Returns the VBox to fill; close() is on the sheet (meta "sheet" of the box).
static func sheet(title: String, width := 760.0, closable := true, on_close := Callable()) -> VBoxContainer:
	var sh := Sheet.new()
	sh.closable = closable
	sh.on_close = on_close
	var cc := CenterContainer.new()
	cc.set_anchors_preset(Control.PRESET_FULL_RECT)
	cc.mouse_filter = Control.MOUSE_FILTER_IGNORE
	sh.add_child(cc)
	var p := panel(LINE, Color(0.062, 0.056, 0.10, 0.985), 36)
	p.custom_minimum_size.x = width
	cc.add_child(p)
	var v := vbox(18)
	p.add_child(v)
	var head := hbox()
	head.add_child(label(title, 38, GOLD, display))
	head.add_child(grow())
	if closable:
		var x := button("", sh.close, "Plain", 60, 60)
		x.add_child(_centered(Glyph.new("x", 28)))
		head.add_child(x)
	v.add_child(head)
	v.set_meta("sheet", sh)
	Game.main.add_sheet(sh)
	return v

static func confirm(text: String, yes: String, fn: Callable, danger := false) -> void:
	var v := sheet(Game.t("확인", "Confirm"), 680)
	v.add_child(para(text, 28, TEXT, 600))
	var h := hbox(16)
	h.alignment = BoxContainer.ALIGNMENT_END
	var sh: Sheet = v.get_meta("sheet")
	h.add_child(button(Game.t("취소", "Cancel"), sh.close, "", 180))
	h.add_child(button(yes, func():
		sh.close()
		fn.call(), "Danger" if danger else "Primary", 220))
	v.add_child(h)

static func toast(text: String, color := TEXT) -> void:
	var p := panel(Color(color, 0.7), Color(0.05, 0.045, 0.08, 0.96), 18)
	p.add_child(label(text, 26, color, bold))
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	Game.main.fx.add_child(p)
	pin(p, 0.5, 0, 0.5, 0, 0, 110, 0, 110)
	p.grow_horizontal = Control.GROW_DIRECTION_BOTH
	var tw := p.create_tween()
	tw.tween_property(p, "modulate:a", 1.0, 0.15).from(0.0)
	tw.tween_interval(2.0)
	tw.tween_property(p, "modulate:a", 0.0, 0.3)
	tw.tween_callback(p.queue_free)

## Sparks, in global coordinates.
static func burst(at: Vector2, color: Color, n := 28, power := 420.0) -> void:
	if Game.opt.calm: return
	var c := CPUParticles2D.new()
	c.position = at
	c.amount = n
	c.one_shot = true
	c.explosiveness = 0.95
	c.lifetime = 0.9
	c.spread = 180
	c.gravity = Vector2(0, 420)
	c.initial_velocity_min = power * 0.3
	c.initial_velocity_max = power
	c.damping_min = 120
	c.damping_max = 260
	c.scale_amount_min = 3
	c.scale_amount_max = 9
	c.angle_max = 90
	var g := Gradient.new()
	g.set_color(0, color.lightened(0.5))
	g.set_color(1, Color(color, 0))
	c.color_ramp = g
	Game.main.fx.add_child(c)
	c.emitting = true
	c.get_tree().create_timer(1.4).timeout.connect(c.queue_free)

static func float_text(at: Vector2, text: String, color: Color, size := 64) -> void:
	var l := label(text, size, color, bold, HORIZONTAL_ALIGNMENT_CENTER)
	l.add_theme_color_override("font_outline_color", Color(0.03, 0.02, 0.05))
	l.add_theme_constant_override("outline_size", maxi(10, size / 4))
	Game.main.fx.add_child(l)
	l.reset_size()
	l.position = at - l.size / 2
	l.pivot_offset = l.size / 2
	var tw := l.create_tween()
	tw.tween_property(l, "scale", Vector2.ONE, 0.18).from(Vector2.ONE * (1.0 if Game.opt.calm else 1.9)).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
	tw.tween_interval(0.35)
	tw.tween_property(l, "position:y", l.position.y - 60, 0.45)
	tw.parallel().tween_property(l, "modulate:a", 0.0, 0.45)
	tw.tween_callback(l.queue_free)

static func shake(c: Control, power := 14.0) -> void:
	if Game.opt.calm: return
	var at := Vector2.ZERO
	var tw := c.create_tween()
	for i in 7: tw.tween_property(c, "position", at + Vector2(randf_range(-1, 1), randf_range(-1, 1)) * power * (1.0 - i / 7.0), 0.03)
	tw.tween_property(c, "position", at, 0.03)

static func rarity(t: int) -> String: return Game.nm(DB.g.rarities[t])
static func el_color(e: String) -> Color: return Color(DB.g.elements[e].color)

static func settings() -> void:
	if Game.main.top_sheet(): return
	var v := sheet(Game.t("설정", "Settings"), 820)
	var sh: Sheet = v.get_meta("sheet")
	var row := func(name: String, c: Control):
		var h := hbox(24)
		var l := label(name, 26)
		l.custom_minimum_size.x = 300
		h.add_child(l)
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h.add_child(c)
		v.add_child(h)
	var lg := hbox(12)
	for x in [["ko", "한국어"], ["en", "English"]]:
		var code: String = x[0]
		var b := button(x[1], func():
			Game.opt.lang = code
			Game.save()
			sh.close()
			Game.main.go(Game.main.screen_name if Game.main.screen_name in ["hub", "packs", "binder", "duel_setup", "goals", "road"] else "hub"), "Primary" if Game.opt.lang == code else "", 220)
		lg.add_child(b)
	row.call(Game.t("언어", "Language"), lg)
	for x in [["music", Game.t("음악", "Music")], ["sfx", Game.t("효과음", "Sounds")]]:
		var key: String = x[0]
		var sl := HSlider.new()
		sl.max_value = 1.0
		sl.step = 0.05
		sl.value = Game.opt[key]
		sl.custom_minimum_size.y = 56
		sl.value_changed.connect(func(val: float):
			Game.opt[key] = val
			Game.apply_options()
			if key == "sfx": Sfx.play("coin"))
		row.call(x[1], sl)
	var toggles := [["calm", Game.t("움직임 줄이기", "Reduce motion")]]
	if not OS.has_feature("mobile") and not OS.has_feature("web"): toggles.append(["full", Game.t("전체 화면 (F11)", "Fullscreen (F11)")])
	for x in toggles:
		var key: String = x[0]
		var b: Button = button(Game.t("켜짐", "On") if Game.opt[key] else Game.t("꺼짐", "Off"), func(): pass, "", 160)
		b.pressed.connect(func():
			Game.opt[key] = not Game.opt[key]
			b.text = Game.t("켜짐", "On") if Game.opt[key] else Game.t("꺼짐", "Off")
			Game.apply_options()
			Game.main.bg.material.set_shader_parameter("calm", 1.0 if Game.opt.calm else 0.0))
		row.call(x[1], b)
	sh.on_close = Game.save
	var foot := hbox(16)
	foot.add_child(button(Game.t("처음부터 다시", "Erase save"), func(): confirm(Game.t("앨범, 코인, 진행이 모두 지워져요. 되돌릴 수 없어요.", "Your album, coins and progress will be erased. This can't be undone."), Game.t("모두 지우기", "Erase all"), func():
		Game.s = Album.new_state()
		Game.run = {}
		Game.opt.tips = {}
		Game.save()
		DirAccess.remove_absolute(Game.SAVE + ".bak")
		Game.go("hub"), true), "Danger"))
	foot.add_child(grow())
	foot.add_child(label("v" + Game.VERSION + " · MonoMint", 20, DIM))
	if not OS.has_feature("web") and not OS.has_feature("ios"):
		foot.add_child(button(Game.t("게임 끝내기", "Quit game"), func():
			Game.save()
			Game.get_tree().quit()))
	v.add_child(foot)

## One short tip, shown once per save.
static func tip(key: String, title: String, lines: Array) -> void:
	if Game.opt.tips.has(key): return
	Game.opt.tips[key] = true
	Game.save()
	var v := sheet(title, 900)
	for i in lines.size():
		var h := hbox(20)
		h.add_child(label(str(i + 1), 34, GOLD, display))
		var p := para(lines[i], 26, TEXT, 760)
		h.add_child(p)
		v.add_child(h)
	var sh: Sheet = v.get_meta("sheet")
	var b := button(Game.t("알겠어요", "Got it"), sh.close, "Primary", 240)
	b.size_flags_horizontal = Control.SIZE_SHRINK_END
	v.add_child(b)
