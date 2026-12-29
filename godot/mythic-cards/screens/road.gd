extends Control
## 신화 원정: pick a road, then walk it left to right to the boss.
var args := {}
var body := Control.new()
var pick := 0

func _ready() -> void:
	pick = maxi(0, DB.reg_ids.find(Game.s.region))
	body.set_anchors_preset(PRESET_FULL_RECT)
	body.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(body)
	fill()

func back() -> void: Game.go("hub")

func fill() -> void:
	for q in body.get_children():
		body.remove_child(q)
		q.queue_free()
	if Game.run.is_empty(): _chooser()
	else: _map()

# ---------- choosing a road ----------
func _chooser() -> void:
	UI.top_bar(body, Game.t("신화 원정", "Expedition"), back)
	var d := Game.today()
	var s: Dictionary = Game.s
	var root := UI.hbox(24)
	UI.pin(root, 0, 0, 1, 1, 48, 122, -48, -40)
	body.add_child(root)
	var left := UI.vbox(24)
	left.custom_minimum_size.x = 700
	root.add_child(left)
	var dp := Expedition.daily_plan(d)
	var open := Expedition.daily_open(s, d)
	left.add_child(_event_card(Game.t("오늘의 원정", "Daily road"), dp, Game.t("모두 같은 길을 하루 한 번 걸어요. 완주하면 150코인과 보스 카드를 받아요.", "One try a day on the same road for everyone. Finish it for 150 coins and the boss card."),
		Game.t("오늘의 원정 떠나기", "Start daily road") if open else Game.t("오늘은 완주했어요", "Cleared today") if s.daily.won else Game.t("내일 새 길이 열려요", "A new road opens tomorrow"), open, func(): _begin(Expedition.start_daily(s, Game.today()))))
	var wk := Expedition.next_weekend(d)
	var wo := Expedition.weekend_open(s, d)
	var days := roundi((Time.get_unix_time_from_datetime_string(wk) - Time.get_unix_time_from_datetime_string(d)) / 86400.0)
	left.add_child(_event_card(Game.t("주말 보스", "Weekend boss"), Expedition.weekend_plan(wk), Game.t("토·일에만 열리는 험한 길이에요. 이기면 황금 팩을 받아요.", "A harder road, open Saturday and Sunday. Win a golden pack."),
		Game.t("주말 보스에게 도전", "Challenge the boss") if wo else Game.t("%d일 뒤에 열려요", "Opens in %d days") % days if days > 0 else Game.t("이번 도전은 끝났어요", "No tries left today"), wo, func(): _begin(Expedition.start_weekend(s, Game.today()))))
	## the ten regions
	var p := UI.panel()
	p.size_flags_horizontal = SIZE_EXPAND_FILL
	root.add_child(p)
	var v := UI.vbox(16)
	p.add_child(v)
	v.add_child(UI.label(Game.t("지역 원정", "Regional roads"), 34, UI.GOLD, UI.display))
	v.add_child(UI.para(Game.t("갈림길을 골라 여섯 구간을 지나면 그 지역의 신화 카드가 기다려요. 완주할 때마다 길이 험해지고 보상도 커져요.", "Choose your way through six stretches to the region's mythic card. Each clear makes the road harder and the reward bigger."), 24, UI.DIM, 980))
	v.add_child(UI.grow())
	var g := GridContainer.new()
	g.columns = 5
	g.add_theme_constant_override("h_separation", 30)
	g.add_theme_constant_override("v_separation", 58)
	g.size_flags_horizontal = SIZE_SHRINK_CENTER
	for i in 10:
		var c: Dictionary = DB.by_reg[DB.reg_ids[i]][-1]
		var n: int = s.runClear.get(c.reg, 0)
		var q := CardView.make(c.id, 168, {"plain": true, "chosen": i == pick, "note": Game.nm(DB.region(c.reg)) + ("  ✓%d" % n if n else "")})
		q.picked.connect(func(_v):
			pick = i
			s.region = DB.reg_ids[i]
			for k in 10:
				g.get_child(k).chosen = k == i
				g.get_child(k).queue_redraw()
			_start_row(v))
		g.add_child(q)
	v.add_child(g)
	v.add_child(UI.grow())
	_start_row(v)
	UI.tip("road", Game.t("신화 원정", "Expedition"), [Game.t("왼쪽에서 오른쪽으로 가요. 빛나는 칸 중에서 다음 칸을 골라요.", "You travel left to right. Choose one of the glowing stops."), Game.t("전투에서 이기면 엽전을 받고, 상인에게 부적을 사면 이번 원정 내내 강해져요.", "Win battles for road coins. Charms from the merchant last the whole expedition."), Game.t("전투에서 지면 원정이 끝나요. 언제든 나갔다가 이어서 할 수 있어요.", "Losing a battle ends the expedition. You can leave any time and continue later.")])

