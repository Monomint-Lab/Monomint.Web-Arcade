extends Control
## Summon battle: hand on the left, your three slots in the middle, the boss above them.
var args := {}
var b: Dictionary
var rng: Rng
var busy := true
var table := Control.new()
var boss_c: CardView
var boss_bar: Control
var boss_hp := 0
var boss_shown := 1.0
var boss_name: Label
var boss_tags: Label
var intent_l: Label
var hand := GridContainer.new()
var energy_l := HBoxContainer.new()
var slots: Array = []          ## {hold, card, bar, hp_l, atk, skill, shown}
var turn_l: Label
var log_l: Label
var end_b: Button
var auto_b: Button
var speed_b: Button

const X := [-390.0, 0.0, 390.0]

func _ready() -> void:
	var s: Dictionary = Game.s
	b = Boss.start(s.deck, args.stage, s)
	rng = Rng.new(int(Game.rng.f() * 1000000.0))
	s.battles += 1
	Game.save()
	table.set_anchors_preset(PRESET_FULL_RECT)
	table.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(table)
	var el := UI.el_color(b.boss.el)
	Game.main.tint(el.darkened(0.25))
	var top := UI.hbox(16)
	UI.pin(top, 0, 0, 1, 0, 40, 22, -40, 90)
	var q := UI.button("", back, "", 68, 68)
	q.add_child(UI._centered(Glyph.new("x", 28)))
	top.add_child(q)
	top.add_child(UI.label(Game.t("스테이지 %d · %s", "Stage %d · %s") % [b.stage, Game.nm(DB.region(Duel.stage(b.stage).reg))], 34, UI.TEXT, UI.display))
	turn_l = UI.label("", 26, UI.DIM)
	top.add_child(turn_l)
	top.add_child(UI.grow())
	speed_b = UI.button("", func():
		Game.opt.x2 = not Game.opt.x2
		_opts())
	auto_b = UI.button("", func():
		Game.opt.auto = not Game.opt.auto
		_opts()
		if Game.opt.auto and not busy: _auto())
	top.add_child(speed_b)
	top.add_child(auto_b)
	add_child(top)
	## the boss
	var bh := Control.new()
	UI.pin(bh, 0.5, 0, 0.5, 0)
	table.add_child(bh)
	boss_c = CardView.make(b.boss.id, 270, {"plain": true, "stats": {"atk": b.boss.atk, "hp": b.boss.hp}, "hover_lift": false, "focus_mode": FOCUS_NONE})
	boss_c.mouse_filter = MOUSE_FILTER_IGNORE
	boss_c.position = Vector2(-135, 96)
	bh.add_child(boss_c)
	var info := UI.vbox(10)
	UI.pin(info, 0.5, 0, 0.5, 0, 170, 150, 720, 450)
	table.add_child(info)
	boss_name = UI.label(Game.card(b.boss.id), 46, UI.TEXT, UI.display)
	info.add_child(boss_name)
	boss_bar = Control.new()
	boss_bar.custom_minimum_size = Vector2(520, 30)
	boss_hp = b.boss.hp
	boss_bar.draw.connect(func(): _bar(boss_bar, boss_shown, UI.RED))
	info.add_child(boss_bar)
	boss_tags = UI.label("", 26, UI.TEXT, UI.bold)
	info.add_child(boss_tags)
	var warn := UI.panel(Color(1, 0.55, 0.45, 0.6), Color(0.12, 0.04, 0.06, 0.92), 16)
	intent_l = UI.label("", 28, Color("#ffd0c4"), UI.bold)
	intent_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	intent_l.custom_minimum_size.x = 480
	warn.add_child(intent_l)
	info.add_child(warn)
	## slots
	for i in Boss.SLOTS:
		var hold := Control.new()
		UI.pin(hold, 0.5, 0, 0.5, 0, X[i] - 160, 500, X[i] + 160, 1060)
		table.add_child(hold)
		var ring := Control.new()
		ring.mouse_filter = MOUSE_FILTER_IGNORE
		ring.draw.connect(func():
			ring.draw_set_transform(Vector2(160, 300), 0, Vector2(1, 0.24))
			ring.draw_circle(Vector2.ZERO, 165, Color(UI.GOLD, 0.08), true, -1, true)
			ring.draw_circle(Vector2.ZERO, 165, Color(UI.GOLD, 0.45), false, 4, true)
			ring.draw_circle(Vector2.ZERO, 130, Color(UI.GOLD, 0.2), false, 2, true))
		hold.add_child(ring)
		var bar := Control.new()
		bar.position = Vector2(45, 330)
		bar.size = Vector2(230, 22)
		hold.add_child(bar)
		var hp_l := UI.label("", 22, UI.TEXT, UI.bold, HORIZONTAL_ALIGNMENT_CENTER)
		hp_l.position = Vector2(0, 354)
		hp_l.size = Vector2(320, 30)
		hold.add_child(hp_l)
		var atk := UI.button("", _do.bind(i, "attack"), "", 300, 62)
		atk.position = Vector2(10, 392)
		hold.add_child(atk)
		var sk := UI.button("", _do.bind(i, "skill"), "Primary", 300, 76)
		sk.position = Vector2(10, 462)
		sk.add_theme_font_size_override("font_size", 22)
		hold.add_child(sk)
		var q_ := {"hold": hold, "bar": bar, "hp_l": hp_l, "atk": atk, "skill": sk, "card": null, "shown": 1.0}
		bar.draw.connect(func():
			if q_.card: _bar(bar, q_.shown, UI.MINT if q_.shown > 0.35 else UI.RED))
		slots.append(q_)
	## hand and energy
	var side := UI.vbox(12)
	UI.pin(side, 0, 0, 0, 1, 40, 116, 340, -30)
	add_child(side)
	side.add_child(UI.label(Game.t("눌러서 소환", "Press to summon"), 24, UI.DIM, UI.bold))
	hand.columns = 2
	hand.add_theme_constant_override("h_separation", 18)
	hand.add_theme_constant_override("v_separation", 40)
	side.add_child(hand)
	side.add_child(UI.grow())
	side.add_child(UI.label(Game.t("기운", "Energy"), 24, UI.DIM, UI.bold))
	energy_l.add_theme_constant_override("separation", 6)
	side.add_child(energy_l)
	end_b = UI.button(Game.t("턴 끝내기", "End turn"), _end_turn, "Primary", 280, 100)
	UI.pin(end_b, 1, 1, 1, 1, -320, -140, -40, -40)
	add_child(end_b)
	log_l = UI.label("", 34, UI.GOLD, UI.display, HORIZONTAL_ALIGNMENT_CENTER)
	log_l.add_theme_color_override("font_outline_color", Color(0.03, 0.02, 0.05))
	log_l.add_theme_constant_override("outline_size", 12)
	UI.pin(log_l, 0.5, 0, 0.5, 0, -600, 476, 600, 522)
	add_child(log_l)
	_opts()
	_hand()
	_state()
	log_l.text = Game.t("캐릭터를 소환하세요", "Summon your heroes")
	await _wait(0.3)
	busy = false
	_state()
	if Game.opt.auto: _auto()

