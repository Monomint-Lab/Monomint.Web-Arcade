extends Control
## Choose a region, tear the foil, turn five cards over. Ten at once is ten ordinary packs.
var args := {}
var shelf := Control.new()
var bottom := VBoxContainer.new()
var bar: Control
var packs: Array = []
var at := 0
var stage: Control
var cards: Array = []
var results: Array = []
var info := VBoxContainer.new()
var turned := 0
var phase := "shelf"          ## shelf · tear · cards · done
var last := "basic"
var big: PackView
var foot := HBoxContainer.new()

func _ready() -> void:
	at = maxi(0, DB.reg_ids.find(args.get("reg", Game.s.region)))
	UI.pin(shelf, 0.5, 0.42, 0.5, 0.42)
	add_child(shelf)
	for i in 10:
		var p := PackView.make(DB.reg_ids[i], 330)
		p.focus_mode = FOCUS_NONE
		p.pressed.connect(func():
			if i == at: open("basic")
			else: _move(i))
		shelf.add_child(p)
		packs.append(p)
	for x in [[-1, "back"], [1, "next"]]:
		var k: int = x[0]
		var b := UI.button("", func(): _move(posmod(at + k, 10)), "", 76, 120)
		b.add_child(UI._centered(Glyph.new(x[1], 36)))
		b.name = "Arrow" + x[1]
		if k < 0: UI.pin(b, 0, 0.42, 0, 0.42, 60, -60, 136, 60)
		else: UI.pin(b, 1, 0.42, 1, 0.42, -136, -60, -60, 60)
		add_child(b)
	info.add_theme_constant_override("separation", 6)
	UI.pin(info, 0.5, 1, 0.5, 1, -500, -262, 500, -172)
	add_child(info)
	foot.add_theme_constant_override("separation", 20)
	foot.alignment = BoxContainer.ALIGNMENT_CENTER
	UI.pin(foot, 0, 1, 1, 1, 60, -150, -60, -58)
	add_child(foot)
	bar = UI.top_bar(self, Game.t("카드팩", "Packs"), back, [UI.button(Game.t("확률 보기", "Odds"), _odds)])
	_place(true)
	_shelf_ui()

func back() -> void:
	if phase in ["tear", "cards"]:
		flip_all()
		return
	if phase == "done": _to_shelf()
	else: Game.go("hub")

func _move(i: int) -> void:
	at = i
	Game.s.region = DB.reg_ids[at]
	Sfx.play("deal")
	_place(false)
	_shelf_ui()

func _place(now: bool) -> void:
	for i in 10:
		var p: PackView = packs[i]
		var k := posmod(i - at + 5, 10) - 5
		var a := absi(k)
		var to := Vector2(signi(k) * (0 if a == 0 else 300 + (a - 1) * 190), a * 14)
		var sc := 1.0 if a == 0 else 0.72 - (a - 1) * 0.12
		p.z_index = 10 - a
		p.visible = a <= 3
		var tint := Color.WHITE if a == 0 else Color(0.55, 0.53, 0.62).darkened(0.12 * (a - 1))
		if now or Game.opt.calm:
			p.position = to - p.size / 2
			p.scale = Vector2.ONE * sc
			p.modulate = tint
		else:
			var tw := p.create_tween().set_parallel().set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
			tw.tween_property(p, "position", to - p.size / 2, 0.3)
			tw.tween_property(p, "scale", Vector2.ONE * sc, 0.3)
			tw.tween_property(p, "modulate", tint, 0.3)

func _clear(c: Control) -> void:
	for q in c.get_children():
		c.remove_child(q)
		q.queue_free()

