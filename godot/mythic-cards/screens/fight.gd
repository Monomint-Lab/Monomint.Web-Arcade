extends Control
## 족보 배틀: choose up to five cards, watch chips × mult build up, hit the foe.
var args := {}
var rd: Dictionary
var picked: Array = []          ## indexes in rd.hand
var order: Array = []           ## how the hand is shown: indexes in rd.hand
var sort := "tier"
var busy := true
var hand := Control.new()
var play_row := Control.new()
var foe: CardView
var bar := Control.new()
var hp_a := 1.0
var hp_b := 1.0
var hp_l: Label
var name_l: Label
var note_l: Label
var chips_l: Label
var mult_l: Label
var total_l: Label
var play_b: Button
var swap_b: Button
var best_b: Button
var sort_b: Button
var plays_l: Label
var swaps_l: Label

func _ready() -> void:
	rd = args.round
	var f: Dictionary = DB.by_id[rd.foe]
	Game.main.tint(UI.el_color(f.el).darkened(0.25))
	var h := UI.hbox(16)
	UI.pin(h, 0, 0, 1, 0, 48, 26, -48, 94)
	var q := UI.button("", back, "", 68, 68)
	q.add_child(UI._centered(Glyph.new("back", 30)))
	h.add_child(q)
	h.add_child(UI.label(Game.t("보스 전투", "Boss battle") if rd.boss else Game.t("%d번째 구간", "Stretch %d") % (Game.run.row + 1), 34, UI.TEXT, UI.display))
	h.add_child(UI.grow())
	h.add_child(UI.button(Game.t("족보 보기", "Hands"), _hands))
	add_child(h)
	## foe, left
	var fp := UI.panel(UI.LINE, UI.PANEL, 22)
	UI.pin(fp, 0, 0, 0, 0, 48, 116, 700, 620)
	add_child(fp)
	var fh := UI.hbox(26)
	fp.add_child(fh)
	foe = CardView.make(rd.foe, 300, {"plain": true, "hover_lift": false, "focus_mode": FOCUS_NONE, "size_flags_vertical": SIZE_SHRINK_CENTER})
	fh.add_child(foe)
	var fv := UI.vbox(12)
	fv.size_flags_horizontal = SIZE_EXPAND_FILL
	fh.add_child(fv)
	fv.add_child(UI.label(Game.nm(f), 36, UI.TEXT, UI.display))
	var el := UI.hbox(10)
	el.add_child(Glyph.new(f.el, 26, UI.el_color(f.el)))
	el.add_child(UI.label(Game.nm(DB.g.elements[f.el]), 26, UI.el_color(f.el), UI.bold))
	fv.add_child(el)
	bar.custom_minimum_size = Vector2(0, 26)
	bar.draw.connect(func():
		bar.draw_style_box(UI.box(Color(0, 0, 0, 0.65), Color(1, 1, 1, 0.18), 13, 2, 0), Rect2(Vector2.ZERO, bar.size))
		for x in [[hp_b, Color("#ffd9a0")], [hp_a, UI.RED]]:
			if x[0] > 0.01: bar.draw_style_box(UI.box(x[1], Color.TRANSPARENT, 10, 0, 0), Rect2(4, 4, maxf(18, (bar.size.x - 8) * x[0]), bar.size.y - 8)))
	fv.add_child(bar)
	hp_l = UI.label("", 26, UI.TEXT, UI.bold)
	fv.add_child(hp_l)
	var weak := ""
	for e in DB.g.elements:
		if DB.g.elements[e].beats == f.el: weak = e
	var wk := UI.hbox(8)
	wk.add_child(UI.label(Game.t("약점", "Weak to"), 22, UI.DIM))
	wk.add_child(Glyph.new(weak, 24, UI.el_color(weak)))
	wk.add_child(UI.label(Game.t("%s ×1.5", "%s ×1.5") % Game.nm(DB.g.elements[weak]), 22, UI.el_color(weak), UI.bold))
	fv.add_child(wk)
	if rd.rule != "":
		for k in DB.g.rules:
			if DB.g.rules[k].id == rd.rule: fv.add_child(UI.para(Game.t("보스 규칙: ", "Boss rule: ") + Game.nm(DB.g.rules[k]), 24, UI.RED, 250))
	fv.add_child(UI.grow())
	var cnt := UI.hbox(26)
	plays_l = UI.label("", 30, UI.TEXT, UI.bold)
	swaps_l = UI.label("", 30, UI.TEXT, UI.bold)
	cnt.add_child(plays_l)
	cnt.add_child(swaps_l)
	fv.add_child(cnt)
	## score, middle and right
	var sp := UI.vbox(10)
	UI.pin(sp, 0, 0, 1, 0, 730, 116, -48, 330)
	add_child(sp)
	name_l = UI.label("", 48, UI.GOLD, UI.display, HORIZONTAL_ALIGNMENT_CENTER)
	sp.add_child(name_l)
	var ch := UI.hbox(18)
	ch.alignment = BoxContainer.ALIGNMENT_CENTER
	chips_l = _score_box(ch, Color("#2f6fb5"), Game.t("칩", "Chips"))
	ch.add_child(UI.label("×", 48, UI.DIM, UI.bold))
	mult_l = _score_box(ch, Color("#b5402f"), Game.t("배수", "Mult"))
	ch.add_child(UI.label("=", 48, UI.DIM, UI.bold))
	total_l = UI.label("0", 68, UI.TEXT, UI.bold)
	total_l.custom_minimum_size.x = 260
	ch.add_child(total_l)
	sp.add_child(ch)
	note_l = UI.label("", 24, UI.DIM, null, HORIZONTAL_ALIGNMENT_CENTER)
	sp.add_child(note_l)
	UI.pin(play_row, 0, 0, 1, 0, 730, 350, -48, 620)
	play_row.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(play_row)
	var rel := Relics.row(Game.run.relics, 1)
	rel.name = "Relics"
	UI.pin(rel, 0, 0, 1, 0, 780, 400, -80, 610)
	rel.visible = Game.run.relics.size() > 0
	add_child(rel)
	## hand and buttons, bottom
	UI.pin(hand, 0, 1, 1, 1, 48, -440, -400, -30)
	hand.mouse_filter = MOUSE_FILTER_IGNORE
	hand.resized.connect(func(): if not busy: _layout(false))
	add_child(hand)
	var bv := UI.vbox(12)
	UI.pin(bv, 1, 1, 1, 1, -370, -412, -48, -40)
	bv.alignment = BoxContainer.ALIGNMENT_END
	add_child(bv)
	best_b = UI.button(Game.t("추천 패", "Suggest"), _best, "", 0, 64)
	sort_b = UI.button("", _sort, "", 0, 64)
	swap_b = UI.button("", _swap, "", 0, 80)
	play_b = UI.button("", _play, "Primary", 0, 112)
	for b in [sort_b, best_b, swap_b, play_b]: bv.add_child(b)
	_hp_text(rd.hp)
	_sorted()
	_deal()
	_state()
	if rd.boss: await _boss_in()
	busy = false
	_state()
	UI.tip("fight", Game.t("족보 배틀", "Hand battle"), [Game.t("손패에서 1~5장을 골라 내면 족보가 만들어져요. 칩 × 배수만큼 상대 체력이 깎여요.", "Play 1–5 cards to make a hand. The foe loses chips × mult health."), Game.t("같은 등급·같은 속성·같은 지역을 모으면 더 센 족보가 돼요. 모르겠으면 「추천 패」를 눌러요.", "Match rarity, element or region for stronger hands. Not sure? Press Suggest."), Game.t("「빌림」 카드는 아직 없는 카드라 칩이 절반이에요. 카드를 모을수록 손패가 강해져요.", "Lent cards are ones you don't own yet, worth half chips. Collecting makes your hands stronger.")])

