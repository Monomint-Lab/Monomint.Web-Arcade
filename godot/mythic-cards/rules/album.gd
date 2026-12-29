class_name Album
extends RefCounted
## Packs, odds, coins, shards, goals, check-in, set effects and the season path.
## Port of apps/16-card-album/cards.js: numbers are the same (tests/run.gd compares them).
const PACK := 100
const GOLD_PACK := 300
const SIZE := 5
const START := 200
const GUARANTEE := 10
const BONUS := 500
const REGION_SIZE := 40
const TEN := 10
const HERO := 3
const SHARD_GET := [1, 3, 8, 20, 60, 200]
const SHARD_COST := [5, 15, 40, 100, 300, 1000]
const SHARD_MAX := 999999
const ATT_COINS := [20, 30, 40, 50, 60, 80]
const SEASON_DAYS := 28
const SEASON_TIERS := 30
const SEASON_PER := 3
const SEASON_CAP := 6

static func new_state() -> Dictionary:
	var s := {"v": 2, "coins": START, "owned": {}, "seen": {}, "packs": 0, "plays": 0, "sold": 0, "region": "kr", "sinceNew": {}, "done": {},
		"stage": 0, "wins": 0, "battles": 0, "deck": [], "runClear": {}, "runs": 0, "pokerBest": 0, "att": {"n": 0, "last": ""}, "daily": null,
		"shards": 0, "crafted": 0, "ach": {}, "weekend": null, "weekendWins": 0, "dailyWins": 0, "season": null}
	for r in DB.reg_ids: s.sinceNew[r] = 0
	return s

static func num(v: Variant) -> int:
	if typeof(v) != TYPE_INT and typeof(v) != TYPE_FLOAT: return 0
	return maxi(0, int(v)) if is_finite(v) else 0

static func _d(v: Variant) -> Dictionary:
	return v if typeof(v) == TYPE_DICTIONARY else {}

static func _s(v: Variant) -> String:
	return v.substr(0, 10) if typeof(v) == TYPE_STRING else ""

## A save from disk: only known fields, in range. Anything else falls back to a new game's value.
static func sanitize(raw: Variant) -> Dictionary:
	var s := new_state()
	if typeof(raw) != TYPE_DICTIONARY: return s
	if raw.has("coins"): s.coins = num(raw.coins)
	for k in ["packs", "plays", "sold", "wins", "battles", "runs", "pokerBest", "crafted", "weekendWins", "dailyWins"]: s[k] = num(raw.get(k))
	s.shards = mini(SHARD_MAX, num(raw.get("shards")))
	s.stage = mini(30, num(raw.get("stage")))
	if raw.get("region") in DB.reg_ids: s.region = raw.region
	var att := _d(raw.get("att"))
	s.att = {"n": mini(6, num(att.get("n"))), "last": _s(att.get("last"))}
	var da := _d(raw.get("daily"))
	if not da.is_empty(): s.daily = {"date": _s(da.get("date")), "best": num(da.get("best")), "won": da.get("won") == true}
	var wk := _d(raw.get("weekend"))
	if not wk.is_empty(): s.weekend = {"wk": _s(wk.get("wk")), "tries": mini(9, num(wk.get("tries"))), "last": _s(wk.get("last")), "won": wk.get("won") == true}
	var se := _d(raw.get("season"))
	if typeof(se.get("id")) in [TYPE_INT, TYPE_FLOAT]:
		s.season = {"id": int(se.id), "stars": mini(90, num(se.get("stars"))), "claimed": mini(30, num(se.get("claimed"))), "day": _s(se.get("day")), "today": mini(SEASON_CAP, num(se.get("today")))}
	var ach := _d(raw.get("ach"))
	for x in DB.g.goals:
		if typeof(ach.get(x.id)) == TYPE_STRING: s.ach[x.id] = _s(ach[x.id])
	var ow := _d(raw.get("owned"))
	for k in ow:
		if DB.by_id.has(k) and not DB.by_id[k].keep and num(ow[k]) > 0: s.owned[k] = mini(999, num(ow[k]))
	var seen := _d(raw.get("seen"))
	for k in seen:
		if DB.by_id.has(k): s.seen[k] = 1
	var since := _d(raw.get("sinceNew"))
	var done := _d(raw.get("done"))
	var rc := _d(raw.get("runClear"))
	for r in DB.reg_ids:
		s.sinceNew[r] = mini(GUARANTEE - 1, num(since.get(r)))
		if num(rc.get(r)) > 0: s.runClear[r] = mini(9, num(rc[r]))
		if typeof(done.get(r)) == TYPE_STRING and owned_count(s, r) == REGION_SIZE:
			s.done[r] = _s(done[r])
			s.owned["k" + r] = 1
	if typeof(raw.get("deck")) == TYPE_ARRAY:
		for id in raw.deck:
			if s.deck.size() < 5 and typeof(id) == TYPE_STRING and has(s, id) and not DB.by_id[id].keep and not s.deck.has(id): s.deck.append(id)
	return s

