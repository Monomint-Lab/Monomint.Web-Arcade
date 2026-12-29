extends Control
## Check-in, season path and thirty goals, all on one page.
var args := {}
var root := HBoxContainer.new()

func _ready() -> void:
	UI.top_bar(self, Game.t("목표와 보상", "Goals & rewards"), func(): Game.go("hub"))
	root.add_theme_constant_override("separation", 24)
	UI.pin(root, 0, 0, 1, 1, 48, 122, -48, -40)
	add_child(root)
	fill()

func back() -> void: Game.go("hub")

func fill() -> void:
	for q in root.get_children():
		root.remove_child(q)
		q.queue_free()
	var s: Dictionary = Game.s
	var d := Game.today()
	var left := UI.vbox(24)
	left.custom_minimum_size.x = 760
	root.add_child(left)
	## check-in
	var p := UI.panel()
	left.add_child(p)
	var v := UI.vbox(14)
	p.add_child(v)
	v.add_child(UI.label(Game.t("7일 출석", "7-day check-in"), 32, UI.GOLD, UI.display))
	var h := UI.hbox(10)
	for i in 7:
		var done: bool = i < s.att.n
		var now: bool = i == s.att.n and Album.can_attend(s, d)
		var c := UI.panel(UI.MINT if now else Color(1, 1, 1, 0.10), Color(0.13, 0.115, 0.20, 0.9) if not done else Color(0.09, 0.16, 0.14, 0.9), 8)
		c.size_flags_horizontal = SIZE_EXPAND_FILL
		c.custom_minimum_size.y = 104
		var q := UI.vbox(6)
		q.alignment = BoxContainer.ALIGNMENT_CENTER
		q.add_child(UI.label(Game.t("%d일", "Day %d") % (i + 1), 20, UI.DIM, null, HORIZONTAL_ALIGNMENT_CENTER))
		if done: q.add_child(Glyph.new("check", 30, UI.MINT))
		else: q.add_child(UI.label(str(Album.ATT_COINS[i]) if i < 6 else Game.t("황금 팩", "Gold pack"), 26 if i < 6 else 19, UI.GOLD, UI.bold, HORIZONTAL_ALIGNMENT_CENTER))
		c.add_child(q)
		h.add_child(c)
	v.add_child(h)
	var ab := UI.button(Game.t("오늘 출석 받기", "Claim today") if Album.can_attend(s, d) else Game.t("내일 다시 받을 수 있어요", "Come back tomorrow"), _attend, "Primary", 0, 72)
	ab.disabled = not Album.can_attend(s, d)
	v.add_child(ab)
	## season
	var se := Album.season(s, d)
	var sp := UI.panel()
	sp.size_flags_vertical = SIZE_EXPAND_FILL
	left.add_child(sp)
	var sv := UI.vbox(12)
	sp.add_child(sv)
	var sh := UI.hbox()
	sh.add_child(UI.label(Game.t("4주 시즌 길", "4-week season path"), 32, UI.GOLD, UI.display))
	sh.add_child(UI.grow())
	sh.add_child(UI.label(Game.t("%d일 남음 · 무료", "%d days left · free") % Album.season_left(d), 22, UI.DIM))
	sv.add_child(sh)
	var g := GridContainer.new()
	g.columns = 10
	g.add_theme_constant_override("h_separation", 8)
	g.add_theme_constant_override("v_separation", 8)
	var reached: int = se.stars / Album.SEASON_PER
	for i in range(1, 31):
		var w := Album.season_reward(i)
		var got: bool = i <= se.claimed
		var can: bool = not got and i <= reached
		var c := UI.panel(UI.MINT if can else Color(1, 1, 1, 0.08), Color(0.09, 0.16, 0.14, 0.9) if got else Color(0.13, 0.115, 0.20, 0.9), 4)
		c.custom_minimum_size = Vector2(63, 82)
		c.size_flags_horizontal = SIZE_EXPAND_FILL
		var q := UI.vbox(2)
		q.alignment = BoxContainer.ALIGNMENT_CENTER
		if got: q.add_child(Glyph.new("check", 26, UI.MINT))
		else:
			q.add_child(Glyph.new("coin" if w.has("coins") else "shard" if w.has("shards") else "star", 26, UI.GOLD))
			q.add_child(UI.label(str(w.get("coins", w.get("shards", Game.t("황금 팩", "Pack")))), 20 if not w.has("pack") else 15, UI.TEXT, UI.bold, HORIZONTAL_ALIGNMENT_CENTER))
		c.add_child(q)
		g.add_child(c)
	sv.add_child(g)
	sv.add_child(UI.para(Game.t("별 %d / 90 · 오늘 %d / 6. 팩 1개, 원정 전투 1개, 대결 승리 2개, 원정 완주 3개. 별 3개마다 한 칸 가요.", "Stars %d / 90 · today %d / 6. Pack 1, expedition battle 1, duel win 2, expedition cleared 3. Every 3 stars is one step.") % [se.stars, se.today if se.day == d else 0], 21, UI.DIM, 700))
	sv.add_child(UI.grow())
	var ready := Album.season_ready(s, d)
	var sb := UI.button(Game.t("모두 받기 (%d칸)", "Claim all (%d)") % ready if ready else Game.t("별을 더 모아 보세요", "Collect more stars"), _season, "Primary", 0, 72)
	sb.disabled = ready == 0
	sv.add_child(sb)
	## goals, ready ones first
	var gp := UI.panel(UI.LINE, UI.PANEL, 22)
	gp.size_flags_horizontal = SIZE_EXPAND_FILL
	root.add_child(gp)
	var gv := UI.vbox(14)
	gp.add_child(gv)
	var rd := Album.goals_ready(s)
	var gh := UI.hbox()
	gh.add_child(UI.label(Game.t("도감 목표  %d / %d", "Goals  %d / %d") % [s.ach.size(), DB.g.goals.size()], 32, UI.GOLD, UI.display))
	gh.add_child(UI.grow())
	var all := UI.button(Game.t("모두 받기 (%d)", "Claim all (%d)") % rd.size(), func(): _claim(rd), "Primary", 0, 64)
	all.disabled = rd.is_empty()
	gh.add_child(all)
	gv.add_child(gh)
	var sc := ScrollContainer.new()
	sc.size_flags_vertical = SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.follow_focus = true
	gv.add_child(sc)
	var list := UI.vbox(10)
	list.size_flags_horizontal = SIZE_EXPAND_FILL
	sc.add_child(list)
	var rows := DB.stable_sort(DB.g.goals, func(a, b): return _rank(a, rd) < _rank(b, rd))
	for x in rows:
		var have := Album.goal_have(s, x)
		var got: bool = s.ach.has(x.id)
		var can: bool = rd.has(x.id)
		var c := UI.panel(UI.GOLD if can else Color(1, 1, 1, 0.07), Color(0.13, 0.115, 0.20, 0.85), 12)
		var r := UI.hbox(18)
		c.add_child(r)
		r.add_child(Glyph.new("check" if got else "star", 34, UI.MINT if got else UI.GOLD if can else Color(1, 1, 1, 0.25)))
		var tx := UI.vbox(6)
		tx.size_flags_horizontal = SIZE_EXPAND_FILL
		tx.add_child(UI.label(Game.nm(x), 25, UI.DIM if got else UI.TEXT, UI.bold))
		if not got:
			var pb := ProgressBar.new()
			pb.max_value = x.need
			pb.value = have
			pb.show_percentage = false
			pb.custom_minimum_size.y = 10
			tx.add_child(pb)
		r.add_child(tx)
		if not got: r.add_child(UI.label("%d / %d" % [have, x.need], 22, UI.DIM))
		if can:
			var id: String = x.id
			r.add_child(UI.button(Game.t("받기 %d", "Claim %d") % x.coins, func(): _claim([id]), "Primary", 150, 60))
		else:
			var cl := UI.label(Game.t("받음", "Claimed") if got else str(x.coins), 24, UI.DIM if got else UI.GOLD, UI.bold, HORIZONTAL_ALIGNMENT_RIGHT)
			cl.custom_minimum_size.x = 90
			r.add_child(cl)
		list.add_child(c)

