extends RefCounted
## The expedition half of tests/shots.gd.
func run(t: Node) -> void:
	var M: Node = Game.main
	Game.run = {}
	await t.go("road")
	await t.shot("20road")
	M.screen._begin(Expedition.start(Game.s, Rng.new(11), "kr"))
	Game.run.relics = ["club", "pearl"]
	M.screen.fill()
	await t.w(0.4)
	await t.shot("21map")
	M.screen._step(0)
	await t.w(1.6)
	await t.shot("22fight")
	M.screen._best()
	await t.w(0.4)
	await t.shot("23picked")
	M.screen._play()
	await t.w(1.3)
	await t.shot("24score")
	await t.w(1.6)
	await t.shot("25hit")
	var guard := 0
	while M.screen_name == "fight" and guard < 60:
		guard += 1
		if not M.screen.busy and M.screen.rd.over == "":
			M.screen._best()
			M.screen._play()
		await t.w(0.7)
	await t.w(1.0)
	await t.shot("26map2")
	Game.run.shop = ["bell", "robe", "scale"]
	M.screen._shop()
	await t.w(0.4)
	await t.shot("27shop")
	M.close_all()
	Game.run.shop = null
	Game.run.event = "goblin"
	M.screen._event("goblin")
	await t.w(0.4)
	await t.shot("28event")
	M.close_all()
	Game.run.event = null
	Game.run.row = 5
	Game.run.col = 0
	Game.run.path = [0, 0, 0, 0, 0, 0]
	for id in DB.by_id:
		if not DB.by_id[id].keep: Game.s.owned[id] = 3
	M.screen._step(0)
	await t.w(1.5)
	await t.shot("29boss")
	guard = 0
	while M.top_sheet() == null and guard < 80:
		guard += 1
		if not M.screen.busy and M.screen.rd.over == "":
			M.screen._best()
			M.screen._play()
		await t.w(0.6)
	await t.w(0.5)
	await t.shot("30end")
	print("run left ", Game.run, " clear ", Game.s.runClear)
	await t.go("binder", {"reg": "gr"})
	await t.shot("31binderfull")
