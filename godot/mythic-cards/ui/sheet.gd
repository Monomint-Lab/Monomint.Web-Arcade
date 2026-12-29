class_name Sheet
extends Control
## Something shown over the screen. Esc, the ✕ or a click outside closes it. core/main.gd moves the selection in and back.
var closable := true
var on_close := Callable()

func _ready() -> void:
	var d := ColorRect.new()
	d.color = Color(0.015, 0.012, 0.03, 0.80)
	UI.pin(d, 0, 0, 1, 1, -400, -400, 400, 400)
	d.gui_input.connect(func(e: InputEvent): if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT: close())
	add_child(d)
	move_child(d, 0)

func close() -> void:
	if not closable or is_queued_for_deletion(): return
	Sfx.play("back")
	queue_free()
	if on_close.is_valid(): on_close.call()
