class_name Duel
extends RefCounted
## 5 against 5 card duel. Port of battle.js: same numbers, same event list.
const DECK := 5
const STAGES := 30
const COOLDOWN := 3
const JITTER := 0.08
const BANDS := [[0, 0, 0, 1, 1], [0, 0, 1, 1, 2], [0, 1, 1, 2, 2], [1, 1, 2, 2, 3], [1, 2, 2, 3, 3], [2, 2, 3, 4, 5]]

static func stage(n: int) -> Dictionary:
	n = clampi(n, 1, STAGES)
	var reg: String = DB.reg_ids[(n - 1) % DB.reg_ids.size()]
	var r := Rng.new(9000 + n * 131)
	var ids: Array = []
	for tier in BANDS[mini(5, (n - 1) / 5)]:
		var pool: Array = DB.by_reg[reg].filter(func(c): return c.tier == tier and not ids.has(c.id))
		if pool.is_empty(): pool = DB.by_reg[reg].filter(func(c): return not ids.has(c.id))
		ids.append(r.pick(pool).id)
	return {"n": n, "reg": reg, "ids": ids, "mult": snappedf(0.86 + (n - 1) * 0.012, 0.001), "boss": n % 5 == 0}

static func reward(n: int, first: bool) -> int:
	return 50 + 10 * n + (100 if n % 5 == 0 else 0) if first else 20

static func unit(id: String, mult: float) -> Dictionary:
	var c: Dictionary = DB.by_id[id]
	var hp := Rng.jround(c.hp * mult)
	return {"id": id, "el": c.el, "skill": c.skill, "atk": Rng.jround(c.atk * mult), "hp": hp, "max": hp, "cd": 0, "burn": 0, "poison": 0,
		"stun": 0, "curse": 0, "rage": 0, "shield": 0, "dodge": false, "reflect": false, "revived": false}

static func start(deck: Array, n: int, s: Dictionary) -> Dictionary:
	var sg := stage(n)
	return {"stage": n, "reg": sg.reg, "turn": 1, "over": "", "ended": false, "code": false,
		"p": {"team": deck.map(func(id): return unit(id, 1.0 + Album.set_tier(s, DB.by_id[id].reg) * 0.02)), "i": 0},
		"e": {"team": sg.ids.map(func(id): return unit(id, sg.mult)), "i": 0}}

static func start_code(deck: Array, foe: Array) -> Dictionary:
	return {"stage": 0, "reg": DB.by_id[foe[0]].reg, "turn": 1, "over": "", "ended": false, "code": true,
		"p": {"team": deck.map(func(id): return unit(id, 1.0)), "i": 0}, "e": {"team": foe.map(func(id): return unit(id, 1.0)), "i": 0}}

## Bank a finished duel exactly once. A second call gives {} and pays nothing.
static func settle(s: Dictionary, b: Dictionary) -> Dictionary:
	if b.ended or b.over == "": return {}
	b.ended = true
	var win: bool = b.over == "win"
	if b.code: return {"win": win, "code": true, "got": 0, "first": false}
	var first: bool = win and b.stage > s.stage
	var got := 0
	if win:
		got = reward(b.stage, first)
		s.coins += got
		s.wins += 1
		if first: s.stage = b.stage
	return {"win": win, "code": false, "got": got, "first": first}

static func front(side: Dictionary) -> Dictionary:
	return side.team[side.i] if side.i < side.team.size() else {}

static func alive(side: Dictionary) -> int:
	return side.team.filter(func(u): return u.hp > 0).size()

static func can_skill(u: Dictionary) -> bool:
	return not u.is_empty() and u.cd == 0 and u.skill != "revive"

static func atk_of(u: Dictionary) -> float:
	var a := float(u.atk)
	if u.rage > 0: a *= 1.4
	if u.curse > 0: a *= 0.7
	return a

static func auto_move(b: Dictionary, who := "p") -> String:
	var a := front(b[who])
	var d := front(b["e" if who == "p" else "p"])
	if not can_skill(a) or (who == "p" and a.stun > 0): return "attack"
	if a.skill == "heal": return "skill" if a.hp < a.max * 0.6 else "attack"
	if a.skill == "execute": return "skill" if d.hp < d.max * 0.4 else "attack"
	return "skill"