func _bar(c: Control, v: float, col: Color) -> void:
	var r := Rect2(Vector2.ZERO, c.size)
	c.draw_style_box(UI.box(Color(0, 0, 0, 0.65), Color(1, 1, 1, 0.2), 12, 2, 0), r)
	if v > 0.005: c.draw_style_box(UI.box(col, Color.TRANSPARENT, 9, 0, 0), Rect2(4, 4, maxf(14, (c.size.x - 8) * v), c.size.y - 8))

func back() -> void:
	if b.over != "": _finish()
	else: UI.confirm(Game.t("대결을 그만둘까요? 진행한 대결은 사라져요.", "Leave this battle? It won't be counted."), Game.t("그만두기", "Leave"), func(): Game.go("duel_setup", {"stage": b.stage}))

func _opts() -> void:
	speed_b.text = Game.t("속도 ×2", "Speed ×2") if Game.opt.x2 else Game.t("속도 ×1", "Speed ×1")
	auto_b.text = Game.t("자동 켜짐", "Auto on") if Game.opt.auto else Game.t("자동 꺼짐", "Auto off")
	auto_b.theme_type_variation = "Primary" if Game.opt.auto else ""

func _wait(t: float) -> void:
	await get_tree().create_timer(t * (0.45 if Game.opt.x2 else 1.0)).timeout

