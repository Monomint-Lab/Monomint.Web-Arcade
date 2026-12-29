extends Node
## Can every button be reached with a pad or arrow keys alone? godot --path . -- pad
func w(t: float) -> void: await get_tree().create_timer(t).timeout
func press(a: String) -> void:
	for down in [true, false]:
		var e := InputEventAction.new()
		e.action = a
		e.pressed = down
		Input.parse_input_event(e)
		await get_tree().process_frame
func walk(n: String, host: Node) -> void:
	var all := host.find_children("*", "Control", true, false).filter(func(c): return c.is_visible_in_tree() and c.focus_mode == Control.FOCUS_ALL and not (c is BaseButton and c.disabled))
	await press("ui_down")
	var first := get_viewport().gui_get_focus_owner()
	var seen := {}
	var queue := [first] if first else []
	while queue:
		var c: Control = queue.pop_front()
		if seen.has(c): continue
		seen[c] = true
		for a in ["ui_left", "ui_right", "ui_up", "ui_down"]:
			c.grab_focus()
			await press(a)
			var o := get_viewport().gui_get_focus_owner()
			if o and not seen.has(o): queue.append(o)
	var miss := all.filter(func(c): return not seen.has(c))
	var out := seen.keys().filter(func(c): return not host.is_ancestor_of(c))
	print("PAD %s first=%s reach %d/%d outside %d" % [n, first, seen.size(), all.size(), out.size()])
	for c in miss.slice(0, 6): print("   miss ", c, " ", c.get("text"), " ", c.get_global_rect())
	if first: first.release_focus()
func _ready() -> void:
	Game.s = Album.new_state()
	Game.s.coins = 9000
	Game.run = {}
	Game.opt.tips = {"boss": true, "duel": true, "road": true, "fight": true}
	Game.opt.calm = true
	Game.rng = Rng.new(7)
	var i := 0
	for id in DB.by_id:
		if not DB.by_id[id].keep and i % 3 == 0: Game.s.owned[id] = 2
		i += 1
	var M: Node = Game.main
	for n in ["hub", "packs", "binder", "duel_setup", "goals", "road"]:
		Game.go(n)
		await w(0.5)
		await walk(n, M.screen)
	UI.settings()
	await w(0.3)
	await walk("settings", M.top_sheet())
	M.close_all()
	Detail.open("kr01", ["kr01", "kr04"])
	await w(0.3)
	await walk("detail", M.top_sheet())
	M.close_all()
	M.screen._begin(Expedition.start(Game.s, Rng.new(11), "kr"))
	await w(0.3)
	await walk("map", M.screen)
	M.screen._step(0)
	await w(0.8)
	await walk("fight", M.screen)
	Game.s.deck = Duel.best_deck(Game.s)
	Game.go("summon", {"stage": 1})
	await w(1.0)
	M.screen._summon(0)
	await w(1.0)
	await walk("summon", M.screen)
	Game.go("packs")
	await w(0.5)
	M.screen.open("basic")
	await w(0.5)
	await walk("pack", M.screen)
	M.screen.big.pressed.emit()
	await w(1.5)
	await walk("cards", M.screen)
	get_tree().quit()
