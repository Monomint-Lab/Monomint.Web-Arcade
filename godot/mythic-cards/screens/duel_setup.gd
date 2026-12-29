extends Control
## Stage, the five you'll face, your five, and the collection to pick from.
var args := {}
var n := 1
var el := ""
var left := VBoxContainer.new()
var grid := GridContainer.new()
var filt := HBoxContainer.new()

func _ready() -> void:
	n = args.get("stage", mini(30, Game.s.stage + 1))
	var s: Dictionary = Game.s
	s.deck = s.deck.filter(func(id): return Album.has(s, id))
	if s.deck.is_empty() and Album.owned_count(s) >= 5: s.deck = Duel.best_deck(s)
	UI.top_bar(self, Game.t("보스 대결", "Boss battle"), func(): Game.go("hub"), [UI.button(Game.t("덱 코드", "Deck code"), _code)])
	left.add_theme_constant_override("separation", 14)
	UI.pin(left, 0, 0, 0.56, 1, 60, 118, -20, -40)
	add_child(left)
	var p := UI.panel(UI.LINE, UI.PANEL, 20)
	UI.pin(p, 0.56, 0, 1, 1, 10, 118, -48, -40)
	add_child(p)
	var v := UI.vbox(14)
	p.add_child(v)
	filt.add_theme_constant_override("separation", 8)
	v.add_child(filt)
	var sc := ScrollContainer.new()
	sc.size_flags_vertical = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.follow_focus = true
	v.add_child(sc)
	var m := MarginContainer.new()
	for k in ["left", "right", "top", "bottom"]: m.add_theme_constant_override("margin_" + k, 14)
	m.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.add_child(m)
	grid.columns = 5
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 20)
	m.add_child(grid)
	fill_left()
	fill_right()
	UI.tip("boss", Game.t("보스 대결", "Boss battle"), [Game.t("카드 5장을 챙겨 가요. 기운을 써서 최대 3명까지 소환해요. 기운은 턴마다 2씩 차고, 등급이 높을수록 더 들어요.", "Bring five cards. Spend energy to summon up to three. You gain 2 energy a turn; rarer cards cost more."), Game.t("소환한 캐릭터마다 공격이나 고유 스킬을 골라요. 보스는 다음에 뭘 할지 미리 보여 줘요. 힘을 모을 때는 막거나 먼저 잡으세요.", "Each summoned hero attacks or uses its skill. The boss shows its next move: when it charges, guard or finish it first."), Game.t("속성이 유리하면 피해가 1.5배예요. 물 → 불 → 영혼 → 땅 → 폭풍 → 물 순서로 이겨요.", "A good element match deals 1.5× damage: water → fire → spirit → earth → storm → water.")])

func back() -> void: Game.go("hub")

func _clear(c: Control) -> void:
	for q in c.get_children():
		c.remove_child(q)
		q.queue_free()

func _set_stage(k: int) -> void:
	n = clampi(k, 1, mini(30, Game.s.stage + 1))
	fill_left()