func back() -> void:
	if busy: return
	UI.confirm(Game.t("지도로 돌아갈까요? 이 전투는 다음에 처음부터 다시 해요.", "Go back? This battle starts over when you return."), Game.t("나가기", "Leave"), func():
		Game.save()
		Game.go("hub"))

func _score_box(host: Control, c: Color, title: String) -> Label:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", UI.box(c.darkened(0.25), c.lightened(0.25), 14, 2, 10))
	p.custom_minimum_size = Vector2(190, 96)
	var v := UI.vbox(0)
	v.alignment = BoxContainer.ALIGNMENT_CENTER
	var l := UI.label("0", 46, Color.WHITE, UI.bold, HORIZONTAL_ALIGNMENT_CENTER)
	v.add_child(l)
	v.add_child(UI.label(title, 18, Color(1, 1, 1, 0.85), null, HORIZONTAL_ALIGNMENT_CENTER))
	p.add_child(v)
	host.add_child(p)
	return l

func _wait(t: float) -> void: await get_tree().create_timer(t * (0.5 if Game.opt.x2 else 1.0)).timeout

func _boss_in() -> void:
	Sfx.play("charge")
	UI.float_text(get_viewport_rect().size / 2 + Vector2(200, -120), Game.t("보스 등장!", "The boss appears!"), UI.RED, 96)
	UI.shake(self, 16)
	await _wait(1.1)

