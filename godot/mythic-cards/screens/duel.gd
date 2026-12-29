extends Control
## The duel table: your card on the left, theirs on the right, benches at the edges.
var args := {}
var b: Dictionary
var busy := true
var table := Control.new()
var act: Dictionary = {}      ## p/e → CardView in front
var info: Dictionary = {}     ## p/e → {name, hp, bar, ghost, tags}
var bench: Dictionary = {}
var log_l: Label
var turn_l: Label
var atk_b: Button
var sk_b: Button
var match_l: Label
var auto_b: Button
var speed_b: Button
var hp_shown := {"p": 0, "e": 0}

func _ready() -> void:
	var s: Dictionary = Game.s
	b = Duel.start_code(s.deck, args.foe) if args.has("foe") else Duel.start(s.deck, args.stage, s)
	s.battles += 1
	Game.save()
	table.set_anchors_preset(PRESET_FULL_RECT)
	table.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(table)
	var floor_ := Floor.new()
	floor_.el = UI.el_color(DB.by_reg[b.reg][-1].el)
	UI.pin(floor_, 0, 0, 1, 1)
	table.add_child(floor_)
	Game.main.tint(floor_.el.darkened(0.25))
	for k in ["p", "e"]:
		var x := 0.32 if k == "p" else 0.68
		var c := CardView.make(Duel.front(b[k]).id, 356, {"plain": true, "hover_lift": false, "focus_mode": FOCUS_NONE})
		c.mouse_filter = MOUSE_FILTER_IGNORE
		var hold := Control.new()
		UI.pin(hold, x, 0.44, x, 0.44)
		hold.add_child(c)
		c.position = -c.size / 2
		table.add_child(hold)
		act[k] = c
		var v := UI.vbox(6)
		UI.pin(v, x, 0.44, x, 0.44, -215, 278, 215, 410)
		table.add_child(v)
		var nm := UI.label("", 26, UI.TEXT, UI.bold, HORIZONTAL_ALIGNMENT_CENTER)
		var bar := Control.new()
		bar.custom_minimum_size = Vector2(430, 24)
		var hv := {"name": nm, "hp": 1.0, "ghost": 1.0, "bar": bar}
		info[k] = hv
		bar.draw.connect(func():
			var r := Rect2(Vector2.ZERO, bar.size)
			bar.draw_style_box(UI.box(Color(0, 0, 0, 0.65), Color(1, 1, 1, 0.18), 12, 2, 0), r)
			for q in [[hv.ghost, Color("#ffd9a0")], [hv.hp, UI.MINT if hv.hp > 0.35 else UI.RED]]:
				if q[0] > 0.01: bar.draw_style_box(UI.box(q[1], Color.TRANSPARENT, 9, 0, 0), Rect2(4, 4, maxf(16, (bar.size.x - 8) * q[0]), bar.size.y - 8)))
		v.add_child(bar)
		v.add_child(nm)
		var tags := UI.hbox(8)
		tags.alignment = BoxContainer.ALIGNMENT_CENTER
		tags.custom_minimum_size.y = 38
		hv.tags = tags
		v.add_child(tags)
		var bn := VBoxContainer.new()
		bn.add_theme_constant_override("separation", 12)
		bn.alignment = BoxContainer.ALIGNMENT_CENTER
		if k == "p": UI.pin(bn, 0, 0, 0, 1, 56, 120, 176, -190)
		else: UI.pin(bn, 1, 0, 1, 1, -176, 120, -56, -190)
		table.add_child(bn)
		bench[k] = bn
	var mid := UI.vbox(8)
	UI.pin(mid, 0.5, 0.44, 0.5, 0.44, -150, -90, 150, 90)
	mid.alignment = BoxContainer.ALIGNMENT_CENTER
	mid.add_child(UI.label("VS", 64, Color(UI.GOLD, 0.8), UI.display, HORIZONTAL_ALIGNMENT_CENTER))
	match_l = UI.label("", 24, UI.TEXT, UI.bold, HORIZONTAL_ALIGNMENT_CENTER)
	mid.add_child(match_l)
	table.add_child(mid)
	## top row
	var h := UI.hbox(16)
	UI.pin(h, 0, 0, 1, 0, 48, 26, -48, 94)
	var q := UI.button("", back, "", 68, 68)
	q.add_child(UI._centered(Glyph.new("x", 28)))
	h.add_child(q)
	h.add_child(UI.label(Game.t("친구 덱과 연습 대결", "Practice duel") if b.code else Game.t("스테이지 %d · %s", "Stage %d · %s") % [b.stage, Game.nm(DB.region(b.reg))], 34, UI.TEXT, UI.display))
	turn_l = UI.label("", 26, UI.DIM)
	h.add_child(turn_l)
	h.add_child(UI.grow())
	h.add_child(UI.button(Game.t("상성표", "Elements"), _chart))
	speed_b = UI.button("", func():
		Game.opt.x2 = not Game.opt.x2
		_opts())
	auto_b = UI.button("", func():
		Game.opt.auto = not Game.opt.auto
		_opts()
		if not busy: _my_turn())
	h.add_child(speed_b)
	h.add_child(auto_b)
	add_child(h)
	log_l = UI.label("", 30, UI.TEXT, UI.display, HORIZONTAL_ALIGNMENT_CENTER)
	log_l.add_theme_color_override("font_outline_color", Color(0.03, 0.02, 0.05))
	log_l.add_theme_constant_override("outline_size", 10)
	UI.pin(log_l, 0.5, 0, 0.5, 0, -600, 112, 600, 156)
	add_child(log_l)
	var f := UI.hbox(24)
	f.alignment = BoxContainer.ALIGNMENT_CENTER
	UI.pin(f, 0, 1, 1, 1, 60, -156, -60, -44)
	add_child(f)
	atk_b = UI.button("", func(): _move("attack"), "Primary", 420, 104)
	sk_b = UI.button("", func(): _move("skill"), "", 560, 104)
	f.add_child(atk_b)
	f.add_child(sk_b)
	_opts()
	for k in ["p", "e"]: _show_front(k, false)
	_refresh()
	await _wait(0.5)
	busy = false
	_my_turn()

