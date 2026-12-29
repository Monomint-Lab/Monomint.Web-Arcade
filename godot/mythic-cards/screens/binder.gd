extends Control
## One region on one open spread: 40 cards, 20 a page.
var args := {}
var reg := ""
var tabs := VBoxContainer.new()
var pages := HBoxContainer.new()
var line := HBoxContainer.new()
var only := ""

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
	UI.pin(cc, 0, 0, 1, 1, 360, 112, -36, -116)
	add_child(cc)
	pages.add_theme_constant_override("separation", 10)
	cc.add_child(pages)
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
			reg = id
			s.region = id
			fill(), "Primary" if id == reg else "", 290, 80)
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
		var sb := UI.box(Color(0.095, 0.082, 0.13, 0.96), Color(0.80, 0.66, 0.40, 0.30), 16, 2, 16)
		sb.shadow_color = Color(0, 0, 0, 0.5)
		sb.shadow_size = 18
		p.add_theme_stylebox_override("panel", sb)
		var g := GridContainer.new()
		g.columns = 5
		g.add_theme_constant_override("h_separation", 10)
		g.add_theme_constant_override("v_separation", 12)
		p.add_child(g)
		pages.add_child(p)
		for i in 20:
			var c: Dictionary = list[pg * 20 + i]
			var n: int = s.owned.get(c.id, 0)
			var v := CardView.make(c.id, 137, {"missing": n == 0})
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

func _unhandled_input(e: InputEvent) -> void:
	if Game.main.top_sheet(): return
	var k := -1 if e.is_action_pressed("ui_page_up") else 1 if e.is_action_pressed("ui_page_down") else 0
	if k:
		reg = DB.reg_ids[posmod(DB.reg_ids.find(reg) + k, 10)]
		Sfx.play("flip")
		fill()
