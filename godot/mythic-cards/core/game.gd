extends Node
## The save, settings, language and screen changes. Everything stays on this device.
signal wallet_changed
signal lang_changed

const SAVE := "user://album.json"
const VERSION := "0.2.0"
var s: Dictionary
var run: Dictionary = {}          ## the expedition in progress, or {}
var opt := {"lang": "", "sfx": 0.8, "music": 0.5, "x2": false, "auto": false, "calm": false, "full": false, "tips": {}}
var rng := Rng.new()
var main: Node                    ## core/main.gd registers itself here
var fake_today := ""              ## tests only

func _init() -> void:
	DB.ready()
	DB.g.goals = DB.g.goals.filter(func(x): return x.k != "plays")   ## the web version's mini games are not here
	for r in DB.g.regions:
		if r.id == "sla": r.ko = "슬라브(동유럽)"   ## people asked what "슬라브" is
	s = Album.new_state()

func _ready() -> void:
	load_all()
	if opt.lang == "": opt.lang = "ko" if OS.get_locale_language() == "ko" else "en"
	apply_options()

func _read(path: String) -> Dictionary:
	if not FileAccess.file_exists(path): return {}
	var v: Variant = DB.ints(JSON.parse_string(FileAccess.get_file_as_string(path)))
	return v if typeof(v) == TYPE_DICTIONARY and v.has("state") else {}

## The last good copy is kept beside the save, so a cut-off write never loses an album.
func load_all() -> void:
	var raw := _read(SAVE)
	if raw.is_empty(): raw = _read(SAVE + ".bak")
	s = Album.sanitize(raw.get("state"))
	run = Expedition.check(raw.get("run"))
	var o: Variant = raw.get("opt")
	if typeof(o) == TYPE_DICTIONARY:
		for k in opt:
			var numeric: bool = typeof(opt[k]) == TYPE_FLOAT and typeof(o.get(k)) in [TYPE_INT, TYPE_FLOAT]
			if numeric or typeof(o.get(k)) == typeof(opt[k]): opt[k] = clampf(o[k], 0, 1) if numeric else o[k]

func save() -> void:
	if not _read(SAVE).is_empty(): DirAccess.copy_absolute(SAVE, SAVE + ".bak")
	var f := FileAccess.open(SAVE + ".tmp", FileAccess.WRITE)
	if f == null: return
	f.store_string(JSON.stringify({"state": s, "run": run if run.get("over", "x") == "" else null, "opt": opt}))
	f.close()
	DirAccess.rename_absolute(SAVE + ".tmp", SAVE)
	wallet_changed.emit()

func apply_options() -> void:
	Sfx.volumes(opt.sfx, opt.music)
	if not OS.has_feature("web") and not OS.has_feature("mobile") and DisplayServer.get_name() != "headless":
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN if opt.full else DisplayServer.WINDOW_MODE_WINDOWED)

func today() -> String:
	return fake_today if fake_today != "" else Time.get_date_string_from_system()

func ko() -> bool: return opt.lang == "ko"
func t(k: String, e: String) -> String: return k if ko() else e
## A table row that has .ko and .en
func nm(d: Dictionary) -> String: return d.ko if ko() else d.en
func card(id: String) -> String: return nm(DB.by_id[id])
func fmt(n: int) -> String:
	var a := str(absi(n))
	var o := ""
	for i in a.length():
		if i > 0 and (a.length() - i) % 3 == 0: o += ","
		o += a[i]
	return ("-" if n < 0 else "") + o

func stars(n: int) -> void: Album.add_stars(s, n, today())
func go(screen: String, args := {}) -> void: main.go(screen, args)
func has_alert() -> bool: return Album.goals_ready(s).size() > 0 or Album.can_attend(s, today()) or Album.season_ready(s, today()) > 0

func _notification(what: int) -> void:
	if what in [NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_PAUSED] and s.packs + s.battles + s.runs > 0: save()