func back() -> void:
	if b.over != "":
		_finish()
		return
	UI.confirm(Game.t("대결을 그만둘까요? 진행한 대결은 사라져요.", "Leave this duel? It won't be counted."), Game.t("그만두기", "Leave"), func(): Game.go("duel_setup", {"stage": maxi(1, b.stage)}))

func _opts() -> void:
	speed_b.text = Game.t("속도 ×2", "Speed ×2") if Game.opt.x2 else Game.t("속도 ×1", "Speed ×1")
	auto_b.text = Game.t("자동 켜짐", "Auto on") if Game.opt.auto else Game.t("자동 꺼짐", "Auto off")
	auto_b.theme_type_variation = "Primary" if Game.opt.auto else ""

func _wait(t: float) -> void:
	await get_tree().create_timer(t * (0.45 if Game.opt.x2 else 1.0)).timeout

func _chart() -> void:
	var v := UI.sheet(Game.t("속성 상성", "Element chart"), 760)
	var keys: Array = DB.g.elements.keys()
	for e in ["water", "fire", "spirit", "earth", "storm"]:
		var h := UI.hbox(18)
		h.alignment = BoxContainer.ALIGNMENT_CENTER
		var to: String = DB.g.elements[e].beats
		for x in [e, "", to]:
			if x == "": h.add_child(Glyph.new("next", 26, UI.DIM))
			else:
				var o := UI.hbox(10)
				o.custom_minimum_size.x = 200
				o.add_child(Glyph.new(x, 32, UI.el_color(x)))
				o.add_child(UI.label(Game.nm(DB.g.elements[x]), 30, UI.el_color(x), UI.bold))
				h.add_child(o)
		v.add_child(h)
	v.add_child(UI.para(Game.t("화살표 방향이 이겨요. 유리하면 피해 1.5배, 불리하면 0.7배예요. 꿰뚫기 기술은 불리해도 그대로 들어가요.", "Arrows show who wins. Good match 1.5× damage, bad match 0.7×. Pierce ignores a bad match."), 24, UI.DIM, 680))

func _show_front(k: String, enter := true) -> void:
	var u := Duel.front(b[k])
	if u.is_empty(): return
	var c: CardView = act[k]
	c.id = u.id
	c.stats = {"atk": u.atk, "hp": u.hp, "max": u.max}
	hp_shown[k] = u.hp
	info[k].hp = u.hp / float(u.max)
	info[k].ghost = info[k].hp
	info[k].bar.queue_redraw()
	c.modulate = Color.WHITE
	c.rotation = 0
	c.scale = Vector2.ONE
	c.refresh()
	c.position = -c.size / 2
	if enter and not Game.opt.calm:
		var side := -1.0 if k == "p" else 1.0
		var tw := c.create_tween().set_parallel().set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
		tw.tween_property(c, "position:x", -c.size.x / 2, 0.35).from(-c.size.x / 2 + side * 500)
		tw.tween_property(c, "modulate:a", 1.0, 0.2).from(0.0)
	_benches()