func _hp_text(v: int) -> void:
	hp_l.text = "%s / %s" % [Game.fmt(v), Game.fmt(rd.maxHp)]

func _sorted() -> void:
	order = range(rd.hand.size())
	var key := func(i: int) -> Array:
		var c: Dictionary = DB.by_id[rd.hand[i].id]
		var t: int = -c.tier
		if sort == "el": return [DB.g.elements.keys().find(c.el), t, c.no]
		if sort == "reg": return [DB.reg_ids.find(c.reg), t, c.no]
		return [t, DB.g.elements.keys().find(c.el), c.no]
	order.sort_custom(func(a, b): return key.call(a) < key.call(b))
	sort_b.text = Game.t("정렬: ", "Sort: ") + {"tier": Game.t("등급", "rarity"), "el": Game.t("속성", "element"), "reg": Game.t("지역", "region")}[sort]

func _deal() -> void:
	for q in hand.get_children():
		hand.remove_child(q)
		q.queue_free()
	var f: Dictionary = DB.by_id[rd.foe]
	for i in order:
		var x: Dictionary = rd.hand[i]
		var c: Dictionary = DB.by_id[x.id]
		var v := CardView.make(x.id, 196, {"hover_lift": false})
		v.set_meta("i", i)
		var m := DB.matchup(c.el, f.el)
		var lv := Hand.level(Game.s, x.id)
		v.note = Game.t("빌림", "Lent") if x.lent else "Lv %d" % (lv + 1) if lv else ""
		if m != 1.0:
			v.badge = "▲ ×1.5" if m > 1 else "▼ ×0.7"
			v.badge_color = UI.MINT if m > 1 else Color("#ff9a86")
		v.picked.connect(_tap)
		v.mouse_entered.connect(func():
			v.z_index = 5
			Sfx.play("hover"))
		v.mouse_exited.connect(func(): v.z_index = 0)
		hand.add_child(v)
	_layout(true)

func _layout(fresh: bool) -> void:
	var n := hand.get_child_count()
	if n == 0: return
	var w := 196.0
	var gap := minf(w + 8, (hand.size.x - w) / maxf(1, n - 1))
	var x0 := (hand.size.x - (gap * (n - 1) + w)) / 2
	for k in n:
		var v: CardView = hand.get_child(k)
		var a := k - (n - 1) / 2.0
		var on := picked.has(v.get_meta("i"))
		var to := Vector2(x0 + gap * k, 92 + absf(a) * absf(a) * 1.6 - (46 if on else 0))
		v.chosen = on
		v.queue_redraw()
		if Game.opt.calm:
			v.position = to
			continue
		var tw := v.create_tween().set_parallel().set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
		if fresh:
			v.position = Vector2(hand.size.x + 260, 220)
			tw.tween_property(v, "position", to, 0.32).set_delay(k * 0.035)
		else: tw.tween_property(v, "position", to, 0.14)
		tw.tween_property(v, "rotation", a * 0.012, 0.2)