func fill_left() -> void:
	_clear(left)
	var s: Dictionary = Game.s
	var sg := Duel.stage(n)
	var head := UI.hbox(16)
	var pb := UI.button("", func(): _set_stage(n - 1), "", 64, 64)
	pb.add_child(UI._centered(Glyph.new("back", 28)))
	pb.disabled = n == 1
	var nb := UI.button("", func(): _set_stage(n + 1), "", 64, 64)
	nb.add_child(UI._centered(Glyph.new("next", 28)))
	nb.disabled = n >= mini(30, s.stage + 1)
	head.add_child(pb)
	var tt := UI.vbox(0)
	tt.add_child(UI.label(Game.t("스테이지 %d · %s", "Stage %d · %s") % [n, Game.nm(DB.region(sg.reg))] + (Game.t("  보스", "  Boss") if sg.boss else ""), 36, UI.TEXT, UI.display))
	var first: bool = n > s.stage
	tt.add_child(UI.label(Game.t("처음 이기면 %d코인", "First win: %d coins") % Duel.reward(n, true) if first else Game.t("이미 이긴 스테이지 · 다시 이기면 20코인", "Already cleared · 20 coins again"), 24, UI.GOLD if first else UI.DIM))
	head.add_child(tt)
	head.add_child(UI.grow())
	head.add_child(nb)
	left.add_child(head)
	var tr := HBoxContainer.new()
	tr.add_theme_constant_override("separation", 5)
	for i in 30:
		var d := Panel.new()
		d.custom_minimum_size = Vector2(0, 8)
		d.size_flags_horizontal = SIZE_EXPAND_FILL
		d.add_theme_stylebox_override("panel", UI.box(UI.TEXT if i + 1 == n else UI.GOLD if i < s.stage else Color(1, 1, 1, 0.14), Color.TRANSPARENT, 4, 0, 0))
		tr.add_child(d)
	left.add_child(tr)
	left.add_child(UI.label(Game.t("상대 보스", "The boss"), 24, UI.DIM, UI.bold))
	var st := Boss.stats(n)
	var foe := UI.hbox(24)
	foe.add_child(CardView.make(st.id, 190, {"plain": true, "stats": {"atk": st.atk, "hp": st.hp}, "disabled": true, "focus_mode": FOCUS_NONE}))
	var about := UI.vbox(10)
	about.alignment = BoxContainer.ALIGNMENT_CENTER
	var bc: Dictionary = DB.by_id[st.id]
	about.add_child(UI.label(Game.nm(bc), 40, UI.TEXT, UI.display))
	about.add_child(UI.label(Game.t("체력 %s · 공격 %d", "%s health · %d attack") % [Game.fmt(st.hp), st.atk], 28, UI.TEXT, UI.bold))
	about.add_child(UI.label(Game.t("속성 %s", "Element: %s") % Game.nm(DB.g.elements[bc.el]), 24, UI.el_color(bc.el), UI.bold))
	if Boss.SPECIAL.has(n):
		about.add_child(UI.para(Game.t("전해 오는 이야기: 머리를 베면 다시 자랐고, 헤라클레스는 벤 자리를 불로 지져 막았어요.", "The old tale: a cut head grew back, until Heracles seared the wounds with fire."), 24, UI.GOLD, 620))
	foe.add_child(about)
	left.add_child(foe)
	left.add_child(UI.grow())
	var mh := UI.hbox(16)
	mh.add_child(UI.label(Game.t("내 덱  %d / 5", "Your deck  %d / 5") % s.deck.size(), 24, UI.DIM, UI.bold))
	mh.add_child(UI.grow())
	mh.add_child(UI.label(Game.t("누르면 빠져요", "Press to remove"), 20, UI.DIM))
	left.add_child(mh)
	var row := UI.hbox(16)
	for i in 5:
		if i < s.deck.size():
			var id: String = s.deck[i]
			var u := Duel.unit(id, 1.0 + Album.set_tier(s, DB.by_id[id].reg) * 0.02)
			var c := CardView.make(id, 176, {"stats": {"atk": u.atk, "hp": u.hp}, "note": Game.t("기운 %d", "%d energy") % Boss.COST[DB.by_id[id].tier]})
			c.picked.connect(func(v: CardView): _toggle(v.id))
			row.add_child(c)
		else:
			var e := Panel.new()
			e.custom_minimum_size = Vector2(176, 246)
			e.add_theme_stylebox_override("panel", UI.box(Color(1, 1, 1, 0.03), Color(0.8, 0.66, 0.4, 0.35), 10, 2, 0))
			e.add_child(UI._centered(UI.label(str(i + 1), 40, Color(1, 1, 1, 0.25), UI.display)))
			row.add_child(e)
	left.add_child(row)
	left.add_child(UI.grow())
	var act := UI.hbox(16)
	if Album.owned_count(s) < 5:
		act.add_child(UI.label(Game.t("카드 5장이 있어야 해요", "You need five cards"), 26, UI.DIM))
		act.add_child(UI.button(Game.t("카드팩 열러 가기", "Go open packs"), func(): Game.go("packs"), "Primary", 320, 88))
	else:
		act.add_child(UI.button(Game.t("자동 편성", "Auto deck"), func():
			s.deck = Duel.best_deck(s)
			Game.save()
			fill_left()
			fill_right(), "", 220, 88))
		var go := UI.button(Game.t("대결 시작", "Start duel"), func(): Game.go("summon", {"stage": n}), "Primary", 420, 88)
		go.disabled = not Duel.valid(s, s.deck)
		go.size_flags_horizontal = SIZE_EXPAND_FILL
		act.add_child(go)
	left.add_child(act)