func _start_row(v: VBoxContainer) -> void:
	var old := v.get_node_or_null("Start")
	if old:
		v.remove_child(old)
		old.queue_free()
	var h := UI.hbox(20)
	h.name = "Start"
	var reg: String = DB.reg_ids[pick]
	var d := Expedition.diff(Game.s, reg)
	var t := UI.vbox(2)
	t.size_flags_horizontal = SIZE_EXPAND_FILL
	t.add_child(UI.label(Game.t("%s · 험난함 %d", "%s · difficulty %d") % [Game.nm(DB.region(reg)), d + 1], 28, UI.TEXT, UI.bold))
	t.add_child(UI.label(Game.t("완주하면 %d코인", "Clear it for %d coins") % Expedition.reward(d, not Game.s.runClear.has(reg)), 24, UI.GOLD))
	h.add_child(t)
	h.add_child(UI.button(Game.t("원정 떠나기", "Set out"), func(): _begin(Expedition.start(Game.s, Game.rng, DB.reg_ids[pick])), "Primary", 320, 88))
	v.add_child(h)

func _event_card(title: String, plan: Dictionary, text: String, act: String, on: bool, fn: Callable) -> Control:
	var p := UI.panel(Color(UI.GOLD, 0.6) if on else UI.LINE)
	p.size_flags_vertical = SIZE_EXPAND_FILL
	var h := UI.hbox(26)
	p.add_child(h)
	var c := CardView.make(plan.boss, 226, {"plain": true, "dim": not on, "size_flags_vertical": SIZE_SHRINK_CENTER})
	c.picked.connect(func(_v): Detail.open(plan.boss))
	h.add_child(c)
	var v := UI.vbox(12)
	v.size_flags_horizontal = SIZE_EXPAND_FILL
	h.add_child(v)
	v.add_child(UI.label(title, 34, UI.GOLD, UI.display))
	v.add_child(UI.label(Game.nm(DB.region(plan.reg)) + " · " + Game.card(plan.boss), 26, UI.TEXT, UI.bold))
	v.add_child(UI.para(text, 24, UI.DIM, 380))
	v.add_child(UI.grow())
	var b := UI.button(act, fn, "", 0, 76)
	b.disabled = not on
	v.add_child(b)
	return p

func _begin(run: Dictionary) -> void:
	if run.is_empty(): return
	Game.run = run
	Game.save()
	Sfx.play("step")
	fill()

# ---------- the road ----------
func _map() -> void:
	var run: Dictionary = Game.run
	var name := Game.t("오늘의 원정", "Daily road") if run.daily != "" else Game.t("주말 보스", "Weekend boss") if run.weekend != "" else Game.nm(DB.region(run.reg))
	var gold := UI.hbox(10)
	gold.add_child(Glyph.new("shop", 30, UI.GOLD))
	gold.add_child(UI.label(Game.t("엽전 %d", "Road coins %d") % run.gold, 28, UI.GOLD, UI.bold))
	UI.top_bar(body, name, back, [UI.button(Game.t("원정 그만두기", "Give up"), _give_up), gold])
	var m := RoadMap.new()
	m.run = run
	UI.pin(m, 0, 0, 1, 1, 70, 120, -70, -260)
	m.chosen.connect(_step)
	body.add_child(m)
	var p := UI.panel(UI.LINE, UI.PANEL, 20)
	UI.pin(p, 0, 1, 1, 1, 48, -236, -48, -40)
	body.add_child(p)
	var h := UI.hbox(30)
	p.add_child(h)
	var tx := UI.vbox(8)
	tx.custom_minimum_size.x = 560
	h.add_child(tx)
	tx.add_child(UI.label(Game.t("%d / 7 구간", "Stretch %d / 7") % (run.row + 1), 30, UI.TEXT, UI.display))
	var next := []
	var nx: Dictionary = run.next
	if nx.has("hpMul"): next.append(Game.t("상대 체력 +%d%%", "foe health +%d%%") % roundi((nx.hpMul - 1) * 100))
	if nx.has("plusPlay"): next.append(Game.t("내기 +1", "+1 play"))
	if nx.has("plusSwap"): next.append(Game.t("교체 +%d", "+%d swaps") % nx.plusSwap)
	if nx.has("chipBoost"): next.append(Game.t("칩 ×%.1f", "chips ×%.1f") % nx.chipBoost)
	tx.add_child(UI.para(Game.t("다음 전투: ", "Next battle: ") + ", ".join(next) if next.size() else Game.t("빛나는 칸을 골라 앞으로 가요.", "Choose a glowing stop to move on."), 24, UI.MINT if next.size() else UI.DIM, 540))
	h.add_child(VSeparator.new())
	h.add_child(Relics.row(run.relics, 1))
	if run.fight != null: _resume.call_deferred()
	elif run.shop != null: _shop.call_deferred()
	elif run.event != null: _event.call_deferred(run.event)
	elif run.row >= 0 and run.map[run.row][run.col].t == "spring" and not run.get("rested", false): _event.call_deferred("")