func _hand() -> void:
	for q in hand.get_children():
		hand.remove_child(q)
		q.queue_free()
	for i in b.hand.size():
		var u: Dictionary = b.hand[i]
		var ok := Boss.can_summon(b, i)
		var c := CardView.make(u.id, 132, {"plain": true, "stats": {"atk": u.atk, "hp": u.hp, "max": u.max}, "dim": not ok, "badge": Game.t("기운 %d", "%d energy") % u.cost, "badge_color": UI.GOLD if ok else Color("#8d86a0")})
		c.picked.connect(func(v: CardView): _summon(v.get_index()))
		hand.add_child(c)
	for q in energy_l.get_children():
		energy_l.remove_child(q)
		q.queue_free()
	for i in Boss.MAX_ENERGY:
		var pip := Panel.new()
		pip.custom_minimum_size = Vector2(34, 34)
		pip.add_theme_stylebox_override("panel", UI.box(Color("#ffd062") if i < b.energy else Color(1, 1, 1, 0.08), Color(1, 0.9, 0.6, 0.6), 17, 2, 0))
		energy_l.add_child(pip)

func _state() -> void:
	turn_l.text = Game.t("%d턴", "Turn %d") % b.turn
	boss_name.text = "%s  %s / %s" % [Game.card(b.boss.id), Game.fmt(boss_hp), Game.fmt(b.boss.max)]
	var tags: Array = []
	for x in [["burn", Game.t("화상", "Burn")], ["poison", Game.t("독", "Poison")], ["stun", Game.t("기절", "Stunned")], ["curse", Game.t("저주", "Curse")]]:
		if b.boss[x[0]] > 0: tags.append("%s %d" % [x[1], b.boss[x[0]]])
	if b.turn > Boss.RAGE_AFTER: tags.append(Game.t("분노 +%d%%", "Enraged +%d%%") % ((b.turn - Boss.RAGE_AFTER) * 10))
	if b.boss.regen > 0:
		tags.append(Game.t("머리 재생 막힘", "Regrowth seared shut") if b.boss.sealed > 0 else Game.t("턴마다 머리가 자라 +%d · 불로 지지세요", "Heads regrow +%d a turn · sear them with fire") % Rng.jround(b.boss.max * b.boss.regen))
	boss_tags.text = " · ".join(tags)
	var it := Boss.intent(b)
	var who := Game.card(b.field[it.slot].id) if it.slot >= 0 else Game.t("소환한 캐릭터", "your hero")
	intent_l.text = Game.t("다음 턴: 기절해서 쉬어요", "Next: stunned, it does nothing") if it.stun else {
		"strike": Game.t("다음: %s 공격 · 약 %d", "Next: strikes %s · about %d") % [who, it.dmg],
		"sweep": Game.t("다음: 전체 공격 · 각각 약 %d", "Next: hits everyone · about %d each") % it.dmg,
		"charge": Game.t("힘을 모으는 중 · 다음 턴에 큰 공격", "Charging · a huge blow follows"),
		"smash": Game.t("큰 공격! %s · 약 %d  (방어 스킬로 막으세요)", "Huge blow! %s · about %d  (guard it)") % [who, it.dmg]}[it.kind]
	for i in Boss.SLOTS:
		var q: Dictionary = slots[i]
		var u: Dictionary = b.field[i]
		var on := not u.is_empty() and q.card != null
		q.atk.visible = on
		q.skill.visible = on
		if not on:
			q.hp_l.text = Game.t("빈 자리", "Empty")
			q.bar.queue_redraw()
			continue
		var marks: Array = []
		if u.shield > 0: marks.append(Game.t("방어", "Guard"))
		if u.dodge: marks.append(Game.t("회피", "Evade"))
		if u.reflect: marks.append(Game.t("반격", "Reflect"))
		if u.rage > 0: marks.append(Game.t("분노", "Rage"))
		q.hp_l.text = "%d / %d" % [u.hp, u.max] + ("  " + " · ".join(marks) if marks.size() else "")
		var c: Dictionary = DB.by_id[u.id]
		q.atk.text = Game.t("공격 %d", "Attack %d") % u.atk
		q.atk.disabled = busy or u.acted or b.over != ""
		var name: String = c.sko if Game.ko() else c.sen
		q.skill.text = "%s\n%s" % [name, _what(u.skill) if u.cd == 0 else Game.t("%d턴 뒤", "In %d turns") % u.cd]
		q.skill.disabled = busy or not Boss.can_skill(u) or b.over != ""
		q.card.dim = u.acted
		q.card.refresh()
	end_b.disabled = busy or not Boss.can_end(b)

