extends Control
## A book with one open spread per region: 40 cards, 20 a page. Pages turn by bookmark, swipe or PageUp/Down.
var args := {}
var reg := ""
var tabs := VBoxContainer.new()
var pages := HBoxContainer.new()
var line := HBoxContainer.new()
var only := ""
var sheet_l: PanelContainer
var sheet_r: PanelContainer
var press_at := Vector2.INF
var leaf: PageTurn

func _ready() -> void:
	reg = args.get("reg", Game.s.region)
	UI.top_bar(self, Game.t("바인더", "Binder"), func(): Game.go("hub"))
	tabs.add_theme_constant_override("separation", 8)
	UI.pin(tabs, 0, 0, 0, 1, 48, 122, 338, -40)
	add_child(tabs)
	line.add_theme_constant_override("separation", 14)
	UI.pin(line, 0, 1, 1, 1, 372, -104, -48, -36)
	add_child(line)
	var cc := CenterContainer.new()
	UI.pin(cc, 0, 0, 1, 1, 356, 104, -32, -112)
	add_child(cc)
	var cover := PanelContainer.new()
	var leather := UI.box(Color("#3a1f2b"), Color("#b08a4a"), 22, 3, 12)
	leather.shadow_color = Color(0, 0, 0, 0.6)
	leather.shadow_size = 30
	cover.add_theme_stylebox_override("panel", leather)
	cc.add_child(cover)
	pages.add_theme_constant_override("separation", 0)
	cover.add_child(pages)
	fill()

func back() -> void: Game.go("hub")

func _clear(c: Control) -> void:
	for q in c.get_children():
		c.remove_child(q)
		q.queue_free()

func fill() -> void:
	var s: Dictionary = Game.s
	var f := get_viewport().gui_get_focus_owner()
	var on_tab := f != null and tabs.is_ancestor_of(f)
	_clear(tabs)
	_clear(pages)
	_clear(line)
	for r in DB.g.regions:
		var id: String = r.id
		var n := Album.owned_count(s, id)
		var b := UI.button("", func():
			turn(id), "Primary" if id == reg else "", 290, 80)
		b.size_flags_vertical = SIZE_EXPAND_FILL
		var dark := id == reg
		var h := UI.hbox(8)
		UI.pin(h, 0, 0, 1, 1, 20, 0, -18, 0)
		var nl := UI.label(Game.nm(r), 24, Color("#241503") if dark else UI.TEXT, UI.bold)
		nl.size_flags_horizontal = SIZE_EXPAND_FILL
		nl.clip_text = true
		h.add_child(nl)
		h.add_child(UI.label("%d" % n + ("  ★" if s.done.has(id) else ""), 22, Color("#4a3208") if dark else UI.MINT if n == 40 else UI.DIM, UI.bold))
		b.add_child(h)
		tabs.add_child(b)
		if dark and on_tab: b.grab_focus()
	var list: Array = DB.by_reg[reg]
	var ids := list.map(func(c): return c.id)
	for pg in 2:
		var p := PanelContainer.new()
		var sb := UI.box(Color("#e8dcc0"), Color("#c4ae82"), 6, 2, 14)
		sb.content_margin_left = 22
		sb.content_margin_right = 22
		p.add_theme_stylebox_override("panel", sb)
		var col := UI.vbox(6)
		var head := UI.label(Game.nm(DB.region(reg)) if pg == 0 else "%d / 10" % (DB.reg_ids.find(reg) + 1), 24, Color("#5a3d22"), UI.display, HORIZONTAL_ALIGNMENT_LEFT if pg == 0 else HORIZONTAL_ALIGNMENT_RIGHT)
		col.add_child(head)
		var g := GridContainer.new()
		g.columns = 5
		g.add_theme_constant_override("h_separation", 10)
		g.add_theme_constant_override("v_separation", 12)
		col.add_child(g)
		p.add_child(col)
		var fold := Control.new()      ## the pages dip into the spine
		fold.mouse_filter = MOUSE_FILTER_IGNORE
		var left := pg == 0
		fold.draw.connect(func():
			for i in 14:
				var x := fold.size.x + 22 - (i + 1) * 3.0 if left else -22 + i * 3.0
				fold.draw_rect(Rect2(x, -14, 3, fold.size.y + 28), Color(0.20, 0.12, 0.05, 0.30 * pow(1.0 - i / 14.0, 2))))
		p.add_child(fold)
		pages.add_child(p)
		if left: sheet_l = p
		else: sheet_r = p
		for i in 20:
			var c: Dictionary = list[pg * 20 + i]
			var n: int = s.owned.get(c.id, 0)
			var v := CardView.make(c.id, 130, {"missing": n == 0})
			if n > 1:
				v.badge = "×%d" % n
				v.badge_color = Color("#bfb4d8") if n < 5 else Color("#dfe9ff") if n < 9 else UI.GOLD
			if only == "dup" and n < 2 or only == "miss" and n > 0: v.dim = true
			v.picked.connect(func(q: CardView): Detail.open(q.id, ids, fill))
			g.add_child(v)
	var tier := Album.set_tier(s, reg)
	var own := Album.owned_count(s, reg)
	line.add_child(UI.label("%s  %d / 40" % [Game.nm(DB.region(reg)), own], 34, UI.TEXT, UI.display))
	var set_text := Game.t("세트 효과 대결 +%d%% · 칩 +%d%%", "Set bonus duel +%d%% · chips +%d%%") % [tier * 2, tier * 3] if tier else Game.t("10장부터 세트 효과", "Set bonus from 10 cards")
	if tier and tier < 4: set_text += Game.t("  (다음 %d장)", "  (next at %d)") % ((tier + 1) * 10)
	line.add_child(UI.label(set_text, 22, UI.GOLD if tier else UI.DIM))
	if s.done.has(reg): line.add_child(UI.button(Game.t("기념 카드", "Keepsake"), func(): Detail.open("k" + reg), "", 0, 64))
	line.add_child(UI.grow())
	for x in [["", Game.t("전체", "All")], ["dup", Game.t("중복", "Spares")], ["miss", Game.t("없는 카드", "Missing")]]:
		var k: String = x[0]
		line.add_child(UI.button(x[1], func():
			only = k
			fill(), "Primary" if only == k else "", 0, 64))
	var bulk := Album.bulk(s, reg)
	var b := UI.button(Game.t("중복 정리", "Clear spares"), _tidy, "", 0, 64)
	b.disabled = bulk.cards == 0
	line.add_child(b)

