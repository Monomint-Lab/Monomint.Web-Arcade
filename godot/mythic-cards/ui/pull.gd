class_name Pull
extends RefCounted
## A free pack given as a reward: its five cards on a sheet.
static func show_pack(p: Dictionary) -> void:
	Sfx.play("rar%d" % DB.by_id[p.cards[-1].id].tier)
	var v := UI.sheet(Game.t("황금 팩 · %s", "Golden pack · %s") % Game.nm(DB.region(p.reg)), 1240)
	var h := UI.hbox(20)
	h.alignment = BoxContainer.ALIGNMENT_CENTER
	for x in p.cards:
		var c := CardView.make(x.id, 214, {"plain": true, "badge": "NEW" if x.is_new else Game.t("중복", "Spare"), "badge_color": UI.MINT if x.is_new else Color("#a79fbd")})
		h.add_child(c)
	v.add_child(h)
	if p.completed: v.add_child(UI.label(Game.t("모음집 완성! 500코인과 기념 카드를 받았어요", "Album complete! 500 coins and a keepsake card"), 28, UI.GOLD))
	var sh: Sheet = v.get_meta("sheet")
	var b := UI.button(Game.t("바인더에 넣기", "Add to binder"), sh.close, "Primary", 300)
	b.size_flags_horizontal = Control.SIZE_SHRINK_END
	v.add_child(b)
