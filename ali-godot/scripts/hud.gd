class_name Hud
extends CanvasLayer
## All 2D interface: HUD, minimap, dialogue, speech bubbles, toasts, title screen and pause menu.

const GREEN := Color("01411c")
const YELLOW := Color("ffcc00")
const PINK := Color("e6007e")
const TEAL := Color("00a19a")
const CREAM := Color("fff7e6")
const INK := Color("141414")

var game
var f_bold: FontFile
var f_xbold: FontFile
var f_med: FontFile
var f_urdu: FontFile
var hud: Control
var money_lbl: Label
var clock_lbl: Label
var kites_lbl: Label
var boost_lbl: Label
var obj_panel: PanelContainer
var obj_ur: Label
var obj_en: Label
var obj_dist: Label
var arrow: Control
var timer_panel: Panel
var timer_fill: ColorRect
var timer_lbl: Label
var hint_lbl: Label
var hint_t := 0.0
var prompt_panel: PanelContainer
var prompt_lbl: Label
var last_prompt := "-"
var toast_panel: PanelContainer
var toast_title: Label
var toast_sub: Label
var toast_q: Array = []
var toast_t := 0.0
var speed_lbl: Label
var minimap: Control
var bigmap: Control
var bubbles_layer: Control
var bubbles: Array = []
var dialog_panel: PanelContainer
var dialog_who: Label
var dialog_who_panel: PanelContainer
var dialog_ur: Label
var dialog_en: Label
var dialog_open := false
var dialog_lines: Array = []
var dialog_i := 0
var dialog_done: Callable
var dialog_closed_at := 0
var cricket_panel: PanelContainer
var cricket_runs: Label
var cricket_need: Label
var crmsg: VBoxContainer
var crmsg_big: Label
var crmsg_small: Label
var crmsg_t := 0.0
var title: Control
var pause_ui: Control
var pause_open := false
var obj = null
var b_play: Button
var b_new: Button

func setup(g) -> void:
	game = g
	layer = 10
	f_bold = load("res://assets/fonts/Baloo2-Bold.woff2")
	f_xbold = load("res://assets/fonts/Baloo2-ExtraBold.woff2")
	f_med = load("res://assets/fonts/Baloo2-Medium.woff2")
	f_urdu = load("res://assets/fonts/NotoNastaliqUrdu-Bold.woff2")
	var th := Theme.new()
	th.default_font = f_bold
	th.default_font_size = 20
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.theme = th
	add_child(root)
	bubbles_layer = Control.new()
	bubbles_layer.set_anchors_preset(Control.PRESET_FULL_RECT)
	bubbles_layer.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(bubbles_layer)
	hud = Control.new()
	hud.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.visible = false
	root.add_child(hud)
	_build_hud()
	_build_dialog(root)
	_build_title(root)
	_build_pause(root)
	_build_bigmap(root)
	_build_credits(root)
	_build_menu(root)

# ---------- style helpers ----------
## Anchor a control at (ax, ay) of the screen (0, 0.5 or 1 on each axis) with an offset; it grows away from the edge.
func anchor(c: Control, ax: float, ay: float, ox: float, oy: float) -> void:
	c.anchor_left = ax; c.anchor_right = ax; c.anchor_top = ay; c.anchor_bottom = ay
	c.grow_horizontal = Control.GROW_DIRECTION_BEGIN if ax >= 1.0 else (Control.GROW_DIRECTION_BOTH if ax > 0.0 else Control.GROW_DIRECTION_END)
	c.grow_vertical = Control.GROW_DIRECTION_BEGIN if ay >= 1.0 else (Control.GROW_DIRECTION_BOTH if ay > 0.0 else Control.GROW_DIRECTION_END)
	c.offset_left = ox; c.offset_right = ox; c.offset_top = oy; c.offset_bottom = oy

func box(bg: Color, border: Color = YELLOW, radius: int = 14, bw: int = 3, pad: int = 10) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(bw)
	s.set_corner_radius_all(radius)
	s.content_margin_left = pad + 4; s.content_margin_right = pad + 4
	s.content_margin_top = pad * 0.5; s.content_margin_bottom = pad * 0.5
	s.shadow_color = Color(PINK, 0.9) if bw > 0 else Color(0, 0, 0, 0.3)
	s.shadow_size = 3 if bw > 0 else 6
	s.anti_aliasing = true
	return s

func label(text: String, size: int = 20, col: Color = CREAM, font: FontFile = null, outline: int = 0) -> Label:
	var l := Label.new()
	l.text = text
	var ls := LabelSettings.new()
	ls.font = font if font else f_bold
	ls.font_size = size
	ls.font_color = col
	if outline > 0:
		ls.outline_size = outline
		ls.outline_color = Color(0, 0, 0, 0.75)
	l.label_settings = ls
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l

func panel(style: StyleBoxFlat) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", style)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p

