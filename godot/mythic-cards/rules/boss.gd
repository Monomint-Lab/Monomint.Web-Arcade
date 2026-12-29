class_name Boss
extends RefCounted
## Summon battle: call heroes from your five cards onto three slots and fight one region boss in turns.
## The boss always shows its next move. Stage numbers, rewards and progress are the card duel's.
const SLOTS := 3
const COST := [2, 2, 3, 3, 4, 5]          ## energy to summon, by rarity
const START_ENERGY := 4
const GAIN := 2
const MAX_ENERGY := 7
const COOLDOWN := 3
const JITTER := 0.08
const RAGE_AFTER := 10                    ## from this turn the boss hits 10% harder every turn
const LIMIT := 40
const PATTERN := ["strike", "strike", "sweep", "strike", "charge", "smash"]
const POWER := {"strike": 1.0, "sweep": 0.55, "charge": 0.0, "smash": 1.9}
## Bosses with a story of their own. regen: share of health regrown each turn unless fire sears the wound.
const SPECIAL := {5: {"id": "gr37", "regen": 0.07, "sealed_by": "fire"}}
## Strength per stage, found by tools/tune.gd (thousands of automatic battles).
const TUNE := [2.82, 2.82, 2.61, 2.48, 1.9, 2.21, 2.18, 2.12, 2.03, 2.08, 1.96, 2.09, 1.81, 1.81, 1.94, 1.86, 1.66, 1.63, 1.66, 1.71, 1.63, 1.59, 1.59, 1.56, 1.59, 1.5, 1.42, 1.39, 1.35, 1.38]

static func base(n: int) -> Vector2: return Vector2(300.0 + 34.0 * n, 26.0 + 1.5 * n)

static func boss_card(n: int) -> String:
	if SPECIAL.has(n): return SPECIAL[n].id
	var ids: Array = Duel.stage(n).ids
	var best: String = ids[0]
	for id in ids:
		if DB.by_id[id].tier > DB.by_id[best].tier: best = id
	return best

static func stats(n: int, k := -1.0) -> Dictionary:
	if k < 0: k = TUNE[n - 1] if n <= TUNE.size() else 1.0
	var b := base(n)
	return {"id": boss_card(n), "hp": Rng.jround(b.x * k), "atk": Rng.jround(b.y * k)}

static func start(deck: Array, n: int, s: Dictionary, k := -1.0) -> Dictionary:
	var st := stats(n, k)
	var c: Dictionary = DB.by_id[st.id]
	var hand := deck.map(func(id):
		var u := Duel.unit(id, 1.0 + Album.set_tier(s, DB.by_id[id].reg) * 0.02)
		u.acted = false
		u.cost = COST[DB.by_id[id].tier]
		return u)
	var b := {"stage": n, "turn": 1, "over": "", "ended": false, "energy": START_ENERGY, "hand": hand, "field": [{}, {}, {}], "step": 0, "target": 0,
		"boss": {"id": st.id, "el": c.el, "atk": st.atk, "hp": st.hp, "max": st.hp, "burn": 0, "poison": 0, "stun": 0, "curse": 0, "immune": false, "regen": SPECIAL.get(n, {}).get("regen", 0.0), "sealed": 0}}
	return b

static func living(b: Dictionary) -> Array:
	return range(SLOTS).filter(func(i): return not b.field[i].is_empty())

static func free_slot(b: Dictionary) -> int:
	for i in SLOTS:
		if b.field[i].is_empty(): return i
	return -1

static func can_summon(b: Dictionary, i: int) -> bool:
	return b.over == "" and i >= 0 and i < b.hand.size() and free_slot(b) >= 0 and b.hand[i].cost <= b.energy

static func summon(b: Dictionary, i: int) -> Array:
	if not can_summon(b, i): return []
	var u: Dictionary = b.hand[i]
	var at := free_slot(b)
	b.hand.remove_at(i)
	b.energy -= u.cost
	b.field[at] = u
	return [{"t": "summon", "slot": at, "id": u.id}]

static func can_skill(u: Dictionary) -> bool:
	return not u.is_empty() and u.cd == 0 and u.skill != "revive" and not u.acted

## What the boss is about to do: {kind, slot, dmg}. slot is -1 for a move on everyone.
static func intent(b: Dictionary) -> Dictionary:
	var d: Dictionary = b.boss
	var kind: String = PATTERN[b.step % PATTERN.size()]
	var alive := living(b)
	var slot := -1
	if kind in ["strike", "smash"] and alive.size():
		slot = alive[b.target % alive.size()]
		for i in alive:
			if b.field[i].shield > 0: slot = i          ## a guarding hero draws the blow
	var dmg := Rng.jround(boss_atk(b) * POWER[kind])
	return {"kind": kind, "slot": slot, "dmg": dmg, "stun": d.stun > 0}