## What a move would do to the card in front, without the ±8% spread.
static func preview(b: Dictionary, move: String) -> Dictionary:
	var a := front(b.p)
	var d := front(b.e)
	if a.is_empty() or d.is_empty(): return {}
	var sk: String = a.skill if move == "skill" else ""
	var m := DB.matchup(a.el, d.el)
	var pierce := sk == "pierce"
	if pierce and m < 1: m = 1.0
	var mul := 1.0
	if sk != "": mul = {"blast": 1.8, "pierce": 1.5, "multi": 1.95, "execute": 2.5 if d.hp < d.max * 0.4 else 1.0, "burn": 1.0, "stun": 0.8, "curse": 0.6, "drain": 1.2}.get(sk, 0.0)
	var guard := 0.5 if d.shield > 0 and not pierce else 1.0
	var dmg := maxi(1, Rng.jround(atk_of(a) * mul * m * guard)) if mul > 0 else 0
	if d.dodge: dmg = maxi(1, Rng.jround(atk_of(a) * 0.65 * m * guard)) * 2 if sk == "multi" else 0
	var o := {"dmg": dmg, "heal": 0, "poison": 0, "adv": m}
	if sk == "heal": o.heal = mini(a.max - a.hp, Rng.jround(a.max * 0.35))
	if sk == "drain": o.heal = mini(a.max - a.hp, Rng.jround(dmg / 2.0))
	if sk == "poison": o.poison = maxi(1, Rng.jround(d.max * 0.1))
	return o

static func _hit(ev: Array, who: String, a: Dictionary, d: Dictionary, mul: float, r: Rng, pierce := false) -> int:
	var tag := "e" if who == "p" else "p"
	if d.dodge:
		d.dodge = false
		ev.append({"t": "miss", "who": tag})
		return 0
	var m := DB.matchup(a.el, d.el)
	if pierce and m < 1: m = 1.0
	var x := atk_of(a) * mul * m * (1.0 - JITTER + r.f() * JITTER * 2.0)
	if d.shield > 0 and not pierce: x *= 0.5
	var dmg := maxi(1, Rng.jround(x))
	d.hp = maxi(0, d.hp - dmg)
	ev.append({"t": "hit", "who": tag, "amt": dmg, "adv": signf(m - 1.0)})
	if d.reflect and d.hp > 0:
		d.reflect = false
		var back := maxi(1, Rng.jround(dmg * 0.6))
		a.hp = maxi(0, a.hp - back)
		ev.append({"t": "reflect", "who": who, "amt": back})
	return dmg

static func _heal(ev: Array, who: String, u: Dictionary, amt: float) -> void:
	var n := maxi(0, mini(u.max - u.hp, Rng.jround(amt)))
	u.hp += n
	ev.append({"t": "heal", "who": who, "amt": n})

static func _settle(b: Dictionary, ev: Array) -> void:
	for k in ["p", "e"]:
		var s: Dictionary = b[k]
		var u := front(s)
		if u.is_empty() or u.hp > 0: continue
		if u.skill == "revive" and not u.revived:
			u.revived = true
			u.hp = Rng.jround(u.max * 0.3)
			ev.append({"t": "revive", "who": k, "amt": u.hp})
			continue
		ev.append({"t": "ko", "who": k, "id": u.id})
		while s.i < s.team.size() and s.team[s.i].hp <= 0: s.i += 1
		if not front(s).is_empty(): ev.append({"t": "enter", "who": k, "id": front(s).id})
	if alive(b.e) == 0: b.over = "win"
	elif alive(b.p) == 0: b.over = "lose"