func button(text: String, primary: bool = true) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(340, 58 if primary else 48)
	b.add_theme_font_override("font", f_xbold)
	b.add_theme_font_size_override("font_size", 26 if primary else 21)
	var n := box(YELLOW if primary else Color(1, 1, 1, 0.06), Color(0, 0, 0, 0) if primary else Color(1, 1, 1, 0.45), 14, 0 if primary else 2, 8)
	n.shadow_size = 0
	# hover / keyboard focus = yellow highlight, on whichever button it is (never stuck on one)
	var h := n.duplicate() as StyleBoxFlat
	h.bg_color = Color("ffd84d") if primary else YELLOW
	h.border_color = Color(0, 0, 0, 0)
	var p := n.duplicate() as StyleBoxFlat
	p.bg_color = Color("e6b800")
	var dis := n.duplicate() as StyleBoxFlat
	dis.bg_color = Color(1, 1, 1, 0.03)
	b.add_theme_stylebox_override("normal", n)
	b.add_theme_stylebox_override("hover", h)
	b.add_theme_stylebox_override("pressed", p)
	b.add_theme_stylebox_override("focus", h)
	b.add_theme_stylebox_override("disabled", dis)
	b.add_theme_color_override("font_color", INK if primary else CREAM)
	b.add_theme_color_override("font_disabled_color", Color(CREAM, 0.45))
	for k in ["font_hover_color", "font_pressed_color", "font_focus_color", "font_hover_pressed_color"]:
		b.add_theme_color_override(k, INK)
	b.mouse_entered.connect(b.grab_focus)   # mouse and keyboard share one highlight
	return b

func stripes() -> HBoxContainer:
	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 0)
	hb.custom_minimum_size = Vector2(0, 10)
	var cols := [PINK, YELLOW, TEAL, Color.WHITE, Color("ff6a00")]
	for i in 30:
		var c := ColorRect.new()
		c.color = cols[i % cols.size()]
		c.custom_minimum_size = Vector2(18 if i % 5 != 3 else 6, 10)
		c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		hb.add_child(c)
	return hb

# ---------- HUD ----------
func _build_hud() -> void:
	var tl := VBoxContainer.new()
	tl.position = Vector2(22, 18)
	tl.add_theme_constant_override("separation", 6)
	hud.add_child(tl)
	var mp := panel(box(Color(GREEN, 0.9)))
	money_lbl = label("Rs 500", 32, YELLOW, f_xbold)
	mp.add_child(money_lbl)
	tl.add_child(mp)
	for i in 3:
		var pp := panel(box(Color(0, 0, 0, 0.5), YELLOW, 99, 0, 6))
		var l := label("", 19, CREAM)
		pp.add_child(l)
		tl.add_child(pp)
		if i == 0: clock_lbl = l
		elif i == 1: kites_lbl = l
		else:
			boost_lbl = l
			pp.add_theme_stylebox_override("panel", box(TEAL, YELLOW, 99, 0, 6))
	# objective
	obj_panel = panel(box(Color(GREEN, 0.9)))
	obj_panel.custom_minimum_size = Vector2(560, 0)
	anchor(obj_panel, 0.5, 0.0, 0, 16)
	var hb := HBoxContainer.new()
	hb.add_theme_constant_override("separation", 14)
	obj_panel.add_child(hb)
	arrow = ArrowView.new()
	arrow.custom_minimum_size = Vector2(44, 44)
	hb.add_child(arrow)
	var vb := VBoxContainer.new()
	vb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	vb.add_theme_constant_override("separation", -4)
	obj_ur = label("", 21, CREAM)
	obj_en = label("", 16, Color(CREAM, 0.8), f_med)
	vb.add_child(obj_ur); vb.add_child(obj_en)
	hb.add_child(vb)
	obj_dist = label("", 22, YELLOW, f_xbold)
	obj_dist.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	hb.add_child(obj_dist)
	obj_panel.visible = false
	hud.add_child(obj_panel)
	# timer
	timer_panel = Panel.new()
	timer_panel.custom_minimum_size = Vector2(420, 30)
	anchor(timer_panel, 0.5, 0.0, 0, 108)
	timer_panel.add_theme_stylebox_override("panel", box(Color(0, 0, 0, 0.55), Color.WHITE, 99, 2, 0))
	timer_fill = ColorRect.new()
	timer_fill.color = Color("ff7a1a")
	timer_fill.position = Vector2(3, 3)
	timer_fill.size = Vector2(414, 24)
	timer_panel.add_child(timer_fill)
	timer_lbl = label("", 17, CREAM, f_bold, 4)
	timer_lbl.set_anchors_preset(Control.PRESET_FULL_RECT)
	timer_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	timer_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	timer_panel.add_child(timer_lbl)
	timer_panel.visible = false
	hud.add_child(timer_panel)
	hint_lbl = label("", 18, CREAM)
	var hp := panel(box(Color("d7263d"), YELLOW, 99, 0, 6))
	anchor(hp, 0.5, 0.0, 0, 146)
	hp.add_child(hint_lbl)
	hp.visible = false
	hint_lbl.set_meta("panel", hp)
	hud.add_child(hp)
	# prompt
	prompt_panel = panel(box(Color(GREEN, 0.92)))
	anchor(prompt_panel, 0.5, 1.0, 0, -70)
	var ph := HBoxContainer.new()
	ph.add_theme_constant_override("separation", 12)
	var kc := panel(box(CREAM, Color(0, 0, 0, 0), 8, 0, 4))
	kc.add_child(label("E", 22, INK, f_xbold))
	ph.add_child(kc)
	prompt_lbl = label("", 23, CREAM)
	ph.add_child(prompt_lbl)
	prompt_panel.add_child(ph)
	prompt_panel.visible = false
	hud.add_child(prompt_panel)
	# toast
	toast_panel = panel(box(Color(0.04, 0.04, 0.04, 0.85), YELLOW, 18, 3, 14))
	anchor(toast_panel, 0.5, 0.3, 0, 0)
	var tv := VBoxContainer.new()
	tv.alignment = BoxContainer.ALIGNMENT_CENTER
	toast_title = label("", 34, YELLOW, f_xbold)
	toast_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	toast_sub = label("", 19, CREAM, f_med)
	toast_sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tv.add_child(toast_title); tv.add_child(toast_sub)
	toast_panel.add_child(tv)
	toast_panel.modulate.a = 0.0
	hud.add_child(toast_panel)
	# speed
	speed_lbl = label("0", 64, Color.WHITE, f_xbold, 8)
	var kmh := label("km/h", 20, YELLOW, f_bold, 4)
	kmh.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	kmh.custom_minimum_size = Vector2(160, 0)
	anchor(kmh, 1.0, 1.0, -34, -14)
	speed_lbl.set_meta("unit", kmh)
	hud.add_child(kmh)
	speed_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	speed_lbl.custom_minimum_size = Vector2(160, 0)
	anchor(speed_lbl, 1.0, 1.0, -34, -36)
	speed_lbl.visible = false
	hud.add_child(speed_lbl)
	# minimap (round, clipped)
	var mm_frame := Panel.new()
	mm_frame.custom_minimum_size = Vector2(212, 212)
	anchor(mm_frame, 1.0, 0.0, -22, 18)
	var ring := box(Color("d8c6a2"), YELLOW, 106, 4, 0)
	ring.shadow_size = 5
	mm_frame.add_theme_stylebox_override("panel", ring)
	mm_frame.clip_children = CanvasItem.CLIP_CHILDREN_AND_DRAW
	hud.add_child(mm_frame)
	minimap = MiniMapView.new()
	minimap.hud = self
	minimap.set_anchors_preset(Control.PRESET_FULL_RECT)
	mm_frame.add_child(minimap)
	# key hints on a dark see-through pill so they read over bright walls and sky
	var pill_style := box(Color(0, 0, 0, 0.55), Color(0, 0, 0, 0), 14, 0, 6)
	pill_style.shadow_size = 0
	var keys_pill := panel(pill_style)
	keys_pill.add_child(label("M: Map   ·   Esc: Pause", 16, CREAM, f_med, 0))
	anchor(keys_pill, 1.0, 0.0, -20, 236)
	hud.add_child(keys_pill)
	# cricket
	cricket_panel = panel(box(Color(GREEN, 0.92)))
	cricket_panel.custom_minimum_size = Vector2(460, 0)
	anchor(cricket_panel, 0.5, 0.0, 0, 16)
	var cv := VBoxContainer.new()
	cv.add_theme_constant_override("separation", -2)
	cricket_runs = label("0/0", 44, YELLOW, f_xbold)
	cricket_need = label("", 19, CREAM)
	var how := label("Space / click: shot maaro jab gend aaye", 15, Color(CREAM, 0.8), f_med)
	for l in [cricket_runs, cricket_need, how]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		cv.add_child(l)
	cricket_panel.add_child(cv)
	cricket_panel.visible = false
	hud.add_child(cricket_panel)
	crmsg = VBoxContainer.new()
	crmsg.custom_minimum_size = Vector2(800, 0)
	anchor(crmsg, 0.5, 0.38, 0, 0)
	crmsg_big = label("", 110, YELLOW, f_xbold, 14)
	crmsg_small = label("", 26, CREAM, f_bold, 6)
	for l in [crmsg_big, crmsg_small]:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		crmsg.add_child(l)
	crmsg.visible = false
	hud.add_child(crmsg)