static func boss_atk(b: Dictionary) -> float:
	var a := float(b.boss.atk) * (1.0 + 0.10 * maxi(0, b.turn - RAGE_AFTER))
	if b.boss.curse > 0: a *= 0.7
	return a

static func _strike(b: Dictionary, ev: Array, slot: int, u: Dictionary, mul: float, r: Rng, pierce := false) -> int:
	var d: Dictionary = b.boss
	var m := DB.matchup(u.el, d.el)
	if pierce and m < 1: m = 1.0
	var a := float(u.atk) * (1.4 if u.rage > 0 else 1.0)
	var dmg := maxi(1, Rng.jround(a * mul * m * (1.0 - JITTER + r.f() * JITTER * 2.0)))
	d.hp = maxi(0, d.hp - dmg)
	ev.append({"t": "hit", "slot": slot, "amt": dmg, "adv": signf(m - 1.0)})
	if d.regen > 0 and u.el == SPECIAL[b.stage].sealed_by:
		if d.sealed == 0: ev.append({"t": "seal"})
		d.sealed = 2                                 ## this turn's end and the next
	return dmg

static func _heal(ev: Array, b: Dictionary, slot: int, amt: float) -> void:
	var u: Dictionary = b.field[slot]
	var n := maxi(0, mini(u.max - u.hp, Rng.jround(amt)))
	u.hp += n
	ev.append({"t": "heal", "slot": slot, "amt": n})

static func _check(b: Dictionary, ev: Array) -> void:
	if b.boss.hp <= 0 and b.over == "":
		b.over = "win"
		ev.append({"t": "boss_ko"})

## One hero's turn: a plain attack or the card's skill.
static func act(b: Dictionary, slot: int, move: String, r: Rng) -> Array:
	var ev: Array = []
	var u: Dictionary = b.field[slot]
	if b.over != "" or u.is_empty() or u.acted: return ev
	var d: Dictionary = b.boss
	if move != "skill" or not can_skill(u):
		u.acted = true
		ev.append({"t": "attack", "slot": slot, "id": u.id})
		_strike(b, ev, slot, u, 1.0, r)
		_check(b, ev)
		return ev
	u.acted = true
	u.cd = COOLDOWN
	ev.append({"t": "skill", "slot": slot, "id": u.id, "skill": u.skill})
	var status := func(s: String): ev.append({"t": "status", "slot": slot, "s": s})
	match u.skill:
		"blast": _strike(b, ev, slot, u, 1.8, r)
		"pierce": _strike(b, ev, slot, u, 1.5, r, true)
		"multi":
			for i in 3:
				if d.hp > 0: _strike(b, ev, slot, u, 0.65, r)
		"execute": _strike(b, ev, slot, u, 2.5 if d.hp < d.max * 0.4 else 1.2, r)
		"burn":
			_strike(b, ev, slot, u, 1.0, r)
			d.burn = 3
			status.call("burn")
		"poison":
			_strike(b, ev, slot, u, 0.5, r)
			d.poison = 3
			status.call("poison")
		"stun":
			_strike(b, ev, slot, u, 0.8, r)
			if not d.immune and d.stun == 0:
				d.stun = 1
				status.call("stun")
		"curse":
			_strike(b, ev, slot, u, 0.8, r)
			d.curse = 3
			status.call("curse")
		"drain":
			var dmg := _strike(b, ev, slot, u, 1.2, r)
			_heal(ev, b, slot, dmg / 2.0)
		"rage":
			u.rage = 3
			status.call("rage")
			_strike(b, ev, slot, u, 1.0, r)
		"dodge":
			u.dodge = true
			status.call("dodge")
			_strike(b, ev, slot, u, 0.8, r)
		"shield":
			u.shield = 2
			status.call("shield")
		"heal":                                   ## the most hurt hero, team-wide care at half
			for i in living(b): _heal(ev, b, i, b.field[i].max * 0.22)
		"reflect":
			u.reflect = true
			status.call("reflect")
			_strike(b, ev, slot, u, 0.8, r)
		_: _strike(b, ev, slot, u, 1.0, r)
	_check(b, ev)
	return ev

