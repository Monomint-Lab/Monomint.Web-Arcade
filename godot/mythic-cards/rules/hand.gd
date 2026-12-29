class_name Hand
extends RefCounted
## 족보 배틀: pick 1–5 cards of your hand, chips × mult hits the foe. Port of poker.js.
const HAND_SIZE := 8
const PLAYS := 4
const SWAPS := 3
const MAX_PLAY := 5
const DECK_MIN := 30
const TIER_CHIPS := [10, 18, 30, 50, 80, 130]

static func info(id: String) -> Dictionary:
	for h in DB.g.hands:
		if h.id == id: return h
	return {}

static func rank(id: String) -> int:
	for i in DB.g.hands.size():
		if DB.g.hands[i].id == id: return i
	return -1

static func round10(x: float) -> int:
	return Rng.jround(x / 10.0) * 10

static func target(n: int) -> int:
	return round10(260.0 * pow(1.18, n - 1))

static func level(s: Dictionary, id: String) -> int:
	return clampi(s.owned.get(id, 0) - 1, 0, 8)

static func build_deck(s: Dictionary, r: Rng, reg: String) -> Array:
	var deck: Array = []
	for c in DB.all:
		if Album.has(s, c.id): deck.append({"id": c.id, "lent": false})
	var pool := DB.all.filter(func(c): return not Album.has(s, c.id) and c.tier <= 2)
	var near := pool.filter(func(c): return c.reg == reg)
	while deck.size() < DECK_MIN and pool.size() > 0:
		var from := near if near.size() > 0 and r.f() < 0.4 else pool
		var c: Dictionary = r.pick(from)
		deck.append({"id": c.id, "lent": true})
		pool = pool.filter(func(x): return x.id != c.id)
		near = near.filter(func(x): return x.id != c.id)
	for i in range(deck.size() - 1, 0, -1):
		var j := int(r.f() * (i + 1))
		var t: Dictionary = deck[i]
		deck[i] = deck[j]
		deck[j] = t
	return deck

static func new_round(s: Dictionary, r: Rng, n: int, foe: String, rule: String, relics: Array, next: Dictionary) -> Dictionary:
	var hp := round10(target(n) * float(next.get("hpMul", 1)))
	var rd := {"n": n, "foe": foe, "hp": hp, "maxHp": hp, "rule": rule, "relics": relics.duplicate(),
		"handSize": (7 if rule in ["hand7", "final"] else HAND_SIZE) + int(relics.has("pouch")),
		"plays": (3 if rule in ["play3", "final"] else PLAYS) + int(relics.has("robe")) + int(next.get("plusPlay", 0)),
		"swaps": (0 if rule == "noSwap" else SWAPS) + int(relics.has("bell")) + int(next.get("plusSwap", 0)),
		"chipBoost": float(next.get("chipBoost", 1)), "deck": build_deck(s, r, DB.by_id[foe].reg), "hand": [], "revived": false, "log": [], "over": "", "boss": false}
	_draw(rd)
	return rd

static func _draw(rd: Dictionary) -> void:
	while rd.hand.size() < rd.handSize and rd.deck.size() > 0: rd.hand.append(rd.deck.pop_front())

static func _groups(cards: Array, key: String, numeric: bool) -> Array:
	var m := {}
	for c in cards:
		if not m.has(c[key]): m[c[key]] = []
		m[c[key]].append(c)
	var ks := m.keys()
	if numeric: ks.sort()
	return DB.stable_sort(ks.map(func(k): return m[k]), func(a, b): return a.size() > b.size() if a.size() != b.size() else a[0].tier > b[0].tier)

## Which hand do these cards make, and which of them score?
static func judge(cards: Array) -> Dictionary:
	var n := cards.size()
	if n == 0: return {"id": "high", "cards": []}
	var gt := _groups(cards, "tier", true)
	var ge := _groups(cards, "el", false)
	var gr := _groups(cards, "reg", false)
	var top: Array = DB.stable_sort(cards, func(a, b): return a.tier > b.tier if a.tier != b.tier else a.atk > b.atk)
	var o := {"id": "high", "cards": [top[0]]}
	var g0: int = gt[0].size()
	var g1: int = gt[1].size() if gt.size() > 1 else 0
	if g0 >= 2: o = {"id": "pair", "cards": gt[0].slice(0, 2)}
	if g0 >= 2 and g1 >= 2: o = {"id": "two", "cards": gt[0].slice(0, 2) + gt[1].slice(0, 2)}
	if gr[0].size() >= 3: o = {"id": "kin3", "cards": gr[0].duplicate()}
	if g0 >= 3: o = {"id": "trip", "cards": gt[0].slice(0, 3)}
	if ge.size() >= 4: o = {"id": "chain", "cards": ge.slice(0, 4).map(func(x): return x[0])}
	if ge[0].size() == 5: o = {"id": "flush", "cards": cards.duplicate()}
	if g0 >= 3 and g1 >= 2: o = {"id": "full", "cards": gt[0].slice(0, 3) + gt[1].slice(0, 2)}
	if gr[0].size() == 5: o = {"id": "kin5", "cards": cards.duplicate()}
	if n == 5 and ge.size() == 5: o = {"id": "cycle", "cards": cards.duplicate()}
	if n == 5 and gt.size() == 5:
		var ts := cards.map(func(c): return c.tier)
		if ts.max() - ts.min() == 4: o = {"id": "stair", "cards": cards.duplicate()}
	if g0 >= 4: o = {"id": "quad", "cards": gt[0].slice(0, 4)}
	if ge[0].size() == 5 and cards.all(func(c): return c.tier >= 3): o = {"id": "royal", "cards": cards.duplicate()}
	return o