func _build_dialog(root: Control) -> void:
	dialog_panel = panel(box(Color(GREEN, 0.95), YELLOW, 18, 3, 16))
	dialog_panel.custom_minimum_size = Vector2(940, 150)
	anchor(dialog_panel, 0.5, 1.0, 0, -36)
	dialog_panel.mouse_filter = Control.MOUSE_FILTER_STOP
	dialog_panel.gui_input.connect(_on_dialog_input)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 4)
	dialog_who_panel = panel(box(PINK, PINK, 99, 0, 6))
	dialog_who = label("", 20, Color.WHITE, f_xbold)
	dialog_who_panel.add_child(dialog_who)
	dialog_who_panel.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	vb.add_child(dialog_who_panel)
	dialog_ur = label("", 28, CREAM, f_bold)
	dialog_ur.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dialog_en = label("", 19, Color(CREAM, 0.8), f_med)
	dialog_en.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var nx := label("Aage  ▸  (E / Space)", 15, YELLOW, f_bold)
	nx.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	vb.add_child(dialog_ur); vb.add_child(dialog_en); vb.add_child(nx)
	dialog_panel.add_child(vb)
	dialog_panel.visible = false
	root.add_child(dialog_panel)

func _build_title(root: Control) -> void:
	title = Control.new()
	title.set_anchors_preset(Control.PRESET_FULL_RECT)
	var shade := ColorRect.new()
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	shade.color = Color(0, 0.08, 0.03, 0.35)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	title.add_child(shade)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	title.add_child(center)
	var card := PanelContainer.new()
	var st := box(Color(GREEN, 0.93), YELLOW, 22, 4, 0)
	st.shadow_size = 6
	card.add_theme_stylebox_override("panel", st)
	card.custom_minimum_size = Vector2(640, 0)
	center.add_child(card)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", 0)
	card.add_child(vb)
	vb.add_child(stripes())
	var inner := MarginContainer.new()
	for m in ["margin_left", "margin_right"]:
		inner.add_theme_constant_override(m, 34)
	inner.add_theme_constant_override("margin_top", 6)
	inner.add_theme_constant_override("margin_bottom", 20)
	vb.add_child(inner)
	var col := VBoxContainer.new()
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.add_theme_constant_override("separation", 6)
	inner.add_child(col)
	var ur := label("علی", 118, YELLOW, f_urdu, 0)
	ur.label_settings.shadow_color = Color("8a2a00")
	ur.label_settings.shadow_offset = Vector2(0, 5)
	ur.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(ur)
	var en := label("A L I", 66, Color.WHITE, f_xbold)
	en.label_settings.shadow_color = PINK
	en.label_settings.shadow_offset = Vector2(0, 4)
	en.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(en)
	var tag := label("\"Jinne Lahore nahi vekhya, oh jamya hi nahi.\"", 22, CREAM)
	tag.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(tag)
	var tag2 := label("Whoever hasn't seen Lahore hasn't truly been born.", 18, Color(CREAM, 0.8), f_med)
	tag2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(tag2)
	var chips := HBoxContainer.new()
	chips.alignment = BoxContainer.ALIGNMENT_CENTER
	chips.add_theme_constant_override("separation", 8)
	for c in (["Rickshaw Savari", "Naan Delivery", "Chai Tray", "15 Patangein"] if Jobs.ENABLED else ["Garam Naan", "Rickshaw Wala", "Gali Cricket", "15 Patangein"]):
		var cp := panel(box(Color(1, 1, 1, 0.1), Color(1, 1, 1, 0.3), 99, 2, 4))
		cp.add_child(label(c, 17, YELLOW))
		chips.add_child(cp)
	col.add_child(chips)
	var sp := Control.new()
	sp.custom_minimum_size = Vector2(0, 8)
	col.add_child(sp)
	b_play = button("Khelo · Play")
	b_new = button("Naya khel · New game", false)
	var b_quit := button("Bahar jao · Quit", false)
	var b_cred := button("Credits", false)
	b_cred.pressed.connect(show_credits)
	for b in [b_play, b_new, b_cred, b_quit]:
		b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		col.add_child(b)
	b_play.pressed.connect(game.title_play.bind(false))
	b_new.pressed.connect(game.title_play.bind(true))
	b_quit.pressed.connect(game.get_tree().quit)
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 26)
	for row in [["WASD", "Chalo · Move"], ["Mouse", "Dekho · Look"], ["Shift", "Bhaago · Run"], ["E", "Baat, gaari · Talk, drive"], ["Space", "Jump · Brake · Shot"], ["Q / Click", "Mukka · Punch"], ["H", "Horn"], ["M", "Naqsha · Map"], ["Esc", "Ruko · Pause"]]:
		var hb := HBoxContainer.new()
		hb.add_theme_constant_override("separation", 8)
		var kp := panel(box(CREAM, Color(0, 0, 0, 0), 6, 0, 2))
		kp.add_child(label(row[0], 15, INK, f_xbold))
		hb.add_child(kp)
		hb.add_child(label(row[1], 17, CREAM, f_med))
		grid.add_child(hb)
	var gc := CenterContainer.new()
	gc.add_child(grid)
	col.add_child(gc)
	col.add_child(label("Controller bhi chalta hai · Gamepads work too", 15, Color(CREAM, 0.65), f_med))
	vb.add_child(stripes())
	title.visible = false
	root.add_child(title)

