class_name Expedition
extends RefCounted
## 신화 원정: a branching road through one region to its boss. Port of poker.js.
const ROWS := 6
const DAILY_COINS := 150

static func diff(s: Dictionary, reg: String) -> int:
	return mini(9, s.runClear.get(reg, 0))

static func reward(d: int, first: bool) -> int:
	return 100 + 25 * d + (80 if first else 0)

static func make_map(r: Rng) -> Array:
	var rows: Array = []
	for k in ROWS:
		var w := 1
		if k > 0: w = 2 + (1 if r.f() < 0.5 else 0)
		var row: Array = []
		for i in w:
			var t := "fight"
			if k > 0:
				var x := r.f()
				t = "fight" if x < 0.48 else "event" if x < 0.72 else "shop" if x < 0.88 else "spring"
			row.append({"t": t, "next": []})
		rows.append(row)
	if not rows[3].any(func(n): return n.t == "shop"): rows[3][-1].t = "shop"
	if not rows[ROWS - 1].any(func(n): return n.t == "fight"): rows[ROWS - 1][0].t = "fight"
	rows.append([{"t": "boss", "next": []}])
	for q in rows.size() - 1:
		var a: Array = rows[q]
		var b: Array = rows[q + 1]
		for i in a.size():
			var pos: float = (b.size() - 1) / 2.0 if a.size() == 1 else i * (b.size() - 1) / float(a.size() - 1)
			var lo := floori(pos)
			var hi := ceili(pos)
			a[i].next = [lo] if lo == hi else [lo, hi]
			if b.size() > a.size() and r.f() < 0.5 and hi + 1 < b.size() and a.size() > 1: a[i].next.append(hi + 1)
		for j in b.size():
			if not a.any(func(n): return n.next.has(j)):
				a[mini(a.size() - 1, Rng.jround(j * (a.size() - 1) / float(maxi(1, b.size() - 1))))].next.append(j)
		for n in a: n.next.sort()
	return rows

static func _new(reg: String, d: int, map: Array, extra := {}) -> Dictionary:
	var run := {"v": 1, "reg": reg, "d": d, "map": map, "row": -1, "col": 0, "gold": 20, "relics": [], "next": {}, "over": "", "shop": null, "event": null,
		"fights": 0, "fight": null, "daily": "", "weekend": "", "boss": "", "seed": 0, "path": []}
	run.merge(extra, true)
	return run

static func start(s: Dictionary, r: Rng, reg: String) -> Dictionary:
	return _new(reg, diff(s, reg), make_map(r))

static func daily_plan(date: String) -> Dictionary:
	var h := Rng.hash_str("monomint-daily-" + date)
	var reg: String = DB.reg_ids[h % 10]
	var pool: Array = DB.by_reg[reg].filter(func(c): return c.tier >= 2 and c.tier <= 4)
	return {"reg": reg, "boss": pool[(h >> 7) % pool.size()].id, "seed": h}

static func daily_open(s: Dictionary, date: String) -> bool:
	return s.daily == null or s.daily.date != date

static func start_daily(s: Dictionary, date: String) -> Dictionary:
	if not daily_open(s, date): return {}
	var p := daily_plan(date)
	s.daily = {"date": date, "best": 0, "won": false}
	return _new(p.reg, 2, make_map(Rng.new(p.seed)), {"daily": date, "boss": p.boss, "seed": p.seed})

static func _shift(date: String, days: int) -> String:
	return Time.get_date_string_from_unix_time(int(Time.get_unix_time_from_datetime_string(date)) + days * 86400)

static func _dow(date: String) -> int:
	return Time.get_datetime_dict_from_datetime_string(date, true).weekday

## The Saturday of the weekend this date is in, or "" on a weekday.
static func weekend_key(date: String) -> String:
	var w := _dow(date)
	return date if w == 6 else _shift(date, -1) if w == 0 else ""

static func next_weekend(date: String) -> String:
	var k := weekend_key(date)
	return k if k != "" else _shift(date, 6 - _dow(date))

static func weekend_plan(wk: String) -> Dictionary:
	var h := Rng.hash_str("monomint-weekend-" + wk)
	var reg: String = DB.reg_ids[h % 10]
	return {"reg": reg, "boss": DB.by_reg[reg][-1].id, "seed": h}

static func weekend_open(s: Dictionary, date: String) -> bool:
	var wk := weekend_key(date)
	if wk == "": return false
	var w: Variant = s.weekend
	return w == null or w.wk != wk or (not w.won and w.last != date and w.tries < 2)

static func start_weekend(s: Dictionary, date: String) -> Dictionary:
	if not weekend_open(s, date): return {}
	var wk := weekend_key(date)
	var p := weekend_plan(wk)
	var tries: int = s.weekend.tries if s.weekend != null and s.weekend.wk == wk else 0
	s.weekend = {"wk": wk, "tries": tries + 1, "last": date, "won": false}
	return _new(p.reg, 4, make_map(Rng.new(p.seed)), {"weekend": wk, "boss": p.boss, "seed": p.seed})

static func choices(run: Dictionary) -> Array:
	return [0] if run.row < 0 else run.map[run.row][run.col].next.duplicate()

static func boss_id(run: Dictionary) -> String:
	return run.boss if run.boss != "" else DB.by_reg[run.reg][-1].id

static func boss_rule(run: Dictionary) -> String:
	return DB.g.rules[["5", "10", "15", "20", "25", "30"][mini(5, run.d)]].id

static func fight_n(run: Dictionary, row: int) -> int:
	return mini(30, 13 + run.d * 2) if row >= ROWS else mini(30, 1 + row * 2 + run.d * 2)

