class_name Detail
extends Sheet
## A big card you can turn in the light, its story, and what to do with copies.
var ids: Array = []
var id := ""
var vp := SubViewport.new()
var pic := TextureRect.new()
var view: CardView
var side := VBoxContainer.new()
var turn := Vector2.ZERO
var want := Vector2.ZERO
var idle := 0.0
var changed := Callable()

static func open(card_id: String, list: Array = [], on_change := Callable()) -> void:
	var d := Detail.new()
	d.id = card_id
	d.ids = list if list.size() > 0 else [card_id]
	d.changed = on_change
	Game.main.add_sheet(d)

func _ready() -> void:
	super()
	vp.size = Vector2i(760, 1062)
	vp.transparent_bg = true
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(vp)
	pic.texture = vp.get_texture()
	pic.material = ShaderMaterial.new()
	pic.material.shader = load("res://shaders/tilt.gdshader")
	pic.material.set_shader_parameter("pad", 1.16)
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	UI.pin(pic, 0.30, 0.5, 0.30, 0.5, -365, -510, 365, 510)
	pic.mouse_filter = MOUSE_FILTER_STOP
	pic.gui_input.connect(func(e: InputEvent):
		if e is InputEventMouseMotion:
			want = ((e.position / pic.size) - Vector2(0.5, 0.5)) * Vector2(-0.62, 0.52)
			idle = 1.6)
	pic.mouse_exited.connect(func(): want = Vector2.ZERO)
	add_child(pic)
	var p := UI.panel(UI.LINE, Color(0.062, 0.056, 0.10, 0.97), 34)
	UI.pin(p, 0.53, 0.5, 0.53, 0.5, 0, -450, 760, 450)
	add_child(p)
	side.add_theme_constant_override("separation", 14)
	p.add_child(side)
	for x in [[-1, "back", 0.0, 24], [1, "next", 0.0, 24]]:
		if ids.size() < 2: break
		var step: int = x[0]
		var b := UI.button("", _step.bind(step), "", 72, 110)
		b.add_child(UI._centered(Glyph.new(x[1], 34)))
		if step < 0: UI.pin(b, 0.30, 0.5, 0.30, 0.5, -450, -55, -378, 55)
		else: UI.pin(b, 0.30, 0.5, 0.30, 0.5, 378, -55, 450, 55)
		add_child(b)
	fill()

func _step(k: int) -> void:
	id = ids[posmod(ids.find(id) + k, ids.size())]
	Sfx.play("flip")
	fill()

func _unhandled_input(e: InputEvent) -> void:
	for x in [["ui_page_up", -1], ["ui_page_down", 1]]:
		if e.is_action_pressed(x[0]) and Game.main.top_sheet() == self: _step(x[1])

