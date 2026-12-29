extends SceneTree
## godot --headless --path . -s tests/run.gd
## Runs the Godot rules with the web build's seeds and compares every result with tests/parity.json.
var bad := 0
var n := 0

func eq(a: Variant, b: Variant, what: String) -> void:
	n += 1
	if str(a) != str(b):
		bad += 1
		if bad < 12: printerr("FAIL ", what, "\n  godot ", str(a).substr(0, 400), "\n  web   ", str(b).substr(0, 400))

func _init() -> void:
	DB.ready()
	var P: Dictionary = DB.ints(JSON.parse_string(FileAccess.get_file_as_string("res://tests/parity.json")))
	eq(DB.all.size(), 400, "cards")
	for p in P.packs:
		var s := Album.new_state()
		var r := Rng.new(p.seed)
		s.coins = 100000
		for i in p.log.size():
			var o := Album.open_pack(s, r, DB.reg_ids[i % 3], p.kind == "premium", "2026-12-29")
			var t := " ".join(o.cards.map(func(x): return x.id + ("+" if x.is_new else "") + ("!" if x.guaranteed else "")))
			eq([t, o.completed], p.log[i], "pack %d/%d" % [p.seed, i])
		Album.clear_dupes(s, "kr", false)
		Album.clear_dupes(s, "jp", true)
		eq([s.coins, s.shards, Album.owned_count(s), Album.goals_ready(s)], [p.coins, p.shards, p.own, p.ready], "album totals")
		var back := Album.sanitize(DB.ints(JSON.parse_string(JSON.stringify(s))))
		eq(JSON.stringify(back, "", true), JSON.stringify(s, "", true), "save round trip")
	for i in 30:
		var g := Duel.stage(i + 1)
		eq([g.reg, g.ids, g.mult, Duel.reward(i + 1, true), Hand.target(i + 1)], P.stages[i].slice(0, 5), "stage %d" % (i + 1))
	for d in P.duels:
		var s := Album.new_state()
		for i in 400:
			if (i * 7 + d.k) % 5 < 2: s.owned[DB.all[i].id] = 1 + i % 9
		var r := Rng.new(d.seed)
		var pool := DB.all.filter(func(c): return Album.has(s, c.id))
		var deck: Array = []
		while deck.size() < 5:
			var c: Dictionary = pool[int(r.f() * pool.size())]
			if not deck.has(c.id): deck.append(c.id)
		eq(deck, d.deck, "deck")
		var b := Duel.start(deck, d.n, s)
		eq(b.p.team.map(func(u): return [u.max, u.atk]), d.first, "units")
		var ev: Array = []
		while b.over == "" and ev.size() < 9000:
			var mv := Duel.auto_move(b)
			var pv := Duel.preview(b, mv)
			ev.append([mv, pv.dmg, pv.heal])
			for w in ["p", "e"]:
				for e in Duel.turn(b, w, mv if w == "p" else Duel.auto_move(b, "e"), r) if b.over == "" else []: ev.append([e.t, e.who, e.get("amt", -1)])
		eq([ev, b.over, b.turn], [d.ev, d.over, d.turn], "duel %d" % d.k)
		var before: int = s.coins
		var first := Duel.settle(s, b)
		eq(s.coins - before, first.got, "duel pays")
		eq([Duel.settle(s, b), s.coins - before], [{}, first.got], "duel pays once")
	for c in P.codes:
		var s := Album.new_state()
		for i in 5: s.owned[c[0][i]] = c[1][i]
		eq(Duel.encode(s, c[0]), c[2], "deck code")
		eq(Duel.decode(c[2]), c[0], "deck code back")
		eq(Duel.decode(c[2].left(-1) + ("0" if c[2][-1] != "0" else "1")), [], "bad code")
	for x in P.runs: _run(x)
	for i in P.daily.size():
		var p := Expedition.daily_plan(P.daily[i][0])
		eq([P.daily[i][0], p.reg, p.boss, p.seed], P.daily[i], "daily")
		var w: Array = P.weekend[i]
		var wk := Expedition.next_weekend(w[0])
		var q := Expedition.weekend_plan(wk)
		eq([Expedition.weekend_key(w[0]), wk, q.reg, q.boss], [w[1] if w[1] != null else "", w[2], w[3], w[4]], "weekend")
	var s := Album.new_state()
	s.region = "gr"
	var r := Rng.new(5)
	for l in P.season:
		var got := Album.add_stars(s, 5, l[0])
		var a := Album.attend(s, r, l[0])
		var c := Album.claim_season(s, r, l[0])
		eq([l[0], got, a.day, a.coins, c.get("steps", 0), s.coins, s.shards, Album.season_left(l[0])], l, "season " + l[0])
	eq(Album.sanitize("junk").coins, 200, "junk save")
	eq(Album.sanitize({"coins": -5, "owned": {"kr01": "x", "zz": 3}, "deck": ["kr01"], "stage": 99}).stage, 30, "bad save")
	print("RESULT ", "PASS" if bad == 0 else "FAIL", " · ", n - bad, "/", n)
	quit(1 if bad else 0)