func _benches() -> void:
	for k in ["p", "e"]:
		for q in bench[k].get_children():
			bench[k].remove_child(q)
			q.queue_free()
		for i in b[k].team.size():
			var u: Dictionary = b[k].team[i]
			if i == b[k].i and b.over == "": continue
			var gone: bool = u.hp <= 0
			var c := CardView.make(u.id, 110, {"plain": true, "stats": {"atk": u.atk, "hp": u.hp, "max": u.max}, "dim": gone, "hover_lift": false, "focus_mode": FOCUS_NONE})
			c.mouse_filter = MOUSE_FILTER_IGNORE
			bench[k].add_child(c)

func _refresh() -> void:
	turn_l.text = Game.t("%d턴", "Turn %d") % b.turn
	for k in ["p", "e"]:
		var u := Duel.front(b[k])
		if u.is_empty(): continue
		info[k].name.text = Game.t("%s  %d / %d", "%s  %d / %d") % [Game.card(u.id), hp_shown[k], u.max]
		var t: HBoxContainer = info[k].tags
		for q in t.get_children(): q.queue_free()
		for x in [["stun", Game.t("기절", "Stunned"), UI.GOLD], ["burn", Game.t("화상", "Burn"), UI.RED], ["poison", Game.t("독", "Poison"), Color("#b8e06a")], ["curse", Game.t("저주", "Curse"), Color("#c7a5ff")],
			["rage", Game.t("분노", "Rage"), UI.RED], ["shield", Game.t("막기", "Guard"), Color("#a9cdf5")], ["dodge", Game.t("회피", "Evade"), UI.MINT], ["reflect", Game.t("되갚기", "Reflect"), Color("#f5b7e0")]]:
			var val: Variant = u[x[0]]
			if val is bool and val or val is int and val > 0:
				var p := PanelContainer.new()
				p.add_theme_stylebox_override("panel", UI.box(Color(0.04, 0.035, 0.065, 0.94), x[2], 10, 2, 5))
				p.add_child(UI.label(" %s%s " % [x[1], " %d" % val if val is int else ""], 20, x[2], UI.bold))
				t.add_child(p)
	var a := Duel.front(b.p)
	var d := Duel.front(b.e)
	if a.is_empty() or d.is_empty(): return
	var m := DB.matchup(a.el, d.el)
	match_l.text = Game.t("상성 유리 ×1.5", "Good match ×1.5") if m > 1 else Game.t("상성 불리 ×0.7", "Bad match ×0.7") if m < 1 else Game.t("상성 보통", "Even match")
	match_l.add_theme_color_override("font_color", UI.MINT if m > 1 else UI.RED if m < 1 else UI.DIM)
	var pv := Duel.preview(b, "attack")
	var stun: bool = a.stun > 0
	atk_b.text = Game.t("턴 넘기기 (기절)", "Skip turn (stunned)") if stun else Game.t("공격\n피해 약 %d", "Attack\nabout %d damage") % pv.dmg
	atk_b.theme_type_variation = "" if stun else "Primary"
	var ps := Duel.preview(b, "skill")
	var can := Duel.can_skill(a) and not stun
	var c: Dictionary = DB.by_id[a.id]
	var line := _effect_line(a, ps)
	sk_b.text = "%s\n%s" % [c.sko if Game.ko() else c.sen, line if can else Game.t("쓰러지면 저절로 부활", "Works by itself when it falls") if a.skill == "revive" else Game.t("기절", "Stunned") if stun else Game.t("%d턴 뒤에 다시", "Ready in %d turns") % a.cd]
	atk_b.disabled = busy or b.over != ""
	sk_b.disabled = busy or not can or b.over != ""

func _effect_line(a: Dictionary, p: Dictionary) -> String:
	var o: Array = []
	if p.dmg > 0: o.append(Game.t("피해 약 %d", "about %d damage") % p.dmg)
	if p.heal > 0: o.append(Game.t("회복 %d", "heal %d") % p.heal)
	if p.poison > 0: o.append(Game.t("독 3턴 · 턴마다 %d", "poison 3 turns · %d each") % p.poison)
	var x: String = {"burn": Game.t("화상 2턴", "burn 2 turns"), "stun": Game.t("상대 한 턴 쉼", "foe skips a turn"), "curse": Game.t("상대 공격 -30%", "foe attack −30%"), "rage": Game.t("3턴 공격 +40%", "attack +40% for 3 turns"),
		"dodge": Game.t("다음 공격 피함", "dodge the next hit"), "shield": Game.t("2턴 피해 절반", "half damage for 2 turns"), "reflect": Game.t("다음 피해 60% 되돌림", "return 60% of the next hit")}.get(a.skill, "")
	if x != "": o.append(x)
	return " · ".join(o) if o.size() else Game.t("체력이 가득해요", "health is full")