func _what(k: String) -> String:
	return {"blast": Game.t("1.8배 피해", "1.8× damage"), "pierce": Game.t("상성 무시 1.5배", "1.5×, ignores element"), "multi": Game.t("세 번 연속 공격", "Three hits"),
		"execute": Game.t("체력 적으면 2.5배", "2.5× on a weak boss"), "burn": Game.t("공격 + 화상", "Hit and burn"), "poison": Game.t("독 3턴", "Poison 3 turns"),
		"stun": Game.t("보스 한 턴 기절", "Stun the boss"), "curse": Game.t("보스 공격 -30%", "Boss attack −30%"), "drain": Game.t("피해의 절반 회복", "Heal half the damage"),
		"rage": Game.t("분노하며 공격", "Enrage and hit"), "dodge": Game.t("다음 피해 회피", "Evade the next hit"), "shield": Game.t("대신 맞고 절반", "Draw blows, take half"),
		"heal": Game.t("모두 회복", "Heal everyone"), "reflect": Game.t("맞으면 반격", "Strike back"), "revive": Game.t("쓰러지면 부활", "Rises once")}.get(k, "")

func _center(c: Control) -> Vector2: return c.get_global_transform() * (c.size / 2)

func _summon(i: int) -> void:
	if busy or b.over != "": return
	if not Boss.can_summon(b, i):
		UI.toast(Game.t("자리가 없어요", "No free slot") if Boss.free_slot(b) < 0 else Game.t("기운이 모자라요. 턴을 끝내면 2 차요.", "Not enough energy. Ending the turn gives 2."))
		return
	busy = true
	var ev := Boss.summon(b, i)
	var q: Dictionary = slots[ev[0].slot]
	var u: Dictionary = b.field[ev[0].slot]
	var c := CardView.make(u.id, 224, {"plain": true, "stats": {"atk": u.atk, "hp": u.hp, "max": u.max}, "hover_lift": false, "focus_mode": FOCUS_NONE})
	c.mouse_filter = MOUSE_FILTER_IGNORE
	c.position = Vector2(48, 4)
	q.hold.add_child(c)
	q.card = c
	q.shown = u.hp / float(u.max)
	q.bar.queue_redraw()
	_hand()
	var hue := UI.el_color(u.el)
	var at := _center(c)
	Sfx.play("rar%d" % DB.by_id[u.id].tier)
	log_l.text = Game.t("%s 소환!", "%s appears!") % Game.card(u.id)
	Fx.rays(at, hue.lightened(0.2), 520, 0.8)
	Fx.flash(hue.lightened(0.5), 0.2)
	if not Game.opt.calm:
		var tw := c.create_tween().set_parallel()
		tw.tween_property(c, "position:y", 4.0, 0.28).from(-260.0).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_CUBIC)
		tw.tween_property(c, "scale", Vector2.ONE, 0.28).from(Vector2.ONE * 1.6)
		tw.tween_property(c, "modulate:a", 1.0, 0.16).from(0.0)
	await _wait(0.3)
	if not is_inside_tree(): return
	Fx.impact(at + Vector2(0, 110), u.el, hue.lightened(0.25), 0.9)
	UI.shake(table, 12)
	await _wait(0.2)
	busy = false
	_state()
	_refocus()

func _do(slot: int, move: String) -> void:
	if busy or b.over != "": return
	busy = true
	_state()
	await _play(Boss.act(b, slot, move, rng))
	if not is_inside_tree(): return
	busy = false
	_after()