func _tidy() -> void:
	var o := Album.bulk(Game.s, reg)
	var v := UI.sheet(Game.t("중복 카드 %d장 정리", "Clear %d spare cards") % o.cards, 760)
	v.add_child(UI.para(Game.t("한 장씩은 남겨요. 전설·신화 중복은 건드리지 않아요. 같은 카드를 5장·9장 모으면 은빛·금빛 테두리가 되고 족보 배틀에서 강해지니 남겨 둘 카드가 있는지 먼저 보세요.", "One copy of each stays. Ultra Rare and Secret spares are never touched. Copies also level a card up (silver frame at 5, gold at 9), so check first if you're saving some."), 24, UI.DIM, 680))
	var h := UI.hbox(16)
	var sh: Sheet = v.get_meta("sheet")
	for x in [[false, Game.t("팔기 · 코인 %s", "Sell · %s coins") % Game.fmt(o.coins)], [true, Game.t("조각으로 · %s개", "Shards · %s") % Game.fmt(o.shards)]]:
		var to: bool = x[0]
		var b := UI.button(x[1], func():
			Album.clear_dupes(Game.s, reg, to)
			Game.save()
			Sfx.play("coin")
			sh.close()
			fill(), "", 0, 80)
		b.size_flags_horizontal = SIZE_EXPAND_FILL
		h.add_child(b)
	v.add_child(h)

## Picture of one page as it is on screen now.
func _snap(screen: Image, r: Rect2) -> Texture2D:
	var px := get_viewport().get_final_transform() * r
	return ImageTexture.create_from_image(screen.get_region(Rect2i(px).intersection(Rect2i(Vector2i.ZERO, screen.get_size()))))

func turn(id: String) -> void:
	if id == reg: return
	var fwd := DB.reg_ids.find(id) > DB.reg_ids.find(reg)
	var shot: Image = null
	if not Game.opt.calm and sheet_l and DisplayServer.get_name() != "headless":
		if is_instance_valid(leaf): leaf.free()
		shot = get_viewport().get_texture().get_image()
	var lr := sheet_l.get_global_rect()
	var rr := sheet_r.get_global_rect()
	var from := rr if fwd else lr
	var to := lr if fwd else rr
	var old_front: Texture2D = _snap(shot, from) if shot else null
	var old_still: Texture2D = _snap(shot, to) if shot else null
	reg = id
	Game.s.region = id
	fill()
	Sfx.play("flip")
	if shot == null: return
	leaf = PageTurn.new()
	leaf.front = old_front
	leaf.still = old_still
	leaf.leaf = from
	leaf.other = to
	leaf.spine = rr.position.x
	leaf.dir = 1.0 if fwd else -1.0
	Game.main.fx.add_child(leaf)

func _step(k: int) -> void: turn(DB.reg_ids[posmod(DB.reg_ids.find(reg) + k, 10)])

## A sideways swipe across the book turns the page.
func _input(e: InputEvent) -> void:
	if Game.main.top_sheet() or not e is InputEventMouseButton or e.button_index != MOUSE_BUTTON_LEFT: return
	var at: Vector2 = make_input_local(e).position
	if e.pressed: press_at = at if pages.get_global_rect().has_point(at) else Vector2.INF
	elif press_at != Vector2.INF:
		var d := at - press_at
		press_at = Vector2.INF
		if absf(d.x) > 110 and absf(d.x) > absf(d.y) * 1.5: _step.call_deferred(1 if d.x < 0 else -1)

func _unhandled_input(e: InputEvent) -> void:
	if Game.main.top_sheet(): return
	var k := -1 if e.is_action_pressed("ui_page_up") else 1 if e.is_action_pressed("ui_page_down") else 0
	if k: _step(k)