func _on_dialog_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed:
		dialog_next()

func show_title(has_save: bool) -> void:
	title.visible = true
	b_play.text = "Jaari rakho  ·  Continue" if has_save else "Khelo · Play"
	b_new.visible = has_save
	b_play.grab_focus()

func _build_pause(root: Control) -> void:
	pause_ui = Control.new()
	pause_ui.set_anchors_preset(Control.PRESET_FULL_RECT)
	var shade := ColorRect.new()
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	shade.color = Color(0, 0.08, 0.03, 0.7)
	pause_ui.add_child(shade)
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	pause_ui.add_child(center)
	var card := panel(box(Color(GREEN, 0.95), YELLOW, 22, 4, 26))
	card.mouse_filter = Control.MOUSE_FILTER_STOP
	center.add_child(card)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	card.add_child(col)
	var h := label("Ruko zara · Paused", 40, YELLOW, f_xbold)
	h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(h)
	var b_res := button("Wapas khelo · Resume", false)
	var b_gfx := button("", false)
	var b_mus := button("", false)
	var b_snd := button("", false)
	var b_ng := button("Naya khel · New game", false)
	var b_q := button("Bahar jao · Quit", false)
	var b_cr := button("Credits", false)
	b_cr.pressed.connect(show_credits)
	for b in [b_res, b_gfx, b_mus, b_snd, b_ng, b_cr, b_q]:
		col.add_child(b)
	var names := ["Low", "Medium", "High", "Ultra"]
	var refresh := func():
		b_gfx.text = "Graphics: %s" % names[game.quality]
		b_mus.text = "Music: %s" % ("On" if game.audio.music_on else "Off")
		b_snd.text = "Sound: %s" % ("On" if game.audio.sound_on else "Off")
	pause_ui.set_meta("refresh", refresh)
	var on_gfx := func():
		game.set_quality((game.quality + 1) % 4)
		refresh.call()
	var on_mus := func():
		game.audio.music_on = not game.audio.music_on
		refresh.call()
	var on_snd := func():
		game.audio.sound_on = not game.audio.sound_on
		refresh.call()
	var on_new := func():
		if b_ng.text.begins_with("Pakka"):
			game.new_game()
			toggle_pause()
		else:
			b_ng.text = "Pakka? Sab mit jaye ga · Click again to confirm"
	var on_quit := func():
		game.save()
		game.get_tree().quit()
	b_res.pressed.connect(toggle_pause)
	b_gfx.pressed.connect(on_gfx)
	b_mus.pressed.connect(on_mus)
	b_snd.pressed.connect(on_snd)
	b_ng.pressed.connect(on_new)
	b_q.pressed.connect(on_quit)
	pause_ui.set_meta("newbtn", b_ng)
	pause_ui.set_meta("first", b_res)
	pause_ui.visible = false
	root.add_child(pause_ui)