static func has(s: Dictionary, id: String) -> bool:
	return s.owned.get(id, 0) > 0

static func owned_count(s: Dictionary, reg := "") -> int:
	var n := 0
	for c in (DB.all if reg == "" else DB.by_reg[reg]):
		if has(s, c.id): n += 1
	return n

static func dupes(s: Dictionary, id: String) -> int:
	return maxi(0, s.owned.get(id, 0) - 1)

static func price(gold: bool) -> int:
	return GOLD_PACK if gold else PACK

static func roll(r: Rng, gold: bool) -> int:
	var x := r.f() * 100.0
	var acc := 0.0
	for i in 6:
		acc += DB.g.rarities[i]["prem" if gold else "rate"]
		if x < acc: return i
	return 0

## One pack. {reg, gold, cards:[{id, is_new, guaranteed}], guaranteed, completed} or {} when coins are short.
static func open_pack(s: Dictionary, r: Rng, reg: String, gold: bool, today: String, free := false) -> Dictionary:
	var cost := 0 if free else price(gold)
	if s.coins < cost: return {}
	var list: Array = DB.by_reg[reg]
	s.coins -= cost
	var ids: Array = []
	for i in SIZE:
		var t := roll(r, gold)
		ids.append(r.pick(list.filter(func(c): return c.tier == t)).id)
	var missing := list.filter(func(c): return not has(s, c.id))
	var guaranteed := false
	if not ids.any(func(id): return not has(s, id)) and missing.size() > 0 and s.sinceNew[reg] >= GUARANTEE - 1:
		ids[0] = r.pick(missing).id
		guaranteed = true
	var gid: String = ids[0] if guaranteed else ""
	ids.sort_custom(func(a, b):
		var x: Dictionary = DB.by_id[a]
		var y: Dictionary = DB.by_id[b]
		return x.tier < y.tier if x.tier != y.tier else x.n < y.n)
	var out: Array = []
	var got_new := false
	var now := {}
	for id in ids:
		var is_new: bool = not has(s, id) and not now.has(id)
		now[id] = 1
		got_new = got_new or is_new
		out.append({"id": id, "is_new": is_new, "guaranteed": id == gid})
	for id in ids: s.owned[id] = mini(999, s.owned.get(id, 0) + 1)
	s.packs += 1
	s.sinceNew[reg] = 0 if got_new else mini(GUARANTEE - 1, s.sinceNew[reg] + 1)
	return {"reg": reg, "gold": gold, "cards": out, "guaranteed": guaranteed, "completed": _complete(s, reg, today)}

static func open_ten(s: Dictionary, r: Rng, reg: String, today: String) -> Array:
	var out: Array = []
	if s.coins < PACK * TEN: return out
	for i in TEN: out.append(open_pack(s, r, reg, false, today))
	return out

static func _complete(s: Dictionary, reg: String, today: String) -> bool:
	if s.done.has(reg) or owned_count(s, reg) < REGION_SIZE: return false
	s.done[reg] = today
	s.coins += BONUS
	s.owned["k" + reg] = 1
	return true

static func give(s: Dictionary, id: String, today: String) -> Dictionary:
	var is_new := not has(s, id)
	s.owned[id] = mini(999, s.owned.get(id, 0) + 1)
	return {"id": id, "is_new": is_new, "completed": _complete(s, DB.by_id[id].reg, today)}

static func can_attend(s: Dictionary, today: String) -> bool:
	return s.att.last != today

static func attend(s: Dictionary, r: Rng, today: String) -> Dictionary:
	if not can_attend(s, today): return {}
	var day: int = s.att.n + 1
	s.att = {"n": day % 7, "last": today}
	if day < 7:
		s.coins += ATT_COINS[day - 1]
		return {"day": day, "coins": ATT_COINS[day - 1]}
	return {"day": day, "coins": 0, "pack": open_pack(s, r, s.region, true, today, true)}

static func sell_price(id: String) -> int:
	return DB.g.rarities[DB.by_id[id].tier].sell

static func sell_one(s: Dictionary, id: String) -> int:
	if DB.by_id[id].keep or dupes(s, id) < 1: return 0
	s.owned[id] -= 1
	s.coins += sell_price(id)
	s.sold += 1
	return sell_price(id)