func fill() -> void:
	var c: Dictionary = DB.by_id[id]
	var n: int = Game.s.owned.get(id, 0)
	if view: view.queue_free()
	view = CardView.make(id, 760, {"missing": n == 0, "hover_lift": false})
	view.focus_mode = FOCUS_NONE
	vp.add_child(view)
	var had := get_viewport().gui_get_focus_owner()
	var refocus := had != null and side.is_ancestor_of(had)
	for q in side.get_children():
		side.remove_child(q)
		q.queue_free()
	var head := UI.hbox()
	head.add_child(UI.label("%s · %s" % [Game.nm(DB.region(c.reg)), Game.t("완성 기념", "Keepsake") if c.keep else "No.%03d" % c.n], 24, UI.DIM))
	head.add_child(UI.grow())
	var x := UI.button("", close, "Plain", 56, 56)
	x.add_child(UI._centered(Glyph.new("x", 26)))
	head.add_child(x)
	side.add_child(head)
	side.add_child(UI.label(Game.nm(c) if n else Game.t("아직 없는 카드", "Not collected yet"), 50, UI.TEXT, UI.display))
	var tags := UI.hbox(22)
	tags.add_child(UI.label(UI.rarity(c.tier), 26, UI.RAR[c.tier], UI.bold))
	var el := UI.hbox(8)
	el.add_child(Glyph.new(c.el, 24, UI.el_color(c.el)))
	el.add_child(UI.label(Game.nm(DB.g.elements[c.el]), 26, UI.el_color(c.el), UI.bold))
	tags.add_child(el)
	if n: tags.add_child(UI.label(Game.t("%d장 보유", "%d owned") % n, 26, UI.DIM))
	side.add_child(tags)
	if n:
		var story := _story(c.dko, c.lko) if Game.ko() else _story(c.den, c.len)
		side.add_child(UI.para(story.strip_edges(), 26, UI.TEXT, 680))
		side.add_child(HSeparator.new())
		side.add_child(UI.label(c.sko if Game.ko() else c.sen, 30, UI.GOLD, UI.display))
		side.add_child(UI.para(Game.nm(DB.g.skills[c.skill]), 24, UI.TEXT, 680))
		side.add_child(UI.para(Game.t("족보 배틀: ", "Hand battle: ") + Game.nm(DB.g.effects[c.skill]), 24, UI.DIM, 680))
	else:
		side.add_child(UI.para(Game.t("팩에서 만나거나, 중복 카드를 조각으로 바꿔 직접 만들 수 있어요.", "Find it in a pack, or turn spare copies into shards and craft it."), 26, UI.TEXT, 680))
	side.add_child(UI.grow())
	if c.keep: return
	if n == 0:
		var cost := Album.craft_cost(id)
		var b := UI.button(Game.t("조각 %d개로 만들기", "Craft for %d shards") % cost, _craft, "Primary", 0, 80)
		b.disabled = Game.s.shards < cost
		side.add_child(b)
		side.add_child(UI.label(Game.t("가진 조각 %s개", "You have %s shards") % Game.fmt(Game.s.shards), 24, UI.DIM, null, HORIZONTAL_ALIGNMENT_CENTER))
	else:
		var next := 5 if n < 5 else 9 if n < 9 else 0
		side.add_child(UI.label(Game.t("%d장 모으면 %s 테두리 · 족보 배틀 점수도 올라요", "%d copies: %s frame · stronger in hand battles") % [next, Game.t("은빛", "silver") if next == 5 else Game.t("금빛", "gold")] if next else Game.t("금빛 테두리 완성", "Gold frame earned"), 22, UI.DIM))
		var row := UI.hbox(14)
		var spare := Album.dupes(Game.s, id)
		for k in [["sell", Game.t("1장 팔기 · 코인 %d", "Sell one · %d coins") % Album.sell_price(id)], ["shard", Game.t("1장 조각으로 · %d", "To shards · %d") % Album.SHARD_GET[c.tier]]]:
			var b := UI.button(k[1], _spare.bind(k[0]), "", 0, 72)
			b.size_flags_horizontal = SIZE_EXPAND_FILL
			b.disabled = spare == 0
			row.add_child(b)
		side.add_child(row)
	if refocus:
		for b in side.find_children("*", "Button", true, false):
			if not b.disabled:
				b.grab_focus()

## Some cards tell nearly the same thing in both texts: then the longer one is enough.
func _story(a: String, b: String) -> String:
	var hit := 0
	for i in b.length() - 1: hit += int(a.contains(b.substr(i, 2)))
	if b != "" and hit > (b.length() - 1) * (0.34 if Game.ko() else 0.62): return a if a.length() >= b.length() else b
	return a + " " + b

func _spare(kind: String) -> void:
	var c: Dictionary = DB.by_id[id]
	var go := func():
		if kind == "sell": Album.sell_one(Game.s, id)
		else: Album.shard_one(Game.s, id)
		Sfx.play("coin")
		_after()
	if c.tier > Album.HERO: UI.confirm(Game.t("%s 등급 카드예요. 중복 1장을 정말 바꿀까요?", "This is a %s card. Give up one spare copy?") % UI.rarity(c.tier), Game.t("바꾸기", "Yes"), go)
	else: go.call()

func _craft() -> void:
	var g := Album.craft(Game.s, id, Game.today())
	if g.is_empty(): return
	Sfx.play("rar%d" % DB.by_id[id].tier)
	_after()
	UI.burst(pic.global_position + pic.size / 2, UI.RAR[DB.by_id[id].tier], 60, 700)
	if g.completed: UI.toast(Game.t("모음집 완성! 500코인과 기념 카드를 받았어요", "Album complete! 500 coins and a keepsake"), UI.GOLD)

func _after() -> void:
	Game.save()
	fill()
	if changed.is_valid(): changed.call()

func _process(d: float) -> void:
	idle -= d
	var pad := Vector2(Input.get_joy_axis(0, JOY_AXIS_RIGHT_X), Input.get_joy_axis(0, JOY_AXIS_RIGHT_Y))
	if pad.length() > 0.2: want = Vector2(-pad.x, pad.y) * 0.32
	elif idle < 0 and not Game.opt.calm: want = Vector2(sin(Time.get_ticks_msec() * 0.0007), cos(Time.get_ticks_msec() * 0.0009) * 0.6) * 0.16
	if Game.opt.calm: want = Vector2.ZERO
	turn = turn.lerp(want, minf(1, d * 7))
	pic.material.set_shader_parameter("rot", turn)
	if view: view.set_tilt(turn * -3.0)