var credits_ui: Control

## Credits and licenses (fonts, engine, motion capture, assets). Text comes from CREDITS.txt plus Godot's own notice.
func _build_credits(root: Control) -> void:
	credits_ui = ColorRect.new()
	(credits_ui as ColorRect).color = Color(0, 0, 0, 0.82)
	credits_ui.set_anchors_preset(Control.PRESET_FULL_RECT)
	credits_ui.mouse_filter = Control.MOUSE_FILTER_STOP
	var card := panel(box(Color(GREEN, 0.96), YELLOW, 18, 3, 18))
	card.mouse_filter = Control.MOUSE_FILTER_STOP
	card.set_anchors_preset(Control.PRESET_CENTER)
	card.custom_minimum_size = Vector2(820, 600)
	card.anchor_left = 0.5; card.anchor_right = 0.5; card.anchor_top = 0.5; card.anchor_bottom = 0.5
	card.offset_left = -410; card.offset_right = 410; card.offset_top = -320; card.offset_bottom = 320
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 12)
	card.add_child(col)
	var h := label("Shukriya  ·  Credits", 40, YELLOW, f_xbold)
	h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	col.add_child(h)
	var sc := ScrollContainer.new()
	sc.custom_minimum_size = Vector2(780, 470)
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	var txt := ""
	var f := FileAccess.open("res://CREDITS.txt", FileAccess.READ)
	if f != null:
		txt = f.get_as_text()
	txt += "\nLICENSES\n  The full license texts are in the \"licenses\" folder next to the game.\n\nGODOT ENGINE\n" + Engine.get_license_text()
	var body := label(txt, 17, CREAM, f_med)
	body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	body.custom_minimum_size = Vector2(760, 0)
	sc.add_child(body)
	col.add_child(sc)
	var back := button("Wapas  ·  Back", true)
	back.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	back.pressed.connect(func(): credits_ui.visible = false)
	col.add_child(back)
	credits_ui.add_child(card)
	credits_ui.visible = false
	root.add_child(credits_ui)

# ---------- shop menu (showroom / garage) ----------
var menu_ui: Control
var menu_title: Label
var menu_sub: Label
var menu_list: VBoxContainer
var menu_open := false
var menu_items: Array = []

func _build_menu(root: Control) -> void:
	menu_ui = Control.new()
	menu_ui.set_anchors_preset(Control.PRESET_FULL_RECT)
	menu_ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var card := panel(box(Color(GREEN, 0.95), YELLOW, 18, 3, 16))
	card.mouse_filter = Control.MOUSE_FILTER_STOP
	card.custom_minimum_size = Vector2(560, 0)
	anchor(card, 0.0, 0.5, 40, -260)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 8)
	card.add_child(col)
	menu_title = label("", 34, YELLOW, f_xbold)
	col.add_child(menu_title)
	menu_sub = label("", 17, CREAM, f_med)
	col.add_child(menu_sub)
	menu_list = VBoxContainer.new()
	menu_list.add_theme_constant_override("separation", 6)
	col.add_child(menu_list)
	var foot := label("1-9: Chunein · Pick   ·   Esc: Band karein · Close", 15, Color(CREAM, 0.75), f_med)
	col.add_child(foot)
	menu_ui.add_child(card)
	menu_ui.visible = false
	root.add_child(menu_ui)

## items: [{label, price (int, -1 = no price), act (Callable), enabled (bool)}]
func show_menu(t: String, sub: String, items: Array) -> void:
	menu_title.text = t
	menu_sub.text = sub
	menu_items = items
	for c in menu_list.get_children():
		c.queue_free()
	for i in items.size():
		var it: Dictionary = items[i]
		var txt: String = "%d   %s" % [i + 1, it["label"]]
		if int(it.get("price", -1)) >= 0:
			txt += "   ·   Rs %s" % _fmt(int(it["price"]))
		var b := button(txt, false)
		b.custom_minimum_size = Vector2(520, 44)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.disabled = not bool(it.get("enabled", true))
		b.pressed.connect(menu_pick.bind(i))
		menu_list.add_child(b)
	menu_ui.visible = true
	menu_open = true