## The whole score of a play, step by step so the screen can count it up.
static func score(s: Dictionary, rd: Dictionary, picks: Array) -> Dictionary:
	var cards := picks.map(func(p): return DB.by_id[p.id])
	var lent := {}
	for p in picks: lent[p.id] = p.lent
	var j := judge(cards)
	var foe: Dictionary = DB.by_id[rd.foe]
	var rel: Array = rd.relics
	var mult: int = info(j.id).mult
	if rd.rule == "small" and j.id in ["high", "pair"]: mult = 1
	var boost := 1.0 + floorf(Album.owned_count(s) / 4.0) / 100.0
	var steps: Array = []
	var chips := 0
	var adds := 0
	var times := 1.0
	var per := {}
	var fire := cards.filter(func(c): return c.el == "fire").size()
	for c in j.cards:
		var base: float = TIER_CHIPS[c.tier] * (1.0 + 0.25 * level(s, c.id)) * (0.5 if lent[c.id] else 1.0)
		if not lent[c.id]: base *= 1.0 + Album.set_tier(s, c.reg) * 0.03
		var m := DB.matchup(c.el, foe.el)
		if m < 1 and c.skill == "pierce": m = 1.0
		if rd.rule == "same" and c.el == foe.el: m *= 0.5
		if m > 1 and rel.has("feather"): m *= 1.5
		var v := Rng.jround(base * m * boost * rd.chipBoost)
		if c.skill == "multi": v *= 2
		per[c.id] = v
		chips += v
		steps.append({"kind": "card", "id": c.id, "chips": v, "mult": 0, "times": 1.0, "why": signf(m - 1.0)})
	for c in j.cards:
		var add := 0
		var am := 0
		var x := 1.0
		match c.skill:
			"blast": add = 30
			"dodge": add = 25
			"poison": add = 12 * cards.size()
			"drain": add = 10 * rd.swaps
			"reflect":
				var others: Array = j.cards.filter(func(k): return k.id != c.id).map(func(k): return per[k.id])
				add = Rng.jround(others.max() / 2.0) if others.size() > 0 else 0
			"pierce", "stun": am = 2
			"rage": am = 4
			"burn": am = fire
			"curse": x = 1.2
			"execute": x = 1.5 if rd.hp < rd.maxHp * 0.4 else 1.0
			"shield": x = 2.0 if j.id == "high" else 1.0
		if s.done.has(c.reg): am += 2
		chips += add
		adds += am
		times *= x
		if add or am or x != 1.0 or c.skill in ["heal", "revive"]: steps.append({"kind": "skill", "id": c.id, "chips": add, "mult": am, "times": x})
	var relic := func(id: String, c: int, a: int, x: float): steps.append({"kind": "relic", "id": id, "chips": c, "mult": a, "times": x})
	if rel.has("club"):
		chips += 25
		relic.call("club", 25, 0, 1.0)
	if rel.has("pearl"):
		adds += 2
		relic.call("pearl", 0, 2, 1.0)
	if rel.has("map") and j.id in ["kin3", "kin5"]:
		adds += 3
		relic.call("map", 0, 3, 1.0)
	if rel.has("scale") and j.id in ["flush", "cycle", "royal", "chain"]:
		adds += 4
		relic.call("scale", 0, 4, 1.0)
	if rel.has("ledger") and j.id in ["high", "pair"]:
		times *= 3.0
		relic.call("ledger", 0, 0, 3.0)
	return {"hand": j.id, "cards": j.cards.map(func(c): return c.id), "chips": chips, "base": mult, "mult": Rng.jround((mult + adds) * times * 10.0) / 10.0,
		"total": Rng.jround(chips * (mult + adds) * times), "steps": steps}

static func _take(rd: Dictionary, idx: Array) -> Array:
	var out := idx.map(func(i): return rd.hand[i])
	var keep: Array = []
	for i in rd.hand.size():
		if not idx.has(i): keep.append(rd.hand[i])
	rd.hand = keep
	return out

static func play(s: Dictionary, rd: Dictionary, idx: Array) -> Dictionary:
	if rd.over != "" or idx.is_empty() or idx.size() > MAX_PLAY or rd.plays < 1: return {}
	var res := score(s, rd, idx.map(func(i): return rd.hand[i]))
	rd.plays -= 1
	for id in res.cards:
		var sk: String = DB.by_id[id].skill
		if sk == "heal": rd.swaps += 1
		if sk == "revive" and not rd.revived:
			rd.revived = true
			rd.plays += 1
	rd.hp = maxi(0, rd.hp - res.total)
	_take(rd, idx)
	_draw(rd)
	rd.log.append(res)
	if rd.hp <= 0: rd.over = "win"
	elif rd.plays < 1 or rd.hand.is_empty(): rd.over = "lose"
	return res

static func swap(rd: Dictionary, idx: Array) -> bool:
	if rd.over != "" or rd.swaps < 1 or idx.is_empty() or idx.size() > MAX_PLAY: return false
	rd.swaps -= 1
	_take(rd, idx)
	_draw(rd)
	return true

## The strongest play in hand right now (every 1–5 card choice).
static func best(s: Dictionary, rd: Dictionary) -> Array:
	var top := -1
	var out: Array = []
	for mask in range(1, 1 << rd.hand.size()):
		var idx: Array = []
		for i in rd.hand.size():
			if mask & (1 << i): idx.append(i)
		if idx.size() > MAX_PLAY: continue
		var t: int = score(s, rd, idx.map(func(i): return rd.hand[i])).total
		if t > top or (t == top and idx.size() < out.size()):
			top = t
			out = idx
	return out