func _end_turn() -> void:
	if busy or not Boss.can_end(b): return
	busy = true
	_state()
	await _play(Boss.end_turn(b, rng))
	if not is_inside_tree(): return
	busy = false
	_hand()
	_after()

func _after() -> void:
	_state()
	if b.over != "": _finish()
	else: _refocus()

func _refocus() -> void:
	if Input.get_connected_joypads().is_empty() or get_viewport().gui_get_focus_owner() and not get_viewport().gui_get_focus_owner().disabled: return
	for q in slots:
		for k in ["skill", "atk"]:
			if q[k].visible and not q[k].disabled:
				q[k].grab_focus()
				return
	if not end_b.disabled: end_b.grab_focus()

func _boss_hp(by: int) -> void:
	boss_hp = clampi(boss_hp + by, 0, b.boss.max)
	boss_c.stats.hp = boss_hp
	boss_c.top.queue_redraw()
	boss_name.text = "%s  %s / %s" % [Game.card(b.boss.id), Game.fmt(boss_hp), Game.fmt(b.boss.max)]
	create_tween().tween_method(func(x: float):
		boss_shown = x
		boss_bar.queue_redraw(), boss_shown, boss_hp / float(b.boss.max), 0.3)

func _hero_hp(slot: int, hp: int) -> void:
	var q: Dictionary = slots[slot]
	if q.card == null: return
	var mx: int = q.card.stats.max
	q.card.stats.hp = clampi(hp, 0, mx)
	q.card.top.queue_redraw()
	q.hp_l.text = "%d / %d" % [q.card.stats.hp, mx]
	create_tween().tween_method(func(x: float):
		q.shown = x
		q.bar.queue_redraw(), q.shown, q.card.stats.hp / float(mx), 0.25)

func _lunge(c: CardView, dy: float) -> void:
	if Game.opt.calm: return
	var y := c.position.y
	var tw := c.create_tween()
	tw.tween_property(c, "position:y", y - dy * 0.3, 0.08)
	tw.tween_property(c, "position:y", y + dy, 0.09).set_ease(Tween.EASE_IN)
	tw.tween_property(c, "position:y", y, 0.26).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

func _hurt_fx(c: CardView) -> void:
	if Game.opt.calm: return
	c.modulate = Color(2.4, 1.5, 1.4)
	c.create_tween().tween_property(c, "modulate", Color.WHITE, 0.25)