func _run(x: Dictionary) -> void:
	var s := Album.new_state()
	var r := Rng.new(900 + x.k)
	for i in 400:
		if (i * 11 + x.k) % 10 < 1 + x.k % 6: s.owned[DB.all[i].id] = 1 + i % 6
	if x.k % 5: s.runClear[x.reg] = x.k % 5
	var run := Expedition.start_daily(s, x.date) if x.k % 4 == 3 else Expedition.start(s, r, x.reg)
	var log: Array = [JSON.stringify(run.map, "", false)]
	x.log[0] = JSON.stringify(JSON.parse_string(x.log[0]), "", false).replace(".0", "")
	var guard := 0
	while run.over == "" and guard < 40:
		guard += 1
		var ch := Expedition.choices(run)
		var ev := Expedition.step(s, run, ch[int(r.f() * ch.size())], r)
		if ev.kind == "fight":
			var rd: Dictionary = ev.round
			log.append("fight|%s|%d|%s" % [rd.foe, rd.maxHp, " ".join(rd.hand.map(func(h): return h.id + ("~" if h.lent else "")))])
			while rd.over == "":
				if rd.swaps > 0 and r.f() < 0.4:
					Hand.swap(rd, [0, 2])
					continue
				var m := 1 + int(r.f() * mini(5, rd.hand.size()))
				var o := Hand.play(s, rd, range(m))
				log.append("%s|%d|%s|%d|%s|%d" % [o.hand, o.chips, str(o.mult).trim_suffix(".0"), o.total, " ".join(o.cards), o.steps.size()])
			if rd.over == "lose" and run.row < 5: rd.over = "win"
			var a := Expedition.after_fight(s, run, rd, r)
			log.append("after|%d|%d" % [a.gold, a.coins])
		elif ev.kind == "shop":
			var o0: String = ev.offer[0]
			log.append("shop|" + " ".join(ev.offer))
			if Expedition.buy(run, o0): log.append("buy|" + o0)
			run.shop = null
		else:
			log.append(ev.kind + "|" + ev.get("id", ""))
			var w := "a" if r.f() < 0.5 else "b"
			if not Expedition.choose(run, w, r).ok: Expedition.choose(run, "b" if w == "a" else "a", r)
			log.append("gold|%d|%s" % [run.gold, " ".join(run.relics)])
	for i in maxi(log.size(), x.log.size()):
		if i >= log.size() or i >= x.log.size() or log[i] != x.log[i]:
			eq(log[i] if i < log.size() else "-", x.log[i] if i < x.log.size() else "-", "run %d step %d" % [x.k, i])
			return
	eq([run.over, s.coins], [x.over, x.coins], "run %d" % x.k)