func _tap(v: CardView) -> void:
	if busy: return
	var i: int = v.get_meta("i")
	if picked.has(i): picked.erase(i)
	elif picked.size() < Hand.MAX_PLAY: picked.append(i)
	else:
		UI.toast(Game.t("한 번에 5장까지 낼 수 있어요", "Up to five cards at once"))
		return
	Sfx.play("deal", 1.0 + picked.size() * 0.05)
	_layout(false)
	_state()

func _state() -> void:
	plays_l.text = Game.t("내기 %d", "Plays %d") % rd.plays
	swaps_l.text = Game.t("교체 %d", "Swaps %d") % rd.swaps
	play_b.text = Game.t("내기", "Play")
	swap_b.text = Game.t("고른 카드 교체", "Swap chosen")
	play_b.disabled = busy or picked.is_empty()
	swap_b.disabled = busy or picked.is_empty() or rd.swaps < 1
	best_b.disabled = busy
	sort_b.disabled = busy
	if busy: return
	hp_b = rd.hp / float(rd.maxHp)
	if picked.is_empty():
		name_l.text = Game.t("카드를 1~5장 골라요", "Choose 1–5 cards")
		chips_l.text = "0"
		mult_l.text = "0"
		total_l.text = "0"
		note_l.text = ""
	else:
		var r := Hand.score(Game.s, rd, picked.map(func(i): return rd.hand[i]))
		var x := Hand.info(r.hand)
		name_l.text = Game.nm(x)
		chips_l.text = Game.fmt(r.chips)
		mult_l.text = str(r.mult).trim_suffix(".0")
		total_l.text = Game.fmt(r.total)
		note_l.text = Game.t("이 패로 쓰러뜨려요!", "This hand wins the battle!") if r.total >= rd.hp else (x.kd if Game.ko() else x.ed)
		note_l.add_theme_color_override("font_color", UI.MINT if r.total >= rd.hp else UI.DIM)
		hp_b = maxf(0, (rd.hp - r.total) / float(rd.maxHp))
	## the pale part of the bar is what this hand would take
	var keep := hp_b
	hp_a = keep
	hp_b = rd.hp / float(rd.maxHp)
	bar.queue_redraw()

func _best() -> void:
	picked = Hand.best(Game.s, rd)
	Sfx.play("buff")
	_layout(false)
	_state()

func _sort() -> void:
	sort = {"tier": "el", "el": "reg", "reg": "tier"}[sort]
	_sorted()
	for k in order.size():
		for v in hand.get_children():
			if v.get_meta("i") == order[k]: hand.move_child(v, k)
	_layout(false)

func _swap() -> void:
	if busy or not Hand.swap(rd, picked): return
	picked = []
	Sfx.play("flip")
	_sorted()
	_deal()
	_state()