func _play(ev: Array) -> void:
	for e in ev:
		if not is_inside_tree(): return
		var q: Dictionary = slots[e.slot] if e.has("slot") and e.slot >= 0 else {}
		var c: CardView = q.get("card")
		match e.t:
			"attack", "skill":
				var cd: Dictionary = DB.by_id[e.id]
				var hue := UI.el_color(cd.el)
				var skill: bool = e.t == "skill"
				log_l.text = "%s · %s" % [Game.card(e.id), (cd.sko if Game.ko() else cd.sen) if skill else Game.t("공격", "Attack")]
				if skill:
					Sfx.play("skill")
					Fx.cut_in(cd)
					await _wait(0.72)
					Fx.rays(_center(c), hue.lightened(0.2), 480, 0.7)
					match cd.skill:
						"shield", "dodge", "reflect": Fx.guard(_center(c), hue.lightened(0.2))
						"rage": Fx.rise(_center(c), UI.RED)
				_lunge(c, -90)
				await _wait(0.14)
				Fx.bolt(_center(c), _center(boss_c), cd.el, hue.lightened(0.15), 0.2 * (0.45 if Game.opt.x2 else 1.0))
				await _wait(0.2)
			"hit":
				var big: bool = e.adv > 0 or e.amt > b.boss.max * 0.1
				var el: String = DB.by_id[c.id].el
				Sfx.play("crit" if big else "hit", randf_range(0.94, 1.06))
				_boss_hp(-e.amt)
				_hurt_fx(boss_c)
				Fx.impact(_center(boss_c), el, UI.el_color(el).lightened(0.2), 1.4 if big else 1.0)
				Fx.flash(UI.el_color(el).lightened(0.5), 0.26 if big else 0.1)
				UI.burst(_center(boss_c), Color("#ffd9a0"), 50 if big else 24, 800 if big else 500)
				UI.float_text(_center(boss_c) + Vector2(randf_range(-60, 60), -30), str(e.amt), UI.GOLD if e.adv > 0 else Color("#b9b0c8") if e.adv < 0 else Color.WHITE, 110 if big else 82)
				UI.shake(table, 26 if big else 12)
				await _wait(0.42 if big else 0.3)
			"boss":
				var el: String = b.boss.el
				if e.kind == "charge":
					log_l.text = Game.t("%s 힘을 모아요!", "%s is charging!") % Game.card(b.boss.id)
					Sfx.play("charge")
					Fx.rise(_center(boss_c), UI.RED)
					Fx.rays(_center(boss_c), UI.RED, 480, 0.8)
					await _wait(0.7)
				else:
					var smash: bool = e.kind == "smash"
					log_l.text = Game.t("%s의 큰 공격!", "%s unleashes a huge blow!") % Game.card(b.boss.id) if smash else Game.t("%s의 전체 공격!", "%s hits everyone!") % Game.card(b.boss.id) if e.kind == "sweep" else Game.t("%s의 공격!", "%s attacks!") % Game.card(b.boss.id)
					Sfx.play("skill" if smash or e.kind == "sweep" else "deal")
					_lunge(boss_c, 110)
					await _wait(0.16)
					for i in Boss.SLOTS:
						if (e.kind == "sweep" or e.slot == i) and slots[i].card:
							Fx.bolt(_center(boss_c), _center(slots[i].card), el, UI.el_color(el), 0.22 * (0.45 if Game.opt.x2 else 1.0))
					if smash: Fx.flash(UI.RED, 0.4, 0.5)
					await _wait(0.24)
			"hurt":
				Sfx.play("hit", 0.85)
				_hero_hp(e.slot, c.stats.hp - e.amt)
				_hurt_fx(c)
				Fx.impact(_center(c), b.boss.el, UI.el_color(b.boss.el).lightened(0.1), 1.0)
				UI.float_text(_center(c), str(e.amt), Color("#ff8b7a"), 82)
				UI.shake(table, 20)
				await _wait(0.3)
			"miss":
				UI.float_text(_center(c), Game.t("회피", "Evaded"), UI.MINT, 60)
				Sfx.play("flip")
				await _wait(0.4)
			"heal", "revive":
				Sfx.play("heal")
				_hero_hp(e.slot, (c.stats.hp if e.t == "heal" else 0) + e.amt)
				Fx.rise(_center(c), UI.MINT)
				UI.float_text(_center(c), "+%d" % e.amt, UI.MINT, 70)
				await _wait(0.3)
			"reflect", "dot":
				Sfx.play("hit", 1.2)
				_boss_hp(-e.amt)
				Fx.impact(_center(boss_c), "fire" if e.get("s", "") == "burn" else "spirit", Color("#9ad64a") if e.get("s", "") == "poison" else Color("#ff6a4a"), 0.7)
				UI.float_text(_center(boss_c), str(e.amt), UI.RED if e.get("s", "") != "poison" else Color("#b8e06a"), 66)
				await _wait(0.4)
			"status":
				Sfx.play("buff")
				await _wait(0.2)
			"stunned":
				log_l.text = Game.t("%s 기절! 한 턴 쉬어요", "%s is stunned") % Game.card(b.boss.id)
				UI.float_text(_center(boss_c), Game.t("기절", "Stunned"), UI.GOLD, 60)
				await _wait(0.6)
			"ko":
				Sfx.play("ko")
				log_l.text = Game.t("%s 쓰러졌어요", "%s falls") % Game.card(e.id)
				Fx.impact(_center(c), "earth", UI.el_color(DB.by_id[e.id].el), 1.3)
				q.card = null
				var tw := c.create_tween().set_parallel()
				tw.tween_property(c, "modulate:a", 0.0, 0.02 if Game.opt.calm else 0.35)
				tw.tween_property(c, "scale", Vector2.ONE * 0.7, 0.02 if Game.opt.calm else 0.35)
				tw.chain().tween_callback(c.queue_free)
				q.bar.queue_redraw()
				await _wait(0.5)
			"seal":
				Sfx.play("buff")
				log_l.text = Game.t("불로 지졌어요! 머리가 다시 자라지 못해요", "Seared! The heads cannot grow back")
				Fx.rays(_center(boss_c), Color("#ff7a3c"), 520, 0.8)
				Fx.rise(_center(boss_c), Color("#ff7a3c"))
				await _wait(0.6)
			"regrow":
				Sfx.play("heal")
				log_l.text = Game.t("잘린 머리가 다시 자라요!", "The heads grow back!")
				_boss_hp(e.amt)
				Fx.rise(_center(boss_c), Color("#9ad64a"))
				UI.float_text(_center(boss_c), "+%d" % e.amt, Color("#b8e06a"), 90)
				await _wait(0.8)
			"boss_ko":
				Sfx.play("ko")
				log_l.text = Game.t("%s를 쓰러뜨렸어요!", "%s is defeated!") % Game.card(b.boss.id)
				Fx.flash(Color.WHITE, 0.6, 0.5)
				for i in 3:
					Fx.impact(_center(boss_c) + Vector2(randf_range(-90, 90), randf_range(-120, 120)), "storm", UI.GOLD, 1.5)
					UI.burst(_center(boss_c), UI.el_color(b.boss.el), 70, 1000)
					UI.shake(table, 30)
					await _wait(0.2)
				boss_c.create_tween().tween_property(boss_c, "modulate:a", 0.0, 0.3)
				await _wait(0.4)