func _shelf_ui() -> void:
	var s: Dictionary = Game.s
	var reg: String = DB.reg_ids[at]
	var own := Album.owned_count(s, reg)
	_clear(info)
	_clear(foot)
	info.add_child(UI.label(Game.t("%s 모음집  %d / 40", "%s album  %d / 40") % [Game.nm(DB.region(reg)), own], 34, UI.TEXT, UI.display, HORIZONTAL_ALIGNMENT_CENTER))
	info.add_child(UI.label(Game.t("모음집을 완성했어요", "Album complete") if own == 40 else Game.t("늦어도 %d팩 안에 새 카드가 나와요", "A new card within %d packs, guaranteed") % (10 - s.sinceNew[reg]), 24, UI.DIM, null, HORIZONTAL_ALIGNMENT_CENTER))
	for x in [["gold", Game.t("황금 팩", "Golden pack"), 300, ""], ["basic", Game.t("카드팩 열기", "Open a pack"), 100, "Primary"], ["ten", Game.t("10팩 한 번에", "Ten packs"), 1000, ""]]:
		foot.add_child(_price_button(x[1], x[2], open.bind(x[0]), x[3]))
	if s.coins < Album.PACK:
		foot.add_child(UI.button(Game.t("대결로 코인 벌기" if own >= 5 or Album.owned_count(s) >= 5 else "보상 받기", "Earn coins in a duel" if Album.owned_count(s) >= 5 else "Claim rewards"), func(): Game.go("duel_setup" if Album.owned_count(s) >= 5 else "goals"), "", 0, 88))

func _price_button(name: String, cost: int, fn: Callable, kind: String) -> Button:
	var b := UI.button("%s   %s" % [name, Game.fmt(cost)], fn, kind, 340, 88)
	b.disabled = Game.s.coins < cost
	b.add_theme_constant_override("h_separation", 14)
	b.tooltip_text = Game.t("%s코인", "%s coins") % Game.fmt(cost)
	return b

func _odds() -> void:
	var v := UI.sheet(Game.t("카드 한 장이 나올 확률", "Odds for each card"), 860)
	var g := GridContainer.new()
	g.columns = 5
	g.add_theme_constant_override("h_separation", 46)
	g.add_theme_constant_override("v_separation", 12)
	for h in [Game.t("등급", "Rarity"), Game.t("기본 팩", "Basic"), Game.t("황금 팩", "Golden"), Game.t("판매", "Sale"), Game.t("조각", "Shards")]: g.add_child(UI.label(h, 22, UI.DIM))
	for i in 6:
		var r: Dictionary = DB.g.rarities[i]
		g.add_child(UI.label(Game.nm(r), 28, UI.RAR[i], UI.bold))
		for q in [str(r.rate) + "%", str(r.prem) + "%", str(r.sell), str(Album.SHARD_GET[i])]: g.add_child(UI.label(q, 28))
	v.add_child(g)
	v.add_child(UI.para(Game.t("한 팩에 5장이 들어 있어요. 새 카드가 없는 팩이 9번 이어지면 10번째 팩에서 못 모은 카드 1장이 꼭 나와요(지역마다 따로 셈). 10팩 한 번에 열기도 한 팩씩 여는 것과 확률이 같아요.", "Each pack holds 5 cards. After nine packs in a row with nothing new, the tenth always has a card you're missing (counted per region). Ten packs at once have the same odds as ten single packs."), 24, UI.DIM, 780))

func open(kind: String) -> void:
	if phase in ["tear", "cards"]: return
	var s: Dictionary = Game.s
	var reg: String = DB.reg_ids[at]
	s.region = reg
	last = kind
	var before: Dictionary = s.owned.duplicate()
	if kind == "ten": results = Album.open_ten(s, Game.rng, reg, Game.today())
	else:
		var p := Album.open_pack(s, Game.rng, reg, kind == "gold", Game.today())
		results = [p] if not p.is_empty() else []
	if results.is_empty(): return
	Game.stars(1)
	Game.save()          ## banked before the show: closing the game now loses nothing
	show_results(before)