func _play() -> void:
	if busy or picked.is_empty(): return
	busy = true
	var hp0: int = rd.hp
	var views := {}
	for v in hand.get_children():
		if picked.has(v.get_meta("i")): views[v.id] = v
	var res := Hand.play(Game.s, rd, picked)
	picked = []
	_state()
	$Relics.visible = false
	hp_a = hp0 / float(rd.maxHp)
	hp_b = hp_a
	bar.queue_redraw()
	name_l.text = Game.nm(Hand.info(res.hand))
	note_l.text = ""
	var chips := 0
	var mult := float(res.base)
	var adds := 0
	var times := 1.0
	chips_l.text = "0"
	mult_l.text = str(res.base)
	total_l.text = ""
	## the played cards step up to the middle, scoring ones bright
	var k := 0
	for id in views:
		var v: CardView = views[id]
		var at := v.global_position
		hand.remove_child(v)
		play_row.add_child(v)
		v.global_position = at
		v.badge = ""
		v.note = ""
		v.chosen = false
		v.dim = not res.cards.has(id)
		v.refresh()
		var to := Vector2((play_row.size.x - (views.size() * 206 - 10)) / 2 + k * 206, 0)
		var tw := v.create_tween().set_parallel().set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
		tw.tween_property(v, "position", to, 0.02 if Game.opt.calm else 0.3)
		tw.tween_property(v, "rotation", 0.0, 0.2)
		k += 1
	Sfx.play("flip")
	await _wait(0.42)
	var step := 0
	for s in res.steps:
		if not is_inside_tree(): return
		chips += s.chips
		adds += s.mult
		times *= s.times
		chips_l.text = Game.fmt(chips)
		mult_l.text = str(snappedf((mult + adds) * times, 0.1)).trim_suffix(".0")
		var at := Vector2(play_row.global_position.x + play_row.size.x / 2, play_row.global_position.y + 40)
		if s.kind != "relic":
			var v: CardView = views[s.id]
			at = v.global_position + Vector2(v.size.x / 2, -4)
			if not Game.opt.calm: v.create_tween().tween_property(v, "scale", Vector2.ONE, 0.22).from(Vector2.ONE * 1.12).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
		else: note_l.text = Game.nm(DB.g.relics[s.id])
		if s.chips:
			UI.float_text(at, "+%d" % s.chips, Color("#8fc4ff"), 44)
			_pop(chips_l)
		if s.mult or s.times != 1.0:
			UI.float_text(at + Vector2(0, 50 if s.chips else 0), "+%d" % s.mult if s.times == 1.0 else "×%s" % str(s.times).trim_suffix(".0"), Color("#ff9a86"), 48)
			_pop(mult_l)
		Sfx.play("mult" if s.mult or s.times != 1.0 else "chip", 1.0 + minf(step, 12) * 0.06)
		step += 1
		await _wait(maxf(0.12, 0.27 - step * 0.012))
	total_l.text = Game.fmt(res.total)
	_pop(total_l)
	var share: float = res.total / float(rd.maxHp)
	Sfx.play("crit" if share > 0.3 else "hit")
	UI.float_text(foe.global_position + foe.size / 2, Game.fmt(res.total), UI.GOLD if share > 0.3 else Color.WHITE, 112 if share > 0.3 else 84)
	var hit_el: String = DB.by_id[res.cards[0]].el
	Fx.impact(foe.global_position + foe.size / 2, hit_el, UI.el_color(hit_el).lightened(0.25), 0.9 + minf(share, 1) * 0.8)
	Fx.flash(UI.el_color(hit_el).lightened(0.5), 0.12 + minf(share, 1) * 0.2)
	UI.burst(foe.global_position + foe.size / 2, UI.GOLD, 24 + int(minf(share, 1) * 50), 500 + minf(share, 1) * 500)
	if share > 0.3: UI.shake(self, 10 + minf(share, 1) * 14)
	if not Game.opt.calm:
		foe.modulate = Color(2.2, 1.7, 1.6)
		foe.create_tween().tween_property(foe, "modulate", Color.WHITE, 0.3)
	hp_a = rd.hp / float(rd.maxHp)
	_hp_text(rd.hp)
	bar.queue_redraw()
	await _wait(0.45)
	create_tween().tween_method(func(x: float):
		hp_b = x
		bar.queue_redraw(), hp_b, hp_a, 0.3)
	await _wait(0.45)
	if not is_inside_tree(): return
	for v in play_row.get_children():
		var tw: Tween = v.create_tween()
		tw.tween_property(v, "modulate:a", 0.0, 0.2)
		tw.tween_callback(v.queue_free)
	if rd.over != "":
		_end()
		return
	$Relics.visible = Game.run.relics.size() > 0
	_sorted()
	_deal()
	busy = false
	_state()