## Plays for you, one visible step at a time, until it is switched off or the fight ends.
func _auto() -> void:
	while is_inside_tree() and Game.opt.auto and b.over == "":
		if busy or Game.main.top_sheet():
			await get_tree().process_frame
			continue
		var i := Boss.auto_summon(b)
		if i >= 0: await _summon(i)
		else:
			var ready_ := Boss.living(b).filter(func(k): return not b.field[k].acted)
			if ready_.size(): await _do(ready_[0], Boss.auto_move(b, ready_[0]))
			else: await _end_turn()
		if is_inside_tree(): await _wait(0.1)

## Banked by Boss.settle, which pays exactly once.
func _finish() -> void:
	var r := Boss.settle(Game.s, b)
	if r.is_empty(): return
	if r.win: Game.stars(2)
	Game.save()
	Game.main.close_all()
	Sfx.play("win" if r.win else "lose")
	var v := UI.sheet(Game.t("이겼어요!", "Victory!") if r.win else Game.t("졌어요", "Defeated"), 860, false)
	v.add_child(UI.para(Game.t("%d턴 만에 %s를 쓰러뜨렸어요.", "Took %d turns to beat %s.") % [b.turn, Game.card(b.boss.id)] if r.win else Game.t("%s의 체력이 %s 남았어요. 속성이 유리한 카드나 방어·회복 스킬을 챙겨 보세요.", "%s had %s health left. Try cards with a good element, or guard and heal skills.") % [Game.card(b.boss.id), Game.fmt(b.boss.hp)], 28, UI.TEXT, 780))
	if r.got > 0:
		var c := UI.hbox(12)
		c.add_child(Glyph.new("coin", 40))
		c.add_child(UI.label("+%d" % r.got, 44, UI.GOLD, UI.bold))
		c.add_child(UI.label(Game.t("첫 승리 보상", "First win reward") if r.first else Game.t("다시 이긴 보상", "Replay reward"), 24, UI.DIM))
		v.add_child(c)
	var f := UI.hbox(16)
	f.alignment = BoxContainer.ALIGNMENT_END
	f.add_child(UI.button(Game.t("덱 고치기", "Edit deck"), func(): Game.go("duel_setup", {"stage": b.stage}), "", 200, 84))
	if Game.s.coins >= Album.PACK: f.add_child(UI.button(Game.t("카드팩 열기", "Open a pack"), func(): Game.go("packs"), "", 220, 84))
	if r.win and b.stage < 30: f.add_child(UI.button(Game.t("다음 스테이지", "Next stage"), func(): Game.go("summon", {"stage": b.stage + 1}), "Primary", 260, 84))
	else: f.add_child(UI.button(Game.t("다시 하기", "Try again"), func(): Game.go("summon", {"stage": b.stage}), "Primary", 220, 84))
	v.add_child(f)
