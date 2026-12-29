extends Node
## Drives the real screens and saves pictures: godot --path . -- shots <out dir> [en]
var out := ""
func w(t: float) -> void: await get_tree().create_timer(t).timeout
## Frames are drawn only for the pictures (needs --fixed-fps; remove if the game gets GPU particles).
func shot(n: String) -> void:
	RenderingServer.render_loop_enabled = true
	for i in 4: await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(out + "/" + n + ".png")
	RenderingServer.render_loop_enabled = false
	print("shot ", n)
func go(n: String, a := {}) -> void:
	Game.go(n, a)
	await w(1.1)
func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	out = a[1]
	RenderingServer.render_loop_enabled = false
	Game.s = Album.new_state()
	Game.run = {}
	Game.opt.lang = "en" if a.has("en") else "ko"
	Game.opt.tips = {"boss": true, "duel": true, "road": true, "fight": true}
	Game.rng = Rng.new(7)
	var M: Node = Game.main
	await go("hub")
	await shot("01hub0")
	await go("packs")
	await shot("02packs")
	M.screen.open("basic")
	await w(0.7)
	await shot("03pack")
	M.screen.big.set_peel(0.5)
	await w(0.3)
	await shot("03peel")
	M.screen.big.finish()
	await w(0.75)
	await shot("03burst")
	await w(1.8)
	await shot("04dealt")
	M.screen._pick(M.screen.cards[0])
	M.screen._pick(M.screen.cards[4])
	await w(0.35)
	await shot("05turn")
	M.screen.flip_all()
	await w(2.8)
	await shot("06sum")
	Game.s.coins = 5000
	M.screen._to_shelf()
	M.screen.open("ten")
	await w(0.3)
	M.screen.big.finish()
	await w(2.6)
	M.screen.flip_all()
	await w(4.0)
	await shot("07ten")
	await go("binder")
	await shot("08binder")
	M.screen.turn("jp")
	await w(0.3)
	await shot("08turn")
	await w(0.8)
	await shot("08after")
	M.screen.turn("kr")
	await w(1.0)
	Detail.open("kr36", ["kr36", "kr01"])
	await w(1.0)
	await shot("09detail")
	M.close_all()
	Detail.open("kr40")
	await w(0.5)
	await shot("10missing")
	await go("hub")
	await shot("11hub")
	await go("duel_setup")
	await shot("12setup")
	await go("summon", {"stage": 1})
	await w(0.6)
	await shot("13battle")
	M.screen._summon(0)
	await w(0.45)
	await shot("14summon")
	await w(0.8)
	M.screen._summon(0)
	await w(1.0)
	await shot("14field")
	M.screen._do(0, "skill")
	await w(0.35)
	await shot("15cutin")
	await w(0.75)
	await shot("15hit")
	await w(2.0)
	M.screen._do(1, "attack")
	await w(2.0)
	M.screen._end_turn()
	await w(0.5)
	await shot("15boss")
	await w(3.0)
	Game.opt.auto = true
	Game.opt.x2 = true
	M.screen._auto()
	for i in 160:
		await w(0.5)
		if M.top_sheet(): break
	await w(0.5)
	await shot("16result")
	print("coins ", Game.s.coins, " stage ", Game.s.stage)
	Game.opt.auto = false
	Game.opt.x2 = false
	await go("goals")
	await shot("17goals")
	UI.settings()
	await w(0.4)
	await shot("18settings")
	if FileAccess.file_exists("res://tests/shots2.gd"): await load("res://tests/shots2.gd").new().run(self)
	get_tree().quit()