static func _act(b: Dictionary, who: String, move: String, r: Rng, ev: Array) -> void:
	var foe := "e" if who == "p" else "p"
	var a := front(b[who])
	var d := front(b[foe])
	if a.is_empty() or d.is_empty() or b.over != "": return
	if a.stun > 0:
		a.stun = 0
		ev.append({"t": "stunned", "who": who})
		return
	if move != "skill" or not can_skill(a):
		ev.append({"t": "attack", "who": who, "id": a.id})
		_hit(ev, who, a, d, 1.0, r)
		return
	ev.append({"t": "skill", "who": who, "id": a.id, "skill": a.skill})
	a.cd = COOLDOWN
	var status := func(w: String, s: String): ev.append({"t": "status", "who": w, "s": s})
	match a.skill:
		"blast": _hit(ev, who, a, d, 1.8, r)
		"pierce": _hit(ev, who, a, d, 1.5, r, true)
		"multi":
			for i in 3:
				if d.hp > 0: _hit(ev, who, a, d, 0.65, r)
		"execute": _hit(ev, who, a, d, 2.5 if d.hp < d.max * 0.4 else 1.0, r)
		"burn":
			if _hit(ev, who, a, d, 1.0, r):
				d.burn = 2
				status.call(foe, "burn")
		"poison":
			d.poison = 3
			status.call(foe, "poison")
		"stun":
			if _hit(ev, who, a, d, 0.8, r):
				d.stun = 1
				status.call(foe, "stun")
		"curse":
			if _hit(ev, who, a, d, 0.6, r):
				d.curse = 3
				status.call(foe, "curse")
		"drain":
			var dmg := _hit(ev, who, a, d, 1.2, r)
			if dmg: _heal(ev, who, a, dmg / 2.0)
		"rage":
			a.rage = 3
			status.call(who, "rage")
		"dodge":
			a.dodge = true
			status.call(who, "dodge")
		"shield":
			a.shield = 2
			status.call(who, "shield")
		"heal": _heal(ev, who, a, a.max * 0.35)
		"reflect":
			a.reflect = true
			status.call(who, "reflect")
		_: _hit(ev, who, a, d, 1.0, r)

static func _tick(b: Dictionary, who: String, ev: Array) -> void:
	var u := front(b[who])
	if u.is_empty() or u.hp <= 0: return
	if u.cd > 0: u.cd -= 1
	for x in [["burn", 0.08], ["poison", 0.1]]:
		if u[x[0]] > 0:
			var n := maxi(1, Rng.jround(u.max * x[1]))
			u.hp = maxi(0, u.hp - n)
			u[x[0]] -= 1
			ev.append({"t": "dot", "who": who, "s": x[0], "amt": n})
	for k in ["rage", "curse", "shield"]:
		if u[k] > 0: u[k] -= 1

## One side's half of a round. Returns the events for the screen to play.
static func turn(b: Dictionary, who: String, move: String, r: Rng) -> Array:
	var ev: Array = []
	if b.over != "": return ev
	_act(b, who, move, r, ev)
	_settle(b, ev)
	if b.over == "":
		_tick(b, who, ev)
		_settle(b, ev)
	if who == "e" or b.over != "": b.turn += 1
	return ev

static func best_deck(s: Dictionary) -> Array:
	var l := DB.all.filter(func(c): return Album.has(s, c.id))
	l.sort_custom(func(x, y):
		var a: int = x.atk * 2 + x.hp
		var b: int = y.atk * 2 + y.hp
		return a > b if a != b else x.no < y.no)
	return l.slice(0, DECK).map(func(c): return c.id)

static func valid(s: Dictionary, deck: Array) -> bool:
	return deck.size() == DECK and deck.all(func(id): return Album.has(s, id))

# ---- deck code, same as the web build: MT1-<15>-<2> ----
const B36 := "0123456789abcdefghijklmnopqrstuvwxyz"
static func _b36(n: int) -> String:
	return B36[(n / 36) % 36] + B36[n % 36]

static func encode(s: Dictionary, deck: Array) -> String:
	if not valid(s, deck): return ""
	var body := ""
	for id in deck: body += _b36(DB.by_id[id].no) + str(clampi(s.owned[id], 1, 9))
	body = body.to_upper()
	return "MT1-%s-%s" % [body, _b36(Rng.hash_str("MT1" + body) % 1296).to_upper()]

## Five card ids, or [] for anything that isn't a real code.
static func decode(text: String) -> Array:
	var t := text.to_upper().replace(" ", "").strip_edges()
	var re := RegEx.create_from_string("^MT1-([0-9A-Z]{15})-([0-9A-Z]{2})$")
	var m := re.search(t) if t.length() <= 64 else null
	if m == null or _b36(Rng.hash_str("MT1" + m.get_string(1)) % 1296).to_upper() != m.get_string(2): return []
	var ids: Array = []
	for i in DECK:
		var p := m.get_string(1).substr(i * 3, 3).to_lower()
		var no := B36.find(p[0]) * 36 + B36.find(p[1])
		if no < 1 or no > DB.all.size() or not (p[2] in "123456789") or ids.has(DB.all[no - 1].id): return []
		ids.append(DB.all[no - 1].id)
	return ids