func show_results(before: Dictionary) -> void:
	phase = "tear"
	_clear(info)
	_clear(foot)
	for n in ["Arrowback", "Arrownext"]: get_node(n).visible = false
	bar.visible = false
	shelf.visible = false
	if stage: stage.queue_free()
	stage = Control.new()
	UI.pin(stage, 0.5, 0.5, 0.5, 0.5)
	add_child(stage)
	cards = []
	turned = 0
	big = PackView.make(results[0].reg, 420, results[0].gold)
	big.position = -big.size / 2
	stage.add_child(big)
	big.swipeable = true
	big.button_mask = 0            ## the mouse and a finger tear by swiping; keys press it
	big.pressed.connect(big.finish)
	big.opened.connect(_tear.bind(before))
	big.grab_focus()
	foot.add_child(UI.label(Game.t("팩 윗부분을 옆으로 밀어서 뜯어요", "Swipe across the top to tear it open"), 28, UI.DIM))
	if not Game.opt.calm:
		var tw := big.create_tween()
		tw.tween_property(big, "scale", Vector2.ONE, 0.35).from(Vector2.ONE * 0.75).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
		var idle := big.create_tween().set_loops()
		idle.tween_property(big, "rotation", 0.018, 1.2).set_trans(Tween.TRANS_SINE)
		idle.tween_property(big, "rotation", -0.018, 1.2).set_trans(Tween.TRANS_SINE)
		var hand := Hint.new()
		hand.pack = big
		big.add_child(hand)

func _all_cards() -> Array:
	var out: Array = []
	for p in results: out.append_array(p.cards)
	if results.size() > 1: out = DB.stable_sort(out, func(a, b): return DB.by_id[a.id].tier < DB.by_id[b.id].tier)
	return out

func _tear(before: Dictionary) -> void:
	if phase != "tear": return
	phase = "cards"
	big.disabled = true
	_clear(foot)
	var list := _all_cards()
	var top_tier: int = DB.by_id[list[-1].id].tier
	var tw := create_tween()
	if top_tier >= 3 and not Game.opt.calm:    ## the pack trembles when something rare is inside
		Sfx.play("charge")
		for i in 16: tw.tween_property(big, "position", -big.size / 2 + Vector2(randf_range(-1, 1), randf_range(-1, 1)) * (3 + i * 0.8), 0.045)
		tw.parallel().tween_property(big, "modulate", UI.RAR[top_tier].lightened(0.2) * 1.5, 0.05)
	tw.tween_callback(func(): big.tear())
	tw.tween_interval(0.05 if Game.opt.calm else 0.42)
	tw.tween_callback(func():
		var mouth := stage.global_position + Vector2(0, -260)
		Fx.flash(UI.RAR[top_tier].lightened(0.4), 0.25 + top_tier * 0.09, 0.45)
		Fx.rays(mouth, UI.RAR[top_tier].lightened(0.15), 700 + top_tier * 150, 1.1)
		Fx.impact(mouth, "spirit", UI.RAR[top_tier], 0.8 + top_tier * 0.12)
		UI.burst(mouth, UI.RAR[top_tier], 46, 760)
		var out := big.create_tween().set_parallel()
		out.tween_property(big, "position:y", 900.0, 0.35).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_CUBIC)
		out.tween_property(big, "modulate:a", 0.0, 0.35)
		_deal(list, before))

func _deal(list: Array, before: Dictionary) -> void:
	var many := list.size() > 5
	var seen := {}
	for i in list.size():
		var x: Dictionary = list[i]
		var w := 126.0 if many else 300.0
		var c := CardView.make(x.id, w, {"face_down": true, "plain": true})
		if x.is_new:
			c.set_meta("tag", ["NEW", UI.MINT])
		else: c.set_meta("tag", [Game.t("중복", "Spare"), Color("#a79fbd")])
		c.set_meta("tier", DB.by_id[x.id].tier)
		if many: c.rest = Vector2((i % 13 - (6.0 if i < 39 else 5.0)) * 140, (i / 13 - 1.5) * 190 - 34)
		else: c.rest = Vector2((i - 2) * 334, -40)
		c.position = Vector2(0, 700)
		stage.add_child(c)
		cards.append(c)
		c.picked.connect(_pick)
		var tw: Tween = c.create_tween()
		tw.tween_interval(i * (0.012 if many else 0.09))
		tw.tween_callback(func(): if not many or i % 5 == 0: Sfx.play("deal", randf_range(0.9, 1.1)))
		tw.tween_property(c, "position", c.rest - c.size / 2, 0.02 if Game.opt.calm else 0.34).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_BACK)
	foot.add_child(UI.label(Game.t("카드를 눌러 뒤집어요", "Press a card to turn it over"), 28, UI.DIM))
	foot.add_child(UI.button(Game.t("모두 뒤집기", "Turn all"), flip_all, "", 260, 80))
	await get_tree().create_timer(0.1 if Game.opt.calm else 0.75).timeout
	if not is_inside_tree() or phase != "cards": return
	if get_viewport().gui_get_focus_owner() == null and Input.get_connected_joypads().size() > 0: cards[0].grab_focus()
	for c in cards:           ## a glow on the back before the turn: something rare is here
		if c.get_meta("tier") >= 2 and c.face_down: _glow(c)