func _my_turn() -> void:
	if b.over != "" or busy: return
	_refresh()
	var stun: bool = Duel.front(b.p).stun > 0
	if stun or Game.opt.auto:
		if stun:
			log_l.text = Game.t("기절해서 이번 턴을 쉬어요", "Stunned: this turn is skipped")
		busy = true
		_refresh()
		await _wait(0.8 if stun else 0.35)
		if not is_inside_tree(): return
		busy = false
		if Game.main.top_sheet():      ## don't fight on behind an open sheet
			while is_inside_tree() and Game.main.top_sheet(): await get_tree().process_frame
			if not is_inside_tree(): return
		if stun or Game.opt.auto: _move(Duel.auto_move(b))
		else: _refresh()
	else:
		var f := get_viewport().gui_get_focus_owner()
		if f == null and Input.get_connected_joypads().size() > 0: atk_b.grab_focus()

func _move(kind: String) -> void:
	if busy or b.over != "": return
	busy = true
	atk_b.disabled = true
	sk_b.disabled = true
	for who in ["p", "e"]:
		if b.over != "": break
		await _play(Duel.turn(b, who, kind if who == "p" else Duel.auto_move(b, "e"), Game.rng))
		if not is_inside_tree(): return
	busy = false
	_refresh()
	if b.over != "": _finish()
	else: _my_turn()

func _center(k: String) -> Vector2: return act[k].global_position + act[k].size / 2

func _hp_to(k: String, amt: int) -> void:
	var u := Duel.front(b[k])
	var c: CardView = act[k]
	var mx: int = c.stats.max
	hp_shown[k] = clampi(hp_shown[k] + amt, 0, mx)
	c.stats.hp = hp_shown[k]
	c.top.queue_redraw()
	var v: Dictionary = info[k]
	v.name.text = "%s  %d / %d" % [Game.card(c.id), hp_shown[k], mx]
	var to: float = hp_shown[k] / float(mx)
	var tw := create_tween()
	tw.tween_method(func(x: float):
		v.hp = x
		v.bar.queue_redraw(), v.hp, to, 0.15)
	tw.tween_interval(0.2)
	tw.tween_method(func(x: float):
		v.ghost = x
		v.bar.queue_redraw(), v.ghost, to, 0.35)