func _pop(l: Control) -> void:
	if Game.opt.calm: return
	l.pivot_offset = l.size / 2
	l.create_tween().tween_property(l, "scale", Vector2.ONE, 0.2).from(Vector2.ONE * 1.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

func _end() -> void:
	var win: bool = rd.over == "win"
	if win and not Game.opt.calm:
		Sfx.play("ko")
		foe.create_tween().tween_property(foe, "modulate:a", 0.0, 0.5)
		UI.burst(foe.global_position + foe.size / 2, UI.el_color(DB.by_id[rd.foe].el), 70, 900)
	await _wait(0.5)
	if not is_inside_tree(): return
	var run: Dictionary = Game.run
	var o := Expedition.after_fight(Game.s, run, rd, Game.rng)
	if win: Game.stars(3 if run.over == "win" else 1)
	if run.over != "": Game.run = {}
	Game.save()
	if win and run.over == "":
		Sfx.play("coin")
		UI.toast(Game.t("이겼어요 · 엽전 +%d", "Won · +%d road coins") % o.gold, UI.GOLD)
		await _wait(0.6)
		if is_inside_tree(): Game.go("road")
		return
	Sfx.play("win" if win else "lose")
	var v := UI.sheet(Game.t("원정 완주!", "Expedition complete!") if win else Game.t("원정이 끝났어요", "The road ends here"), 860, false)
	var top := 0
	for x in rd.log: top = maxi(top, x.total)
	v.add_child(UI.para((Game.t("%s, 드디어 만났어요.", "You found %s at last.") % Game.card(rd.foe) if win else Game.t("%s의 체력이 %s 남았어요. 카드를 더 모으면 빌린 카드가 줄어 손패가 강해져요.", "%s had %s health left. Collect more cards so fewer of your hand are lent ones.") % [Game.card(rd.foe), Game.fmt(rd.hp)]), 28, UI.TEXT, 780))
	v.add_child(UI.label(Game.t("이 전투 최고 한 방 %s", "Best hit this battle %s") % Game.fmt(top), 24, UI.DIM))
	if o.coins:
		var c := UI.hbox(12)
		c.add_child(Glyph.new("coin", 40))
		c.add_child(UI.label("+%d" % o.coins, 44, UI.GOLD, UI.bold))
		if o.get("first", false): c.add_child(UI.label(Game.t("첫 완주 보너스 포함", "First clear bonus included"), 24, UI.DIM))
		v.add_child(c)
	if o.has("card"):
		var cc := CenterContainer.new()
		cc.add_child(CardView.make(o.card.id, 220, {"plain": true, "badge": "NEW" if o.card.is_new else Game.t("중복", "Spare")}))
		v.add_child(cc)
	var f := UI.hbox(16)
	f.alignment = BoxContainer.ALIGNMENT_END
	if Game.s.coins >= Album.PACK: f.add_child(UI.button(Game.t("카드팩 열기", "Open a pack"), func(): Game.go("packs"), "Primary", 260, 84))
	f.add_child(UI.button(Game.t("다른 원정", "Another road"), func(): Game.go("road"), "" if Game.s.coins >= Album.PACK else "Primary", 220, 84))
	v.add_child(f)
	if not o.get("pack", {}).is_empty(): Pull.show_pack(o.pack)

func _hands() -> void:
	var v := UI.sheet(Game.t("족보", "Hands"), 1180)
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 40)
	g.add_theme_constant_override("v_separation", 14)
	for i in range(DB.g.hands.size() - 1, -1, -1):
		var x: Dictionary = DB.g.hands[i]
		var h := UI.hbox(16)
		h.custom_minimum_size.x = 530
		var m := UI.label("×%d" % x.mult, 28, Color("#ff9a86"), UI.bold)
		m.custom_minimum_size.x = 64
		h.add_child(m)
		var t := UI.vbox(0)
		t.add_child(UI.label(Game.nm(x), 26, UI.TEXT, UI.bold))
		t.add_child(UI.label(x.kd if Game.ko() else x.ed, 21, UI.DIM))
		h.add_child(t)
		g.add_child(h)
	v.add_child(g)