func menu_pick(i: int) -> void:
	if not menu_open or i < 0 or i >= menu_items.size():
		return
	var it: Dictionary = menu_items[i]
	if not bool(it.get("enabled", true)):
		return
	(it["act"] as Callable).call()

func close_menu() -> void:
	menu_ui.visible = false
	menu_open = false

static func _fmt(n: int) -> String:
	var s := str(n)
	var out := ""
	while s.length() > 3:
		out = "," + s.substr(s.length() - 3) + out
		s = s.substr(0, s.length() - 3)
	return s + out

func show_credits() -> void:
	credits_ui.visible = true

func toggle_pause() -> void:
	pause_open = not pause_open
	pause_ui.visible = pause_open
	if pause_open:
		(pause_ui.get_meta("refresh") as Callable).call()
		(pause_ui.get_meta("first") as Button).grab_focus()
		(pause_ui.get_meta("newbtn") as Button).text = "Naya khel · New game"
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	else:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED

func _build_bigmap(root: Control) -> void:
	bigmap = BigMapView.new()
	bigmap.hud = self
	bigmap.set_anchors_preset(Control.PRESET_FULL_RECT)
	bigmap.visible = false
	root.add_child(bigmap)

func toggle_map() -> void:
	bigmap.visible = not bigmap.visible
	bigmap.queue_redraw()

# ---------- API used by the game ----------
func money(v: int, d: int) -> void:
	money_lbl.text = "Rs " + _commas(v)
	if d != 0:
		var tw := create_tween()
		money_lbl.pivot_offset = money_lbl.size / 2
		tw.tween_property(money_lbl, "scale", Vector2(1.2, 1.2), 0.12)
		tw.tween_property(money_lbl, "scale", Vector2.ONE, 0.2)

func _commas(v: int) -> String:
	var s := str(v)
	var out := ""
	while s.length() > 3:
		out = "," + s.substr(s.length() - 3) + out
		s = s.substr(0, s.length() - 3)
	return s + out

func objective(o) -> void:
	obj = o
	obj_panel.visible = o != null
	if o != null:
		obj_ur.text = o["ur"]; obj_en.text = o["en"]

func toast(t: String, sub: String, col: Color = YELLOW, dur: float = 2.8) -> void:
	toast_q.append([t, sub, col, dur])

func timer(f: float, text: String = "") -> void:
	if f < 0.0:
		timer_panel.visible = false
		return
	timer_panel.visible = true
	timer_fill.size.x = 414.0 * clampf(f, 0.0, 1.0)
	timer_fill.color = Color("7fd3f5") if f < 0.25 else Color("ff7a1a")
	timer_lbl.text = text

func hint(ur: String, en: String) -> void:
	hint_lbl.text = ur + "  ·  " + en
	(hint_lbl.get_meta("panel") as Control).visible = true
	hint_t = 0.3

func prompt(text: String) -> void:
	if text == last_prompt:
		return
	last_prompt = text
	prompt_panel.visible = text != ""
	prompt_lbl.text = text
	prompt_panel.reset_size()

func say(anchor: Callable, ur: String, en: String, dur: float = 3.2) -> void:
	if bubbles.size() > 5:
		bubbles[0]["node"].queue_free(); bubbles.remove_at(0)
	var sb := box(Color.WHITE, Color.WHITE, 14, 0, 8)
	sb.shadow_color = Color(0, 0, 0, 0.25); sb.shadow_size = 4; sb.shadow_offset = Vector2(0, 3)
	var p := panel(sb)
	var vb := VBoxContainer.new()
	vb.add_theme_constant_override("separation", -4)
	var a := label(ur, 19, INK, f_bold)
	a.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vb.add_child(a)
	if en != "":
		var e := label(en, 14, Color("555555"), f_med)
		e.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		vb.add_child(e)
	p.add_child(vb)
	bubbles_layer.add_child(p)
	bubbles.append({"node": p, "anchor": anchor, "t": dur})

func show_dialog(lines: Array, done: Callable) -> void:
	dialog_lines = lines
	dialog_i = 0
	dialog_done = done
	dialog_open = true
	dialog_panel.visible = true
	_render_dialog()
	game.audio.play("coins", 0.0001)

func _render_dialog() -> void:
	var l: Array = dialog_lines[dialog_i]
	dialog_who.text = l[0]
	dialog_ur.text = l[1]
	dialog_en.text = l[2]
	(dialog_who_panel.get_theme_stylebox("panel") as StyleBoxFlat).bg_color = l[3]

func dialog_next() -> void:
	if not dialog_open:
		return
	dialog_i += 1
	if dialog_i >= dialog_lines.size():
		dialog_open = false
		dialog_panel.visible = false
		dialog_closed_at = Time.get_ticks_msec()
		var d := dialog_done
		dialog_done = Callable()
		if d.is_valid():
			d.call()
	else:
		_render_dialog()

func cricket(c) -> void:
	cricket_panel.visible = c != null
	if c == null:
		crmsg.visible = false
		return
	cricket_runs.text = "%d/%d" % [c.runs, c.wk]
	cricket_need.text = "%d runs chahiye  ·  %d gendein baqi" % [maxi(0, 30 - c.runs), c.balls]

func cricket_msg(big: String, small: String) -> void:
	crmsg.visible = true
	crmsg_big.text = big
	crmsg_small.text = small
	crmsg_t = 2.0
	crmsg.pivot_offset = Vector2(400, 80)
	crmsg.scale = Vector2(0.3, 0.3)
	create_tween().tween_property(crmsg, "scale", Vector2.ONE, 0.35).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)