func _rank(x: Dictionary, rd: Array) -> int: return 0 if rd.has(x.id) else 2 if Game.s.ach.has(x.id) else 1

func _claim(ids: Array) -> void:
	var sum := 0
	for id in ids: sum += Album.claim_goal(Game.s, id, Game.today())
	if sum == 0: return
	Sfx.play("win" if ids.size() > 2 else "coin")
	UI.toast(Game.t("+%d코인", "+%d coins") % sum, UI.GOLD)
	Game.save()
	fill()

func _attend() -> void:
	var a := Album.attend(Game.s, Game.rng, Game.today())
	if a.is_empty(): return
	Game.stars(1)
	Game.save()
	Sfx.play("coin")
	fill()
	if a.coins: UI.toast(Game.t("출석 %d일째 · +%d코인", "Day %d · +%d coins") % [a.day, a.coins], UI.GOLD)
	else: _pack(a.pack)

func _season() -> void:
	var o := Album.claim_season(Game.s, Game.rng, Game.today())
	if o.is_empty(): return
	Game.save()
	Sfx.play("win")
	fill()
	UI.toast(Game.t("%d칸 · 코인 %d · 조각 %d", "%d steps · %d coins · %d shards") % [o.steps, o.coins, o.shards], UI.GOLD)
	if not o.pack.is_empty(): _pack(o.pack)

func _pack(p: Dictionary) -> void:
	Pull.show_pack(p)