func _play(ev: Array) -> void:
	for e in ev:
		if not is_inside_tree(): return
		var who: String = e.who
		var c: CardView = act[who]
		var side := 1.0 if who == "p" else -1.0
		var name := Game.card(c.id)
		match e.t:
			"attack", "skill":
				var skill: bool = e.t == "skill"
				var cd: Dictionary = DB.by_id[e.id]
				log_l.text = "%s · %s" % [name, (cd.sko if Game.ko() else cd.sen) if skill else Game.t("공격", "Attack")]
				var hue := UI.el_color(cd.el)
				var other := "e" if who == "p" else "p"
				var strikes: bool = not skill or cd.skill not in ["poison", "rage", "dodge", "shield", "heal", "reflect"]
				if skill:
					Sfx.play("skill")
					Fx.cut_in(cd, who == "p")
					await _wait(0.72)
					Fx.rays(_center(who), hue.lightened(0.2), 560, 0.7)
					match cd.skill:
						"shield", "dodge", "reflect": Fx.guard(_center(who), hue.lightened(0.2))
						"rage": Fx.rise(_center(who), UI.RED)
						"poison": Fx.bolt(_center(who), _center(other), cd.el, Color("#9ad64a"), 0.3)
				if not Game.opt.calm:
					var tw := c.create_tween()
					var x0 := -c.size.x / 2
					tw.tween_property(c, "position:x", x0 - side * 46, 0.12 if not skill else 0.24).set_ease(Tween.EASE_OUT)
					if strikes: tw.tween_property(c, "position:x", x0 + side * 210, 0.09).set_ease(Tween.EASE_IN)
					tw.tween_property(c, "position:x", x0, 0.28).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
				if strikes:
					await _wait(0.16 if skill else 0.08)
					Fx.bolt(_center(who), _center(other), cd.el, hue.lightened(0.15), 0.2 * (0.45 if Game.opt.x2 else 1.0))
					await _wait(0.2)
				else: await _wait(0.3)
			"hit":
				var big: bool = e.adv > 0 or e.amt > c.stats.max * 0.4
				Sfx.play("crit" if big else "hit", randf_range(0.94, 1.06))
				_hp_to(who, -e.amt)
				UI.float_text(_center(who) + Vector2(randf_range(-40, 40), -40), str(e.amt), UI.GOLD if e.adv > 0 else Color("#b9b0c8") if e.adv < 0 else Color.WHITE, 104 if big else 78)
				var by: String = c.id
				var foe_c: CardView = act["e" if who == "p" else "p"]
				var el: String = DB.by_id[foe_c.id].el if foe_c.id != "" else DB.by_id[by].el
				Fx.impact(_center(who), el, UI.el_color(el).lightened(0.2), 1.45 if big else 1.0)
				Fx.flash(UI.el_color(el).lightened(0.5), 0.30 if big else 0.12)
				UI.burst(_center(who), Color("#ffd9a0") if big else Color.WHITE, 60 if big else 30, 820 if big else 520)
				if e.adv != 0: log_l.text = Game.t("상성 유리! 피해 1.5배", "Good match! 1.5× damage") if e.adv > 0 else Game.t("상성 불리 · 피해 0.7배", "Bad match · 0.7× damage")
				if not Game.opt.calm:
					c.modulate = Color(2.2, 1.7, 1.6)
					c.create_tween().tween_property(c, "modulate", Color.WHITE, 0.22)
					c.create_tween().tween_property(c, "rotation", 0.0, 0.3).from(-side * 0.09).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
					UI.shake(table, 34 if big else 14)
				await _wait(0.50 if big else 0.36)
			"miss":
				log_l.text = Game.t("%s 회피!", "%s evades!") % name
				UI.float_text(_center(who), Game.t("회피", "Evaded"), UI.MINT, 60)
				Sfx.play("flip")
				await _wait(0.5)
			"heal", "revive":
				Sfx.play("heal")
				_hp_to(who, e.amt)
				Fx.rise(_center(who), UI.MINT)
				UI.float_text(_center(who), "+%d" % e.amt, UI.MINT, 72)
				if e.t == "revive": log_l.text = Game.t("%s 다시 일어나요!", "%s rises again!") % name
				await _wait(0.6)
			"reflect", "dot":
				if e.t == "reflect": log_l.text = Game.t("되갚기!", "Reflected!")
				Sfx.play("hit", 1.2)
				_hp_to(who, -e.amt)
				Fx.impact(_center(who), "fire" if e.get("s", "") == "burn" else "spirit", Color("#9ad64a") if e.get("s", "") == "poison" else Color("#ff6a4a"), 0.65)
				UI.float_text(_center(who), str(e.amt), UI.RED if e.get("s", "") != "poison" else Color("#b8e06a"), 64)
				await _wait(0.42)
			"status":
				Sfx.play("buff")
				Fx.rays(_center(who), {"burn": Color("#ff7a3c"), "stun": UI.GOLD, "curse": Color("#b07cff"), "rage": UI.RED}.get(e.s, Color("#9fd8ff")), 380, 0.55)
				await _wait(0.3)
			"stunned":
				log_l.text = Game.t("%s 기절! 한 턴 쉬어요", "%s is stunned and skips a turn") % name
				UI.float_text(_center(who), Game.t("기절", "Stunned"), UI.GOLD, 56)
				await _wait(0.7)
			"ko":
				Sfx.play("ko")
				log_l.text = Game.t("%s 쓰러졌어요", "%s falls") % name
				Fx.flash(Color.WHITE, 0.4)
				Fx.impact(_center(who), "earth", UI.el_color(DB.by_id[e.id].el).lightened(0.3), 1.7)
				UI.burst(_center(who), UI.el_color(DB.by_id[e.id].el), 90, 1000)
				var tw := c.create_tween().set_parallel()
				tw.tween_property(c, "modulate:a", 0.0, 0.02 if Game.opt.calm else 0.4)
				if not Game.opt.calm:
					tw.tween_property(c, "scale", Vector2.ONE * 0.8, 0.4)
					tw.tween_property(c, "rotation", -side * 0.35, 0.4)
				await _wait(0.6)
			"enter":
				_show_front(who)
				Sfx.play("deal")
				await _wait(0.45)
		_refresh_tags_only()