func fill_right() -> void:
	_clear(filt)
	_clear(grid)
	var s: Dictionary = Game.s
	for e in [""] + DB.g.elements.keys():
		var key: String = e
		var b := UI.button(Game.t("전체", "All") if e == "" else "", func():
			el = key
			fill_right(), "Primary" if el == e else "", 92, 60)
		if e != "":
			b.add_child(UI._centered(Glyph.new(e, 30, UI.el_color(e) if el != e else Color("#241503"))))
			b.tooltip_text = Game.nm(DB.g.elements[e])
		filt.add_child(b)
	var list := DB.all.filter(func(c): return Album.has(s, c.id) and (el == "" or c.el == el))
	list.sort_custom(func(a, b):
		var x: int = a.atk * 2 + a.hp
		var y: int = b.atk * 2 + b.hp
		return x > y if x != y else a.no < b.no)
	filt.add_child(UI.grow())
	filt.add_child(UI.label(Game.t("%d장", "%d cards") % list.size(), 22, UI.DIM))
	for c in list.slice(0, 80):
		var v := CardView.make(c.id, 132, {"chosen": s.deck.has(c.id)})
		v.picked.connect(func(q: CardView): _toggle(q.id))
		grid.add_child(v)

func _toggle(id: String) -> void:
	var s: Dictionary = Game.s
	if s.deck.has(id): s.deck.erase(id)
	elif s.deck.size() < 5: s.deck.append(id)
	else:
		UI.toast(Game.t("덱이 가득 찼어요. 먼저 한 장을 빼 주세요.", "The deck is full. Remove a card first."))
		return
	Sfx.play("deal")
	Game.save()
	fill_left()
	for v in grid.get_children():
		v.chosen = s.deck.has(v.id)
		v.queue_redraw()

func _code() -> void:
	var v := UI.sheet(Game.t("덱 코드 대결", "Deck code duel"), 900)
	var sh: Sheet = v.get_meta("sheet")
	v.add_child(UI.para(Game.t("내 덱을 코드로 보내고, 친구 코드를 넣으면 이 기기에서 그 덱과 겨뤄요. 연습 대결이라 코인과 스테이지는 그대로예요.", "Send your deck as a code, or enter a friend's to fight it here. Practice only: no coins, no stage progress."), 24, UI.DIM, 820))
	var mine := Duel.encode(Game.s, Game.s.deck)
	var a := UI.hbox(14)
	var ml := UI.label(mine if mine != "" else Game.t("덱 5장을 먼저 채워 주세요", "Fill your deck first"), 28, UI.MINT, UI.bold)
	ml.size_flags_horizontal = SIZE_EXPAND_FILL
	a.add_child(ml)
	var cp := UI.button(Game.t("복사", "Copy"), func():
		DisplayServer.clipboard_set(mine)
		UI.toast(Game.t("덱 코드를 복사했어요", "Deck code copied"), UI.MINT))
	cp.disabled = mine == ""
	a.add_child(cp)
	v.add_child(a)
	var h := UI.hbox(14)
	var ed := LineEdit.new()
	ed.placeholder_text = "MT1-…"
	ed.max_length = 64
	ed.custom_minimum_size = Vector2(0, 68)
	ed.size_flags_horizontal = SIZE_EXPAND_FILL
	h.add_child(ed)
	var msg := UI.label("", 24, UI.RED)
	var go := func():
		var ids := Duel.decode(ed.text)
		if ids.is_empty():
			msg.text = Game.t("코드가 맞지 않아요. 전체를 다시 복사해 주세요.", "That code doesn't work. Copy the whole code and try again.")
			return
		if mine == "": return
		sh.close()
		Game.go("duel", {"foe": ids})
	ed.text_submitted.connect(func(_t): go.call())
	var gb := UI.button(Game.t("이 덱과 대결", "Fight this deck"), go, "Primary")
	gb.disabled = mine == ""
	h.add_child(gb)
	v.add_child(h)
	v.add_child(msg)