func _resume() -> void: Game.go("fight", {"round": Expedition.fight_round(Game.s, Game.run, _rng())})

## Daily and weekend roads deal the same foes and goods to everyone.
func _rng() -> Rng:
	var r: Dictionary = Game.run
	return Rng.new((r.seed + r.row * 101 + r.col * 7) & Rng.M) if r.seed else Game.rng

func _step(col: int) -> void:
	var o := Expedition.step(Game.s, Game.run, col, Game.rng)
	if o.is_empty(): return
	Game.run.rested = o.kind != "spring"
	Game.save()
	Sfx.play("step")
	if o.kind == "fight": Game.go("fight", {"round": o.round})
	else: fill()

func _shop() -> void:
	var run: Dictionary = Game.run
	var v := UI.sheet(Game.t("상인", "Merchant"), 1000, false)
	v.add_child(UI.label(Game.t("엽전 %d", "Road coins %d") % run.gold, 28, UI.GOLD, UI.bold))
	var sh: Sheet = v.get_meta("sheet")
	for id in run.shop:
		var r: Dictionary = DB.g.relics[id]
		var rid: String = id
		var h := UI.hbox(20)
		h.add_child(Relics.icon(id, 64))
		var t := UI.vbox(2)
		t.size_flags_horizontal = SIZE_EXPAND_FILL
		t.add_child(UI.label(Game.nm(r), 28, UI.TEXT, UI.bold))
		t.add_child(UI.label(r.kd if Game.ko() else r.ed, 24, UI.DIM))
		h.add_child(t)
		var b := UI.button(Game.t("엽전 %d", "%d coins") % r.price, func():
			if Expedition.buy(run, rid):
				Sfx.play("coin")
				Game.save()
				sh.queue_free()
				fill(), "", 190, 72)
		b.disabled = run.gold < r.price
		h.add_child(b)
		v.add_child(h)
	if run.shop.is_empty(): v.add_child(UI.label(Game.t("다 팔렸어요", "Sold out"), 26, UI.DIM))
	var ok := UI.button(Game.t("길을 떠나기", "Move on"), func():
		run.shop = null
		Game.save()
		sh.queue_free()
		fill(), "Primary", 260)
	ok.size_flags_horizontal = SIZE_SHRINK_END
	v.add_child(ok)

func _event(id: String) -> void:
	var run: Dictionary = Game.run
	var x: Dictionary = DB.g.event_text.get(id, {"t": ["맑은 샘", "A clear spring"], "b": ["잠시 쉬어 가요. 물소리에 마음이 가벼워져요.", "Rest a while. The sound of water lifts you."], "a": ["물을 마신다 · 다음 전투 내기 +1", "Drink · +1 play next battle"], "b2": ["바닥의 엽전을 줍는다 · 엽전 +20", "Pick up the coins · +20 road coins"]})
	var k := 0 if Game.ko() else 1
	var v := UI.sheet(x.t[k], 860, false)
	var sh: Sheet = v.get_meta("sheet")
	v.add_child(UI.para(x.b[k], 28, UI.TEXT, 780))
	for q in [["a", x.a[k]], ["b", x.b2[k]]]:
		var which: String = q[0]
		var b := UI.button(q[1], func():
			var o := Expedition.choose(run, which, Game.rng)
			if not o.ok: return
			run.rested = true
			Game.save()
			Sfx.play("buff")
			sh.queue_free()
			fill()
			if o.relic != "": UI.toast(Game.t("부적을 얻었어요: %s", "Charm found: %s") % Game.nm(DB.g.relics[o.relic]), UI.GOLD), "Primary" if which == "a" else "", 0, 84)
		b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		b.disabled = run.gold + Expedition.effect(run, which).get("gold", 0) < 0
		v.add_child(b)