func _glow(c: CardView) -> void:
	var t: int = c.get_meta("tier")
	var g := Panel.new()
	g.mouse_filter = MOUSE_FILTER_IGNORE
	g.show_behind_parent = true
	g.name = "Glow"
	g.set_anchors_preset(PRESET_FULL_RECT)
	var sb := UI.box(Color(UI.RAR[t], 0.5), Color.TRANSPARENT, 18, 0, 0)
	sb.shadow_color = Color(UI.RAR[t], 0.55)
	sb.shadow_size = 14 + t * 9
	g.add_theme_stylebox_override("panel", sb)
	c.add_child(g)
	if not Game.opt.calm:
		var tw := g.create_tween().set_loops()
		tw.tween_property(g, "modulate:a", 0.35, 0.6)
		tw.tween_property(g, "modulate:a", 1.0, 0.6)

func _pick(c: CardView) -> void:
	if c.face_down: _turn(c, true)
	elif phase == "done": Detail.open(c.id, cards.map(func(x): return x.id).reduce(func(a, x): return a if a.has(x) else a + [x], []), _summary)

func _turn(c: CardView, loud: bool) -> void:
	if not c.face_down or c.has_meta("turning"): return
	c.set_meta("turning", true)
	turned += 1
	var t: int = c.get_meta("tier")
	c.flip(false)
	if loud: Sfx.play("flip")
	var tw: Tween = c.create_tween()
	tw.tween_interval(0.02 if Game.opt.calm else 0.15)
	tw.tween_callback(func():
		var tag: Array = c.get_meta("tag")
		c.badge = tag[0]
		c.badge_color = tag[1]
		c.top.queue_redraw()
		if loud or t >= 3: Sfx.play("rar%d" % t)
		if t >= 2 and (loud or t >= 3): UI.burst(c.global_position + c.size / 2, UI.RAR[t], 18 + t * 16, 300 + t * 130)
		if t >= 4:
			UI.shake(stage_holder(), 10 + t * 2)
			UI.float_text(Vector2(get_viewport_rect().size.x / 2, 120), UI.rarity(t) + "!", UI.RAR[t], 72))
	if turned >= cards.size():
		tw.tween_interval(0.05 if Game.opt.calm else 0.7)
		tw.tween_callback(_summary)

func stage_holder() -> Control: return self

func flip_all() -> void:
	if phase == "tear": return
	var i := 0
	for c in cards:
		if c.face_down and not c.has_meta("turning"):
			var card: CardView = c
			var rare: bool = c.get_meta("tier") >= 3
			var tw: Tween = c.create_tween()
			tw.tween_interval(0.0 if Game.opt.calm else i * (0.02 if cards.size() > 5 else 0.12) + (0.25 if rare else 0.0))
			tw.tween_callback(func(): _turn(card, rare or cards.size() <= 5))
			i += 1