func _refresh_tags_only() -> void:
	if b.over == "": _refresh()
	atk_b.disabled = true
	sk_b.disabled = true

## Banked by Duel.settle, which pays exactly once whatever calls it.
func _finish() -> void:
	var r := Duel.settle(Game.s, b)
	if r.is_empty(): return
	if not r.code and r.win: Game.stars(2)
	Game.save()
	Game.main.close_all()
	Sfx.play("win" if r.win else "lose")
	var s: Dictionary = Game.s
	var v := UI.sheet(Game.t("이겼어요!", "Victory!") if r.win else Game.t("졌어요", "Defeated"), 860, false)
	var alive := Duel.alive(b.p)
	if r.win:
		var h := UI.hbox(18)
		h.alignment = BoxContainer.ALIGNMENT_CENTER
		for u in b.p.team: h.add_child(CardView.make(u.id, 136, {"plain": true, "dim": u.hp <= 0, "disabled": true, "focus_mode": FOCUS_NONE}))
		v.add_child(h)
	var line := Game.t("%d턴 · 살아남은 카드 %d장", "%d turns · %d cards standing") % [b.turn - 1, alive] if r.win else Game.t("덱을 바꾸거나 새 카드를 모아 다시 도전해 보세요. 상대 속성을 이기는 카드가 있으면 훨씬 쉬워요.", "Change your deck or collect new cards and try again. A card that beats their element makes it much easier.")
	v.add_child(UI.para(line, 26, UI.TEXT, 780))
	if r.got > 0:
		var c := UI.hbox(12)
		c.add_child(Glyph.new("coin", 40))
		c.add_child(UI.label("+%d" % r.got, 44, UI.GOLD, UI.bold))
		c.add_child(UI.label(Game.t("첫 승리 보상", "First win reward") if r.first else Game.t("다시 이긴 보상", "Replay reward"), 24, UI.DIM))
		v.add_child(c)
	elif r.code: v.add_child(UI.label(Game.t("연습 대결이라 코인은 없어요", "Practice duels pay no coins"), 24, UI.DIM))
	var f := UI.hbox(16)
	f.alignment = BoxContainer.ALIGNMENT_END
	var can_pack: bool = s.coins >= Album.PACK
	f.add_child(UI.button(Game.t("덱 고치기", "Edit deck"), func(): Game.go("duel_setup", {"stage": maxi(1, b.stage)}), "", 200, 84))
	if can_pack: f.add_child(UI.button(Game.t("카드팩 열기", "Open a pack"), func(): Game.go("packs"), "", 220, 84))
	if r.win and not r.code and b.stage < 30: f.add_child(UI.button(Game.t("다음 스테이지", "Next stage"), func(): Game.go("duel", {"stage": b.stage + 1}), "Primary", 260, 84))
	else: f.add_child(UI.button(Game.t("다시 하기", "Try again"), func(): Game.go("duel", args), "Primary", 220, 84))
	v.add_child(f)
	if Input.get_connected_joypads().size() > 0: f.get_child(-1).grab_focus()

func _unhandled_input(e: InputEvent) -> void:
	if busy or Game.main.top_sheet() or not e is InputEventKey or not e.pressed or e.echo: return
	if e.keycode == KEY_A and not atk_b.disabled: _move("attack")
	if e.keycode == KEY_S and not sk_b.disabled: _move("skill")

## Painted table: a round stage under each card and a horizon line.
class Floor extends Control:
	var el := Color.WHITE
	func _init() -> void: mouse_filter = MOUSE_FILTER_IGNORE
	func _draw() -> void:
		for x in [0.32, 0.68]:
			var c := Vector2(size.x * x, size.y * 0.44 + 246)
			draw_set_transform(c, 0, Vector2(1, 0.24))
			draw_circle(Vector2.ZERO, 300, Color(el, 0.05), true, -1, true)
			draw_circle(Vector2.ZERO, 250, Color(el, 0.10), true, -1, true)
			draw_circle(Vector2.ZERO, 300, Color(UI.GOLD, 0.30), false, 3, true)
			draw_circle(Vector2.ZERO, 262, Color(UI.GOLD, 0.16), false, 2, true)
			for i in 24: draw_line(Vector2.from_angle(i * TAU / 24) * 264, Vector2.from_angle(i * TAU / 24) * 298, Color(UI.GOLD, 0.25), 2, true)
			draw_set_transform(Vector2.ZERO)