func _give_up() -> void:
	UI.confirm(Game.t("원정을 그만둘까요? 지금까지 모은 부적과 엽전이 사라지고 보상은 없어요.", "Give up this expedition? Its charms and road coins are lost, with no reward."), Game.t("그만두기", "Give up"), func():
		Game.run = {}
		Game.save()
		fill(), true)

## Stops and the lines between them. Lines are drawn under the stops.
class RoadMap extends Control:
	signal chosen(col: int)
	var run: Dictionary
	var nodes: Array = []
	func _ready() -> void:
		mouse_filter = MOUSE_FILTER_IGNORE
		var open := Expedition.choices(run)
		var names := {"fight": Game.t("전투", "Battle"), "event": Game.t("사건", "Event"), "shop": Game.t("상인", "Merchant"), "spring": Game.t("샘", "Spring"), "boss": Game.t("보스", "Boss")}
		for r in run.map.size():
			var row: Array = []
			for c in run.map[r].size():
				var n: Dictionary = run.map[r][c]
				var next: bool = r == run.row + 1 and open.has(c)
				var here: bool = r == run.row and c == run.col
				var walked: bool = r < run.path.size() and run.path[r] == c
				var w := 210 if n.t == "boss" else 150
				var b := UI.button("", func(): chosen.emit(c), "", w, w * 0.78)
				b.size = b.custom_minimum_size
				b.disabled = not next
				b.focus_mode = Control.FOCUS_ALL if next else Control.FOCUS_NONE
				var tone := UI.GOLD if next or n.t == "boss" else UI.MINT if walked else Color(0.62, 0.58, 0.72)
				var sb := UI.box(Color("#2b2140") if next else Color("#152a26") if walked else Color("#14121f"), tone if next or walked else Color(tone, 0.45), 20, 4 if next or here else 2, 6)
				if next:
					sb.shadow_color = Color(UI.GOLD, 0.45)
					sb.shadow_size = 18
					b.set_meta("primary", true)
				for k in ["normal", "disabled", "pressed"]: b.add_theme_stylebox_override(k, sb)
				var hv: StyleBoxFlat = sb.duplicate()
				hv.bg_color = hv.bg_color.lightened(0.12)
				b.add_theme_stylebox_override("hover", hv)
				var v := UI.vbox(6)
				v.set_anchors_preset(PRESET_FULL_RECT)
				v.alignment = BoxContainer.ALIGNMENT_CENTER
				v.add_child(Glyph.new(n.t, 64 if n.t == "boss" else 44, tone))
				v.add_child(UI.label(names[n.t], 24, UI.TEXT if next or here or n.t == "boss" else tone, UI.bold, HORIZONTAL_ALIGNMENT_CENTER))
				b.add_child(v)
				if here:
					var t := PanelContainer.new()
					t.add_theme_stylebox_override("panel", UI.box(UI.MINT, Color.TRANSPARENT, 12, 0, 5))
					t.add_child(UI.label(Game.t("  지금 여기  ", "  You are here  "), 20, Color("#0c1210"), UI.bold))
					UI.pin(t, 0.5, 0, 0.5, 0, 0, -44, 0, -10)
					t.grow_horizontal = Control.GROW_DIRECTION_BOTH
					b.add_child(t)
				add_child(b)
				row.append(b)
			nodes.append(row)
		resized.connect(_place)
		_place()
	func _place() -> void:
		var cols := nodes.size()
		for r in cols:
			var k: int = nodes[r].size()
			for c in k:
				var b: Button = nodes[r][c]
				b.position = Vector2(lerpf(110, size.x - 130, r / float(cols - 1)), size.y * (0.5 + (c - (k - 1) / 2.0) * (0.32 if k > 2 else 0.40))) - b.size / 2
		queue_redraw()
	func _draw() -> void:
		for r in nodes.size() - 1:
			for c in nodes[r].size():
				for j in run.map[r][c].next:
					var a: Button = nodes[r][c]
					var z: Button = nodes[r + 1][j]
					var p := a.position + Vector2(a.size.x, a.size.y / 2)
					var q := z.position + Vector2(0, z.size.y / 2)
					var walked: bool = r + 1 < run.path.size() and run.path[r] == c and run.path[r + 1] == j
					var next: bool = r == run.row and c == run.col
					var pts := PackedVector2Array()
					for i in 17:
						var t := i / 16.0
						pts.append(Vector2(lerpf(p.x, q.x, t), lerpf(p.y, q.y, smoothstep(0.0, 1.0, t))))
					draw_polyline(pts, UI.MINT if walked else UI.GOLD if next else Color(0.62, 0.58, 0.72, 0.38), 6 if walked or next else 3, true)