func _summary() -> void:
	phase = "done"
	var s: Dictionary = Game.s
	var reg: String = results[0].reg
	var fresh := 0
	var guar := 0
	var done := false
	for p in results:
		for x in p.cards: fresh += int(x.is_new)
		guar += int(p.guaranteed)
		done = done or p.completed
	_clear(info)
	_clear(foot)
	bar.visible = true
	if cards.size() <= 5: UI.pin(info, 0.5, 1, 0.5, 1, -600, -262, 600, -172)
	var parts := [Game.t("새 카드 %d장", "%d new") % fresh, Game.t("중복 %d장", "%d spare") % (cards.size() - fresh)]
	if guar: parts.append(Game.t("새 카드 보장 적용", "Guarantee used"))
	var line := " · ".join(parts) + Game.t("   |   %s 모음집 %d / 40", "   |   %s album %d / 40") % [Game.nm(DB.region(reg)), Album.owned_count(s, reg)]
	if cards.size() <= 5: info.add_child(UI.label(line, 28, UI.TEXT, UI.display, HORIZONTAL_ALIGNMENT_CENTER))
	foot.add_child(UI.button(Game.t("바인더 보기", "See binder"), func(): Game.go("binder", {"reg": reg}), "", 240, 84))
	var cost: int = {"basic": 100, "gold": 300, "ten": 1000}.get(last, 100)
	var again: bool = s.coins >= cost
	var able := Album.owned_count(s) >= 5
	foot.add_child(UI.button(Game.t("이 카드들로 대결하기", "Duel with these"), _duel, "Primary" if able and not again else "", 340, 84))
	foot.get_child(-1).disabled = not able
	if again: foot.add_child(_price_button(Game.t("한 번 더", "Again"), cost, open.bind(last), "Primary"))
	foot.add_child(UI.button(Game.t("팩 고르기", "Choose a pack"), _to_shelf, "", 220, 84))
	if cards.size() > 5: foot.add_child(UI.label(parts[0] + " · " + parts[1], 26, UI.MINT, UI.bold))
	if done and not has_meta("told" + reg):
		set_meta("told" + reg, true)
		Sfx.play("win")
		var v := UI.sheet(Game.t("%s 모음집 완성!", "%s album complete!") % Game.nm(DB.region(reg)), 720)
		var cc := CenterContainer.new()
		cc.add_child(CardView.make("k" + reg, 300, {"plain": true}))
		v.add_child(cc)
		v.add_child(UI.label(Game.t("500코인과 완성 기념 카드를 받았어요", "You received 500 coins and a keepsake card"), 28, UI.TEXT, null, HORIZONTAL_ALIGNMENT_CENTER))

## Best five you own, with this pack's strongest card in front if it earned a place.
func _duel() -> void:
	var deck := Duel.best_deck(Game.s)
	var mine := cards.map(func(c): return c.id).filter(func(id): return not DB.by_id[id].keep)
	mine.sort_custom(func(a, b): return DB.by_id[a].atk * 2 + DB.by_id[a].hp > DB.by_id[b].atk * 2 + DB.by_id[b].hp)
	if not deck.has(mine[0]): deck[4] = mine[0]
	deck.erase(mine[0])
	deck.push_front(mine[0])
	Game.s.deck = deck
	Game.save()
	Game.go("duel_setup")

func _to_shelf() -> void:
	phase = "shelf"
	if stage: stage.queue_free()
	stage = null
	bar.visible = true
	shelf.visible = true
	for n in ["Arrowback", "Arrownext"]: get_node(n).visible = true
	for p in packs: p.refresh()
	_shelf_ui()

func _unhandled_input(e: InputEvent) -> void:
	if phase == "shelf" and Game.main.top_sheet() == null:
		if e.is_action_pressed("ui_page_up") or (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_WHEEL_UP): _move(posmod(at - 1, 10))
		elif e.is_action_pressed("ui_page_down") or (e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_WHEEL_DOWN): _move(posmod(at + 1, 10))

## A light that shows the swipe, until the first touch.
class Hint extends Node2D:
	var pack: PackView
	var t := 0.0
	func _process(d: float) -> void:
		t += d
		visible = pack.peel <= 0.0
		queue_redraw()
	func _draw() -> void:
		var k := fmod(t / 1.3, 1.0)
		var y := pack.size.y * PackView.CUT
		for i in 8:
			var x := pack.size.x * (0.08 + maxf(0.0, k - i * 0.035) * 0.84)
			draw_circle(Vector2(x, y), 17 - i * 1.8, Color(1, 0.95, 0.75, (0.85 - i * 0.1) * sin(k * PI)), true, -1, true)