static func _hurt(b: Dictionary, ev: Array, slot: int, dmg: float) -> void:
	var u: Dictionary = b.field[slot]
	if u.dodge:
		u.dodge = false
		ev.append({"t": "miss", "slot": slot})
		return
	if u.shield > 0: dmg *= 0.5
	var n := maxi(1, Rng.jround(dmg * DB.matchup(b.boss.el, u.el)))
	u.hp = maxi(0, u.hp - n)
	ev.append({"t": "hurt", "slot": slot, "amt": n})
	if u.reflect:
		u.reflect = false
		var back := maxi(1, Rng.jround(n * 0.8))
		b.boss.hp = maxi(0, b.boss.hp - back)
		ev.append({"t": "reflect", "slot": slot, "amt": back})

static func _fallen(b: Dictionary, ev: Array) -> void:
	for i in SLOTS:
		var u: Dictionary = b.field[i]
		if u.is_empty() or u.hp > 0: continue
		if u.skill == "revive" and not u.revived:
			u.revived = true
			u.hp = Rng.jround(u.max * 0.4)
			ev.append({"t": "revive", "slot": i, "amt": u.hp})
			continue
		ev.append({"t": "ko", "slot": i, "id": u.id})
		b.field[i] = {}

## A turn can only end with somebody on the table, unless nobody can be called.
static func can_end(b: Dictionary) -> bool:
	if b.over != "": return false
	if living(b).size() > 0: return true
	return not range(b.hand.size()).any(func(i): return can_summon(b, i))

static func end_turn(b: Dictionary, r: Rng) -> Array:
	var ev: Array = []
	if not can_end(b): return ev
	var d: Dictionary = b.boss
	var it := intent(b)
	if d.stun > 0:
		d.stun = 0
		d.immune = true                            ## no chain of stuns
		ev.append({"t": "stunned"})
	else:
		d.immune = false
		ev.append({"t": "boss", "kind": it.kind, "slot": it.slot})
		if it.kind == "sweep":
			for i in living(b): _hurt(b, ev, i, it.dmg)
		elif it.kind != "charge" and it.slot >= 0:
			_hurt(b, ev, it.slot, it.dmg * (1.0 - JITTER + r.f() * JITTER * 2.0))
		b.step += 1
		b.target += 1
	for x in [["burn", 0.04], ["poison", 0.05]]:
		if d[x[0]] > 0 and d.hp > 0:
			var n := maxi(1, Rng.jround(d.max * x[1]))
			d.hp = maxi(0, d.hp - n)
			d[x[0]] -= 1
			ev.append({"t": "dot", "s": x[0], "amt": n})
	if d.curse > 0: d.curse -= 1
	if d.sealed > 0: d.sealed -= 1
	elif d.regen > 0 and d.hp > 0:
		var grow := mini(d.max - d.hp, Rng.jround(d.max * d.regen))
		if grow > 0:
			d.hp += grow
			ev.append({"t": "regrow", "amt": grow})
	_fallen(b, ev)
	_check(b, ev)
	if b.over == "":
		for i in living(b):
			var u: Dictionary = b.field[i]
			u.acted = false
			for k in ["cd", "rage", "shield"]:
				if u[k] > 0: u[k] -= 1
		b.turn += 1
		b.energy = mini(MAX_ENERGY, b.energy + GAIN)
		if living(b).is_empty() and b.hand.is_empty() or b.turn > LIMIT: b.over = "lose"
	return ev

## Bank exactly once, like the card duel.
static func settle(s: Dictionary, b: Dictionary) -> Dictionary:
	if b.ended or b.over == "": return {}
	b.ended = true
	var win: bool = b.over == "win"
	var first: bool = win and b.stage > s.stage
	var got := 0
	if win:
		got = Duel.reward(b.stage, first)
		s.coins += got
		s.wins += 1
		if first: s.stage = b.stage
	return {"win": win, "code": false, "got": got, "first": first}

# ---- the automatic player ----
static func auto_summon(b: Dictionary) -> int:
	var best := -1
	for i in b.hand.size():
		if can_summon(b, i) and (best < 0 or b.hand[i].cost > b.hand[best].cost or b.hand[i].cost == b.hand[best].cost and b.hand[i].atk > b.hand[best].atk): best = i
	return best

static func auto_move(b: Dictionary, slot: int) -> String:
	var u: Dictionary = b.field[slot]
	if not can_skill(u): return "attack"
	var it := intent(b)
	match u.skill:
		"heal": return "skill" if living(b).any(func(i): return b.field[i].hp < b.field[i].max * 0.65) else "attack"
		"shield": return "skill" if it.kind in ["smash", "sweep", "strike"] else "attack"
		"stun": return "skill" if not b.boss.immune else "attack"
	return "skill"

## Plays one whole turn and returns its events.
static func auto_turn(b: Dictionary, r: Rng) -> void:
	while auto_summon(b) >= 0: summon(b, auto_summon(b))
	for i in living(b): act(b, i, auto_move(b, i), r)
	end_turn(b, r)
