class_name Relics
extends RefCounted
## Charms: a drawn emblem each, and the row that lists what you carry.
const ART := {"club": "atk", "pearl": "coin", "bell": "spring", "robe": "storm", "pouch": "shop", "map": "earth", "scale": "star", "ledger": "event", "feather": "fire", "purse": "coin"}
const TONE := {"club": "#ff9a68", "pearl": "#a9cdf5", "bell": "#f0c878", "robe": "#9fe0d2", "pouch": "#ff8069", "map": "#c9a566", "scale": "#cdb4ff", "ledger": "#b9b0c8", "feather": "#ff9a68", "purse": "#f0c878"}

static func icon(id: String, s := 56.0) -> Control:
	var p := PanelContainer.new()
	p.custom_minimum_size = Vector2(s, s)
	p.add_theme_stylebox_override("panel", UI.box(Color(0.04, 0.035, 0.065, 0.95), Color(TONE[id]), int(s * 0.28), 3, 4))
	p.add_child(Glyph.new(ART[id], s * 0.56, Color(TONE[id])))
	p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	var r: Dictionary = DB.g.relics[id]
	p.tooltip_text = "%s\n%s" % [Game.nm(r), r.kd if Game.ko() else r.ed]
	return p

static func row(ids: Array, columns := 1) -> Control:
	var v := UI.vbox(10)
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_child(UI.label(Game.t("가진 부적 %d개", "Charms %d") % ids.size(), 24, UI.DIM, UI.bold))
	if ids.is_empty():
		v.add_child(UI.label(Game.t("사건이나 상인에게서 얻어요", "Found at events and merchants"), 24, UI.DIM))
		return v
	var g: Container = HFlowContainer.new() if columns == 1 else GridContainer.new()
	g.add_theme_constant_override("h_separation", 22)
	g.add_theme_constant_override("v_separation", 10)
	for id in ids:
		var h := UI.hbox(10)
		h.add_child(icon(id, 48))
		var t := UI.vbox(0)
		t.add_child(UI.label(Game.nm(DB.g.relics[id]), 22, UI.TEXT, UI.bold))
		t.add_child(UI.label(DB.g.relics[id].kd if Game.ko() else DB.g.relics[id].ed, 19, UI.DIM))
		h.add_child(t)
		g.add_child(h)
	v.add_child(g)
	return v
