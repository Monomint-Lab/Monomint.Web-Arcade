extends SceneTree
## Loads every script so a parse error shows up here, not on a player's screen.
func _init() -> void:
	await process_frame
	var bad := 0
	for d in ["rules", "core", "ui", "screens"]:
		for f in DirAccess.get_files_at("res://" + d):
			if f.ends_with(".gd") and not load("res://%s/%s" % [d, f]).can_instantiate():
				printerr("BAD ", d, "/", f)
				bad += 1
	print("COMPILE ", "OK" if bad == 0 else "FAIL")
	quit(1 if bad else 0)