static func shard_one(s: Dictionary, id: String) -> int:
	if DB.by_id[id].keep or dupes(s, id) < 1: return 0
	s.owned[id] -= 1
	var n: int = SHARD_GET[DB.by_id[id].tier]
	s.shards = mini(SHARD_MAX, s.shards + n)
	return n

## Every duplicate of a region up to 영웅; 전설·신화 only one at a time from the card.
static func bulk(s: Dictionary, reg: String) -> Dictionary:
	var o := {"cards": 0, "coins": 0, "shards": 0}
	for c in DB.by_reg[reg]:
		if c.tier > HERO: continue
		var d := dupes(s, c.id)
		o.cards += d
		o.coins += d * sell_price(c.id)
		o.shards += d * SHARD_GET[c.tier]
	return o

static func clear_dupes(s: Dictionary, reg: String, to_shards: bool) -> Dictionary:
	var o := bulk(s, reg)
	for c in DB.by_reg[reg]:
		if c.tier <= HERO and has(s, c.id): s.owned[c.id] = 1
	if to_shards: s.shards = mini(SHARD_MAX, s.shards + o.shards)
	else:
		s.coins += o.coins
		s.sold += o.cards
	return o

static func craft_cost(id: String) -> int:
	return SHARD_COST[DB.by_id[id].tier]

static func craft(s: Dictionary, id: String, today: String) -> Dictionary:
	if DB.by_id[id].keep or has(s, id) or s.shards < craft_cost(id): return {}
	s.shards -= craft_cost(id)
	s.crafted += 1
	return give(s, id, today)

static func goal_have(s: Dictionary, x: Dictionary) -> int:
	var n := 0
	match x.k:
		"own": n = owned_count(s)
		"tier":
			for c in DB.all:
				if c.tier == x.tier and has(s, c.id): n += 1
		"done": n = s.done.size()
		"runReg": n = s.runClear.size()
		_: n = s[x.k]
	return mini(x.need, n)

static func goals_ready(s: Dictionary) -> Array:
	return DB.g.goals.filter(func(x): return not s.ach.has(x.id) and goal_have(s, x) >= x.need).map(func(x): return x.id)

static func claim_goal(s: Dictionary, id: String, today: String) -> int:
	if not goals_ready(s).has(id): return 0
	for x in DB.g.goals:
		if x.id == id:
			s.ach[id] = today
			s.coins += x.coins
			return x.coins
	return 0

## 10·20·30·40 different cards of a region lift your own cards of that region.
static func set_tier(s: Dictionary, reg: String) -> int:
	return mini(4, owned_count(s, reg) / 10)

# ---- season ----
static func day_number(date: String) -> int:
	return roundi((Time.get_unix_time_from_datetime_string(date) - Time.get_unix_time_from_datetime_string("2026-01-05")) / 86400.0)

static func season_left(date: String) -> int:
	return SEASON_DAYS - posmod(day_number(date), SEASON_DAYS)

static func season(s: Dictionary, date: String) -> Dictionary:
	var id := floori(day_number(date) / float(SEASON_DAYS))
	if s.season == null or id > s.season.id: s.season = {"id": id, "stars": 0, "claimed": 0, "day": "", "today": 0}
	return s.season

static func add_stars(s: Dictionary, n: int, date: String) -> int:
	var se := season(s, date)
	if se.day != date:
		if date < se.day: return 0
		se.day = date
		se.today = 0
	var got := maxi(0, mini(n, mini(SEASON_CAP - se.today, SEASON_TIERS * SEASON_PER - se.stars)))
	se.stars += got
	se.today += got
	return got

static func season_reward(i: int) -> Dictionary:
	if i == SEASON_TIERS: return {"pack": 1}
	if i % 10 == 0: return {"shards": 40}
	if i % 5 == 0: return {"coins": 50}
	if i % 2 == 0: return {"coins": 20}
	return {"shards": 5}

static func season_ready(s: Dictionary, date: String) -> int:
	var se := season(s, date)
	return maxi(0, se.stars / SEASON_PER - se.claimed)

static func claim_season(s: Dictionary, r: Rng, date: String) -> Dictionary:
	var n := season_ready(s, date)
	if n == 0: return {}
	var out := {"steps": n, "coins": 0, "shards": 0, "pack": {}}
	for i in n:
		s.season.claimed += 1
		var w := season_reward(s.season.claimed)
		out.coins += w.get("coins", 0)
		out.shards += w.get("shards", 0)
		if w.has("pack"): out.pack = open_pack(s, r, s.region, true, date, true)
	s.coins += out.coins
	s.shards = mini(SHARD_MAX, s.shards + out.shards)
	return out
