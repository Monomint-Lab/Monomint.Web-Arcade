extends SceneTree
## Finds each stage's boss strength by automatic battles and prints the table for rules/boss.gd.
##   godot --headless --path . -s tools/tune.gd [-- check]
## The players: decks a person would really have by then, the best five from that many packs.
const PACKS := [[1, 3], [6, 9], [11, 20], [16, 32], [21, 48], [26, 70]]   ## from stage, packs opened
const DECKS := 30
const RUNS := 6

func target(n: int) -> float:
	var t := lerpf(0.93, 0.62, (n - 1) / 29.0)
	return t - (0.12 if n % 5 == 0 else 0.0)

func decks(packs: int) -> Array:
	var out: Array = []
	for i in DECKS:
		var s := Album.new_state()
		var r := Rng.new(500 + i)
		s.coins = packs * Album.PACK
		for p in packs: Album.open_pack(s, r, DB.reg_ids[(i + p / 6) % 10], false, "2026-01-01")
		out.append([s, Duel.best_deck(s)])
	return out

func rate(pool: Array, n: int, k: float) -> Array:
	var wins := 0
	var turns := 0
	for i in pool.size():
		for j in RUNS:
			var b := Boss.start(pool[i][1], n, pool[i][0], k)
			var r := Rng.new(i * 97 + j * 13 + n)
			while b.over == "": Boss.auto_turn(b, r)
			wins += int(b.over == "win")
			turns += b.turn
	var total := float(pool.size() * RUNS)
	return [wins / total, turns / total]

func _init() -> void:
	DB.ready()
	var check := OS.get_cmdline_user_args().has("check")
	var pools := {}
	for x in PACKS: pools[x[0]] = decks(x[1])
	var table: Array = []
	var floor_ := 0.0
	for n in range(1, 31):
		var pool: Array = []
		for x in PACKS:
			if n >= x[0]: pool = pools[x[0]]
		var k := 1.0
		if check: k = Boss.TUNE[n - 1]
		else:
			var lo := 0.2
			var hi := 4.0
			for i in 9:
				k = (lo + hi) / 2
				if rate(pool, n, k)[0] > target(n): lo = k
				else: hi = k
			k = snappedf(k, 0.01)
		table.append(k)
		var got := rate(pool, n, k)
		var st := Boss.stats(n, k)
		print("stage %2d  target %.0f%%  win %.0f%%  turns %.1f  hp %d atk %d" % [n, target(n) * 100, got[0] * 100, got[1], st.hp, st.atk])
	print("const TUNE := ", table)
	quit()