func update(dt: float) -> void:
	var g = game
	var h := floori(g.hour)
	var m := floori((g.hour - h) * 60.0)
	var hh := h % 12
	if hh == 0: hh = 12
	clock_lbl.text = "%d:%02d %s  ·  %s" % [hh, m - m % 5, "AM" if h < 12 else "PM", g.weather.label()]
	clock_lbl.label_settings.font_color = Color("b9c8ff") if g.dn.night > 0.5 else CREAM
	kites_lbl.text = "Patang %d/%d" % [g.missions.kites_found.size(), g.missions.kite_pickups.size()]
	(boost_lbl.get_parent() as Control).visible = g.chai_t > 0.0
	if g.chai_t > 0.0:
		boost_lbl.text = "Chai %ds" % ceili(g.chai_t)
	var v = g.player.vehicle
	speed_lbl.visible = v != null
	(speed_lbl.get_meta("unit") as Control).visible = v != null
	if v != null:
		speed_lbl.text = "%d" % roundi(absf(v.speed) * 3.6)
	if obj != null:
		var mp: Vector2 = g.map_pos()
		var px: float = mp.x
		var pz: float = mp.y
		var dx: float = obj["x"] - px
		var dz: float = obj["z"] - pz
		var yaw: float = g.cam_yaw
		var fx := dx * sin(yaw) + dz * cos(yaw)
		var rx := dx * -cos(yaw) + dz * sin(yaw)
		arrow.rotation = atan2(rx, fx)
		arrow.pivot_offset = arrow.size / 2
		obj_dist.text = "%d m" % roundi(sqrt(dx * dx + dz * dz))
	hint_t -= dt
	if hint_t <= 0.0:
		(hint_lbl.get_meta("panel") as Control).visible = false
	toast_t -= dt
	if toast_t <= 0.0 and toast_panel.modulate.a > 0.99:
		create_tween().tween_property(toast_panel, "modulate:a", 0.0, 0.25)
	if toast_t < -0.35 and toast_q.size() > 0:
		var tq: Array = toast_q.pop_front()
		toast_title.text = tq[0]; toast_sub.text = tq[1]
		toast_title.label_settings.font_color = tq[2]
		(toast_panel.get_theme_stylebox("panel") as StyleBoxFlat).border_color = tq[2]
		toast_t = tq[3]
		toast_panel.reset_size()
		create_tween().tween_property(toast_panel, "modulate:a", 1.0, 0.2)
	crmsg_t -= dt
	if crmsg_t <= 0.0:
		crmsg.visible = false
	minimap.queue_redraw()
	# speech bubbles follow their speakers
	var cam: Camera3D = g.cam
	for b in bubbles.duplicate():
		b["t"] -= dt
		var n: Control = b["node"]
		if b["t"] <= 0.0:
			n.queue_free(); bubbles.erase(b); continue
		var wp: Vector3 = (b["anchor"] as Callable).call()
		var dist := cam.global_position.distance_to(wp)
		var show := not cam.is_position_behind(wp) and dist < 45.0
		n.visible = show
		if show:
			var sp := cam.unproject_position(wp)
			var sc := clampf(14.0 / dist, 0.7, 1.0)
			n.scale = Vector2(sc, sc)
			n.position = sp - Vector2(n.size.x * sc / 2, n.size.y * sc)
			n.modulate.a = clampf(b["t"] * 2.0, 0.0, 1.0)

# ---------- custom-drawn widgets ----------
class ArrowView:
	extends Control
	func _draw() -> void:
		var c := size / 2
		draw_circle(c, size.x / 2, Color("ffcc00"))
		draw_colored_polygon(PackedVector2Array([c + Vector2(0, -14), c + Vector2(10, 10), c + Vector2(0, 5), c + Vector2(-10, 10)]), Color("141414"))

class MiniMapView:
	extends Control
	var hud
	const S := 2.0
	const X0 := -300.0
	const Z0 := -245.0
	var tex: Texture2D
	func _ready() -> void:
		tex = load("res://assets/textures/minimap.png")
		mouse_filter = Control.MOUSE_FILTER_IGNORE
	func _draw() -> void:
		var g = hud.game
		if g == null or g.player == null:
			return
		var v = g.player.vehicle
		var mp: Vector2 = g.map_pos()   # the street door's position while Ali is inside a building
		var px: float = mp.x
		var pz: float = mp.y
		var c := size / 2
		var zoom := 0.36 if v != null else 0.55
		var yaw: float = g.cam_yaw
		var rot := -PI / 2 - atan2(cos(yaw), sin(yaw))
		draw_set_transform(c, rot, Vector2(zoom, zoom))
		draw_texture(tex, -Vector2((px - X0) * S, (pz - Z0) * S))
		draw_set_transform_matrix(Transform2D.IDENTITY)
		var cs := cos(rot)
		var sn := sin(rot)
		var sc := zoom * S
		for ic in hud.icons():
			var dx: float = (ic["x"] - px) * sc
			var dy: float = (ic["z"] - pz) * sc
			var p := Vector2(dx * cs - dy * sn, dx * sn + dy * cs)
			var lim := c.x - 18   # icons (radius 11) sit just inside the border ring
			if p.length() > lim:
				if not ic.get("pin", false):
					continue
				p = p.normalized() * lim
			hud.draw_icon(self, c + p, ic, 1.0)
		var ph: float = (v.heading if v != null else g.player.heading) - yaw
		var pts := PackedVector2Array([Vector2(0, -11), Vector2(8, 8), Vector2(0, 4), Vector2(-8, 8)])
		var tr := Transform2D(-ph, c)
		var poly := PackedVector2Array()
		for q in pts:
			poly.append(tr * q)
		draw_colored_polygon(poly, Color.WHITE)
		poly.append(poly[0])
		draw_polyline(poly, Color("01411c"), 2.0, true)
		var npos := c + Vector2(sin(rot), -cos(rot)) * (c.x - 18)
		draw_string(hud.f_xbold, npos + Vector2(-6, 7), "N", HORIZONTAL_ALIGNMENT_CENTER, -1, 18, Color("01411c"))

