extends Control
## Background, the current screen, sheets on top of it, and the fade between screens.
const SCREENS := {"hub": "res://screens/hub.gd", "packs": "res://screens/packs.gd", "binder": "res://screens/binder.gd", "duel_setup": "res://screens/duel_setup.gd",
	"duel": "res://screens/duel.gd", "summon": "res://screens/summon.gd", "road": "res://screens/road.gd", "fight": "res://screens/fight.gd", "goals": "res://screens/goals.gd"}
var screen: Control
var screen_name := ""
var layer := Control.new()
var sheets := Control.new()
var fx := Control.new()
var veil := ColorRect.new()
var bg := ColorRect.new()
var busy := false
var keys := false              ## the last input was a key or a pad, so something should always be selected
var back_to: Control           ## what was selected under the first sheet

func _ready() -> void:
	Game.main = self
	theme = UI.make_theme()
	bg.material = ShaderMaterial.new()
	bg.material.shader = load("res://shaders/sky.gdshader")
	bg.material.set_shader_parameter("calm", 1.0 if Game.opt.calm else 0.0)
	veil.color = Color(0.02, 0.018, 0.035)
	veil.modulate.a = 1.0
	veil.mouse_filter = MOUSE_FILTER_IGNORE
	fx.mouse_filter = MOUSE_FILTER_IGNORE
	sheets.mouse_filter = MOUSE_FILTER_IGNORE
	for n in [bg, layer, sheets, fx, veil]:
		n.set_anchors_preset(PRESET_FULL_RECT)
		add_child(n)
	get_viewport().size_changed.connect(_fit)
	sheets.child_exiting_tree.connect(func(_c): _guard.call_deferred())
	_fit()
	go("hub")
	if OS.is_debug_build():
		for t in ["shots", "pad"]:
			if OS.get_cmdline_user_args().has(t): add_child(load("res://tests/%s.gd" % t).new())

## Keep clear of notches and rounded corners on phones.
func _fit() -> void:
	if not OS.has_feature("mobile"): return
	var win := Vector2(DisplayServer.window_get_size())
	var safe := Rect2(DisplayServer.get_display_safe_area())
	var k := get_viewport_rect().size.x / maxf(1.0, win.x)
	for n in [layer, sheets]:
		n.offset_left = safe.position.x * k
		n.offset_right = -maxf(0, win.x - safe.end.x) * k

func go(n: String, args := {}) -> void:
	if busy: return
	busy = true
	close_all()
	var quick: bool = Game.opt.calm
	var tw := create_tween()
	if screen: tw.tween_property(veil, "modulate:a", 1.0, 0.0 if quick else 0.14)
	tw.tween_callback(func():
		if screen: screen.queue_free()
		for c in fx.get_children(): c.queue_free()
		screen_name = n
		screen = Control.new()
		screen.set_script(load(SCREENS[n]))
		screen.set("args", args)
		screen.set_anchors_preset(PRESET_FULL_RECT)
		layer.add_child(screen)
		if n not in ["duel", "summon", "fight"]: tint()
		Sfx.track("music_duel" if n in ["duel", "summon", "fight"] else "music_hub")
		busy = false)
	tw.tween_property(veil, "modulate:a", 0.0, 0.0 if quick else 0.22)

## The sky takes a little of the place's colour.
func tint(c := Color(0.30, 0.22, 0.52)) -> void:
	bg.material.set_shader_parameter("tint", Vector3(c.r, c.g, c.b))

func add_sheet(sh: Control) -> void:
	sh.set_anchors_preset(PRESET_FULL_RECT)
	if top_sheet() == null: back_to = get_viewport().gui_get_focus_owner()
	sheets.add_child(sh)
	_guard.call_deferred()

## Only the top sheet can hold the selection; closing it gives the selection back.
func _guard() -> void:
	if not is_inside_tree(): return
	var top := top_sheet()
	layer.focus_behavior_recursive = FOCUS_BEHAVIOR_DISABLED if top else FOCUS_BEHAVIOR_INHERITED
	for c in sheets.get_children(): c.focus_behavior_recursive = FOCUS_BEHAVIOR_INHERITED if c == top else FOCUS_BEHAVIOR_DISABLED
	if not keys or get_viewport().gui_get_focus_owner(): return
	if top == null and is_instance_valid(back_to) and back_to.is_visible_in_tree() and back_to.focus_mode == FOCUS_ALL: back_to.grab_focus()
	else: _select()

func _input(e: InputEvent) -> void:
	if e is InputEventMouseButton or e is InputEventScreenTouch: keys = false
	elif e is InputEventKey or e is InputEventJoypadButton or e is InputEventAction: keys = true

## The main button of the top sheet or the screen.
func _select() -> void:
	var host: Control = top_sheet() if top_sheet() else screen
	if host == null: return
	var f: Control = null
	for b in host.find_children("*", "BaseButton", true, false):
		if not b.is_visible_in_tree() or b.disabled or b.focus_mode != FOCUS_ALL: continue
		if f == null or b.has_meta("primary"): f = b
	if f: f.grab_focus()

func top_sheet() -> Control:
	for i in range(sheets.get_child_count() - 1, -1, -1):
		var c := sheets.get_child(i)
		if not c.is_queued_for_deletion(): return c
	return null

func close_all() -> void:
	for c in sheets.get_children(): c.queue_free()

func _unhandled_input(e: InputEvent) -> void:
	if busy: return
	if e.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		var sh := top_sheet()
		if sh: sh.call("close")
		elif screen and screen.has_method("back"): screen.call("back")
		elif screen_name == "hub": UI.settings()
	elif e is InputEventKey and e.pressed and e.keycode == KEY_F11:
		Game.opt.full = not Game.opt.full
		Game.apply_options()
		Game.save()
	elif e.is_action_pressed("ui_left") or e.is_action_pressed("ui_right") or e.is_action_pressed("ui_up") or e.is_action_pressed("ui_down"):
		## first press of a key or pad with nothing selected: pick the screen's main button
		if get_viewport().gui_get_focus_owner() == null:
			_select()
			get_viewport().set_input_as_handled()
