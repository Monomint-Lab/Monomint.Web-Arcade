extends Control
## The first screen: what to do next on the left, your own cards on the right.
var args := {}
var cards: Array = []
var t0 := 0.0

func _ready() -> void:
	var s: Dictionary = Game.s
	var menu := UI.vbox(14)
	UI.pin(menu, 0, 0, 0, 1, 96, 70, 736, -60)
	add_child(menu)
	menu.add_child(UI.label("MONOMINT", 22, UI.GOLD, UI.bold))
	menu.add_child(UI.label(Game.t("세계 신화 카드", "Mythic Cards"), 84 if Game.ko() else 78, UI.TEXT, UI.display))
	menu.add_child(UI.label(Game.t("열 곳의 신화, 카드 400장", "Ten mythologies, 400 cards"), 26, UI.DIM))
	menu.add_child(UI.grow())
	var own := Album.owned_count(s)
	var next := _next()
	var main := UI.button(next[0], next[1], "Primary", 0, 96)
	main.add_theme_font_size_override("font_size", 34)
	menu.add_child(main)
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 14)
	g.add_theme_constant_override("v_separation", 14)
	menu.add_child(g)
	for x in [
		[Game.t("카드팩", "Packs"), Game.t("코인 100부터", "From 100 coins"), "star", func(): Game.go("packs"), false],
		[Game.t("바인더", "Binder"), "%d / 400" % own, "shop", func(): Game.go("binder"), false],
		[Game.t("보스 대결", "Boss battle"), Game.t("%d / 30 스테이지", "Stage %d / 30") % s.stage, "fight", func(): Game.go("duel_setup"), false],
		[Game.t("신화 원정", "Expedition"), Game.t("진행 중 · 이어서 하기", "In progress · continue") if not Game.run.is_empty() else Game.t("오늘의 원정 열림", "Daily road open") if Expedition.daily_open(s, Game.today()) else Game.t("보스를 찾아가는 길", "A road to the boss"), "event", func(): Game.go("road"), Expedition.daily_open(s, Game.today())],
		[Game.t("목표와 보상", "Goals & rewards"), Game.t("받을 보상이 있어요", "Rewards waiting") if Game.has_alert() else Game.t("배지 %d / 30", "Badges %d / 30") % s.ach.size(), "check", func(): Game.go("goals"), Game.has_alert()],
		[Game.t("설정", "Settings"), Game.t("소리 · 언어 · 화면", "Sound · language"), "gear", UI.settings, false]]:
		g.add_child(_tile(x))
	menu.add_child(UI.grow())
	var foot := UI.label(Game.t("진짜 돈 결제 없음 · 저장은 이 기기에만", "No real-money purchases · saved on this device only"), 20, UI.DIM)
	menu.add_child(foot)

	var w := UI.wallet()
	UI.pin(w, 1, 0, 1, 0, -520, 34, -60, 90)
	w.alignment = BoxContainer.ALIGNMENT_END
	add_child(w)

	var stage := Control.new()
	UI.pin(stage, 0.68, 0.5, 0.68, 0.5)
	stage.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(stage)
	var ids: Array = s.deck.duplicate() if s.deck.size() == 5 else Duel.best_deck(s)
	var mine := ids.size() == 5
	if not mine: ids = ["gr40", "nor40", "kr40", "jp40", "mid40"]
	ids = [ids[3], ids[1], ids[0], ids[2], ids[4]]
	for i in [0, 4, 1, 3, 2]:
		var k: int = i - 2
		var c := CardView.make(ids[i], 330 - absi(k) * 34, {"plain": not mine})
		c.rest = Vector2(k * 185, absi(k) * 34 + 6)
		c.position = c.rest - c.size / 2
		c.rotation = k * 0.075
		c.focus_mode = FOCUS_NONE
		c.picked.connect(func(v: CardView):
			if mine: Detail.open(v.id, ids)
			else: Game.go("packs"))
		stage.add_child(c)
		cards.append(c)
		if not Game.opt.calm:
			c.modulate.a = 0
			var tw := c.create_tween()
			tw.tween_interval(0.05 * absi(k))
			tw.tween_property(c, "modulate:a", 1.0, 0.3)
	var cap := UI.label(Game.t("내 대표 덱", "Your deck") if mine else Game.t("이 카드들이 팩 속에서 기다려요", "These are waiting in the packs"), 26, UI.DIM, UI.display, HORIZONTAL_ALIGNMENT_CENTER)
	UI.pin(cap, 0.68, 0.5, 0.68, 0.5, -400, 300, 400, 340)
	add_child(cap)

## The loop in one button: collect, then play with what you collected.
func _next() -> Array:
	var s: Dictionary = Game.s
	if not Game.run.is_empty(): return [Game.t("원정 이어서 하기", "Continue expedition"), func(): Game.go("road")]
	if Album.owned_count(s) < 5: return [Game.t("첫 카드팩 열기" if s.packs == 0 else "카드팩 열기", "Open your first pack" if s.packs == 0 else "Open a pack"), func(): Game.go("packs")]
	if s.stage < 30 and (s.battles == 0 or s.coins < Album.PACK): return [Game.t("모은 카드로 대결하기", "Duel with your cards"), func(): Game.go("duel_setup")]
	if s.coins >= Album.PACK: return [Game.t("카드팩 열기", "Open a pack"), func(): Game.go("packs")]
	return [Game.t("신화 원정 떠나기", "Start an expedition"), func(): Game.go("road")]

func _tile(x: Array) -> Button:
	var b := UI.button("", x[3], "", 313, 112)
	var h := UI.hbox(18)
	UI.pin(h, 0, 0, 1, 1, 22, 0, -14, 0)
	h.add_child(Glyph.new(x[2], 36, UI.GOLD))
	var v := UI.vbox(2)
	v.size_flags_vertical = SIZE_SHRINK_CENTER
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	v.add_child(UI.label(x[0], 28, UI.TEXT, UI.bold))
	var sub := UI.label(x[1], 20, UI.MINT if x[4] else UI.DIM)
	sub.clip_text = true
	sub.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	v.add_child(sub)
	h.add_child(v)
	b.add_child(h)
	if x[4]:
		var dot := Glyph.new("star", 26, UI.MINT)
		UI.pin(dot, 1, 0, 1, 0, -34, 8, -8, 34)
		b.add_child(dot)
	return b

func _process(d: float) -> void:
	if Game.opt.calm: return
	t0 += d
	var m := (get_viewport().get_mouse_position() / get_viewport_rect().size - Vector2(0.5, 0.5)) * 2.0
	for i in cards.size():
		var c: CardView = cards[i]
		var depth := 1.0 + i * 0.35
		c.position = c.rest - c.size / 2 + Vector2(-m.x * 9 * depth, -m.y * 6 * depth + sin(t0 * 1.1 + c.rest.x * 0.01) * 5)
		if not c.is_hovered(): c.set_tilt(m)