class BigMapView:
	extends Control
	var hud
	var tex: Texture2D
	const LABELS := [["Badshahi Masjid", -195, -205], ["Shahi Qila", -50, -205], ["Minar-e-Pakistan", 105, -212], ["Androon Shehar", -50, -60], ["Anarkali", 105, -66], ["Nehar (Canal)", 40, 176], ["Darya-e-Ravi", 0, -238], ["Mall Road", 220, -66], ["Gulberg", 40, 250]]
	func _ready() -> void:
		tex = load("res://assets/textures/minimap.png")
		mouse_filter = Control.MOUSE_FILTER_STOP
	func _gui_input(e: InputEvent) -> void:
		if e is InputEventMouseButton and e.pressed:
			visible = false
	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), Color(0, 0.08, 0.03, 0.75))
		var ts := tex.get_size()
		var k := minf((size.x - 80) / ts.x, (size.y - 120) / ts.y)
		var o := (size - ts * k) / 2
		draw_rect(Rect2(o - Vector2(5, 5), ts * k + Vector2(10, 10)), Color("ffcc00"))
		draw_texture_rect(tex, Rect2(o, ts * k), false)
		var P := func(x: float, z: float) -> Vector2: return o + Vector2((x + 300.0) * 2.0, (z + 245.0) * 2.0) * k
		for l in LABELS:
			var p: Vector2 = P.call(l[1], l[2])
			draw_string_outline(hud.f_xbold, p + Vector2(-90, 0), l[0], HORIZONTAL_ALIGNMENT_CENTER, 180, 20, 6, Color(1, 1, 1, 0.9))
			draw_string(hud.f_xbold, p + Vector2(-90, 0), l[0], HORIZONTAL_ALIGNMENT_CENTER, 180, 20, Color("01411c"))
		var home: Vector2 = hud.game.W.place("home")
		var hp: Vector2 = P.call(home.x, home.y - 18)
		draw_string(hud.f_xbold, hp + Vector2(-90, 0), "Ali ka Ghar", HORIZONTAL_ALIGNMENT_CENTER, 180, 20, Color("e6007e"))
		for ic in hud.icons():
			hud.draw_icon(self, P.call(ic["x"], ic["z"]), ic, 1.25)
		var g = hud.game
		var v = g.player.vehicle
		var mpos: Vector2 = g.map_pos()
		var pp: Vector2 = P.call(mpos.x, mpos.y)
		var h: float = v.heading if v != null else g.player.heading
		var tr := Transform2D(PI - h, pp)
		var poly := PackedVector2Array()
		for q in [Vector2(0, -14), Vector2(10, 10), Vector2(0, 5), Vector2(-10, 10)]:
			poly.append(tr * q)
		draw_colored_polygon(poly, Color.WHITE)
		poly.append(poly[0])
		draw_polyline(poly, Color("e6007e"), 3.0, true)
		draw_string(hud.f_bold, Vector2(0, size.y - 30), "Lahore ka naqsha · M ya click se band karein", HORIZONTAL_ALIGNMENT_CENTER, size.x, 22, Color("fff7e6"))

func icons() -> Array:
	var out: Array = []
	var M = game.missions
	if M.active == null:
		for k in M.defs:
			var d: Dictionary = M.defs[k]
			out.append({"x": d["at"].x, "z": d["at"].y, "c": d["color"], "l": d["letter"], "pin": true})
	var J = game.jobs
	out.append_array(J.icons())
	if not (Jobs.ENABLED and J.active == null and M.active == null):   # the chai job's icon marks the dhaba
		var dh: Vector2 = game.W.place("dhaba")
		out.append({"x": dh.x, "z": dh.y, "c": TEAL, "l": "Ch"})
	var dz: Vector2 = game.W.place("darzi")
	out.append({"x": dz.x, "z": dz.y, "c": Color("2b59c3"), "l": "D"})
	if M.objective != null:
		out.append({"x": M.objective["x"], "z": M.objective["z"], "c": Color("ffe14d"), "l": "!", "pin": true})
	return out

func draw_icon(ci: CanvasItem, p: Vector2, ic: Dictionary, s: float) -> void:
	ci.draw_circle(p, 11 * s, Color("1a1a1a"))
	ci.draw_circle(p, 9 * s, ic["c"])
	ci.draw_string(f_xbold, p + Vector2(-12 * s, 6 * s), ic["l"], HORIZONTAL_ALIGNMENT_CENTER, 24 * s, int(14 * s), Color("111111"))