## Step onto a node of the next row: {kind: fight|shop|event|spring, …}
static func step(s: Dictionary, run: Dictionary, col: int, r: Rng) -> Dictionary:
	if run.over != "" or not choices(run).has(col): return {}
	run.row += 1
	run.col = col
	run.path.append(col)
	if run.seed: r = Rng.new((run.seed + run.row * 101 + col * 7) & Rng.M)
	var node: Dictionary = run.map[run.row][col]
	match node.t:
		"fight", "boss":
			var foe := boss_id(run)
			if run.row < ROWS:
				var tier := mini(3, run.row / 2 + (1 if run.d >= 3 else 0))
				foe = r.pick(DB.by_reg[run.reg].filter(func(c): return c.tier == tier)).id
			run.fight = {"foe": foe, "next": run.next}
			run.next = {}
			return {"kind": "fight", "round": fight_round(s, run, r)}
		"shop":
			var pool: Array = DB.g.relics.keys().filter(func(id): return not run.relics.has(id))
			var offer: Array = []
			while offer.size() < 3 and pool.size() > 0: offer.append(pool.pop_at(int(r.f() * pool.size()) % pool.size()))
			run.shop = offer
			return {"kind": "shop", "offer": offer}
		"event":
			run.event = r.pick(DB.g.events.keys())
			return {"kind": "event", "id": run.event}
	return {"kind": "spring"}

## The battle on this node. A saved run opened mid-fight builds it again, so leaving never skips one.
static func fight_round(s: Dictionary, run: Dictionary, r: Rng) -> Dictionary:
	var boss: bool = run.map[run.row][run.col].t == "boss"
	var rd := Hand.new_round(s, r, fight_n(run, run.row), run.fight.foe, boss_rule(run) if boss else "", run.relics, run.fight.next)
	rd.boss = boss
	return rd

static func effect(run: Dictionary, which: String) -> Dictionary:
	if run.event != null: return DB.g.events[run.event][which]
	return {"plusPlay": 1} if which == "a" else {"gold": 20}

static func choose(run: Dictionary, which: String, r: Rng) -> Dictionary:
	var fx := effect(run, which)
	if run.gold + fx.get("gold", 0) < 0: return {"ok": false}
	var out := {"ok": true, "relic": ""}
	run.gold += fx.get("gold", 0)
	if fx.has("relic"):
		var pool: Array = DB.g.relics.keys().filter(func(id): return not run.relics.has(id))
		if pool.is_empty(): run.gold += 30
		else:
			out.relic = r.pick(pool)
			run.relics.append(out.relic)
	for k in ["hpMul", "plusPlay", "plusSwap", "chipBoost"]:
		if fx.has(k): run.next[k] = fx[k]
	run.event = null
	return out

static func buy(run: Dictionary, id: String) -> bool:
	if run.shop == null or not run.shop.has(id) or run.relics.has(id) or run.gold < DB.g.relics[id].price: return false
	run.gold -= DB.g.relics[id].price
	run.relics.append(id)
	run.shop.erase(id)
	return true

static func after_fight(s: Dictionary, run: Dictionary, rd: Dictionary, r: Rng) -> Dictionary:
	run.fights += 1
	run.fight = null
	var top := 0
	for x in rd.log: top = maxi(top, x.total)
	var today: bool = run.daily != "" and s.daily != null and s.daily.date == run.daily
	if today: s.daily.best = maxi(s.daily.best, top)
	if rd.over != "win":
		run.over = "lose"
		s.runs += 1
		return {"lost": true, "coins": 0, "gold": 0}
	var g: int = 20 + rd.plays * 10 + (15 if run.relics.has("purse") else 0)
	run.gold += g
	s.pokerBest = maxi(s.pokerBest, top)
	if not rd.boss: return {"gold": g, "coins": 0}
	run.over = "win"
	s.runs += 1
	if run.weekend != "":
		var pk := {}
		if s.weekend == null or s.weekend.wk != run.weekend or not s.weekend.won:
			if s.weekend != null: s.weekend.won = true
			s.weekendWins += 1
			pk = Album.open_pack(s, r, run.reg, true, run.weekend, true)
		return {"gold": g, "coins": 0, "pack": pk}
	if run.daily != "":
		s.coins += DAILY_COINS
		if today and not s.daily.won:
			s.daily.won = true
			s.dailyWins += 1
		return {"gold": g, "coins": DAILY_COINS, "card": Album.give(s, run.boss, run.daily)}
	var first: bool = not s.runClear.has(run.reg)
	var coins := reward(run.d, first)
	s.runClear[run.reg] = mini(9, s.runClear.get(run.reg, 0) + 1)
	s.coins += coins
	return {"gold": g, "coins": coins, "first": first}

## A saved run comes back only if every part of it still makes sense.
static func check(raw: Variant) -> Dictionary:
	if typeof(raw) != TYPE_DICTIONARY: return {}
	var run := _new("kr", 0, [])
	for k in run:
		if not raw.has(k): return {}
		if run[k] != null and typeof(raw[k]) != typeof(run[k]): return {}
	if not raw.reg in DB.reg_ids or raw.map.size() != ROWS + 1 or raw.row < -1 or raw.row > ROWS or raw.over != "": return {}
	if raw.row >= 0 and raw.col >= raw.map[raw.row].size(): return {}
	if raw.relics.any(func(id): return not DB.g.relics.has(id)): return {}
	if raw.fight != null and not DB.by_id.has(raw.fight.get("foe")): return {}
	if raw.boss != "" and not DB.by_id.has(raw.boss): return {}
	return raw
