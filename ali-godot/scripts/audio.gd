class_name AudioMgr
extends Node
## Music by time of day, bazaar ambience by place, engine loop pitched by speed, one-shot effects.

var streams := {}
var music_day: AudioStreamPlayer
var music_night: AudioStreamPlayer
var ambience: AudioStreamPlayer
var engine: AudioStreamPlayer
var engine_kind := ""
var pool: Array = []
var pool_i := 0
var music_on := true
var sound_on := true
const LOOPS := ["ali_theme", "ali_evening", "rickshaw_engine", "bike_engine", "bazaar_ambience"]

func _ready() -> void:
	for n in ["ali_theme", "ali_evening", "rickshaw_engine", "bike_engine", "bazaar_ambience", "horn_rickshaw", "horn_truck", "bat_hit", "kids_cheer", "glass_break", "coins", "kite_pickup", "crash", "pigeons", "mission_win", "thunder"]:
		var s = load("res://assets/audio/%s.mp3" % n)
		if s is AudioStreamMP3 and LOOPS.has(n):
			(s as AudioStreamMP3).loop = true
		streams[n] = s
	music_day = _player("ali_theme")
	music_night = _player("ali_evening")
	ambience = _player("bazaar_ambience")
	engine = _player("rickshaw_engine")
	for i in 10:
		var p := AudioStreamPlayer.new()
		add_child(p)
		pool.append(p)

func _player(n: String) -> AudioStreamPlayer:
	var p := AudioStreamPlayer.new()
	p.stream = streams[n]
	p.volume_db = -80.0
	add_child(p)
	return p

func start() -> void:
	for p in [music_day, music_night, ambience]:
		if not p.playing:
			p.play()

func play(n: String, vol: float = 1.0, pitch: float = 1.0) -> void:
	if not sound_on or not streams.has(n):
		return
	var p: AudioStreamPlayer = pool[pool_i]
	pool_i = (pool_i + 1) % pool.size()
	p.stream = streams[n]
	p.volume_db = linear_to_db(maxf(vol, 0.0001))
	p.pitch_scale = pitch
	p.play()

func horn(kind: String, vol: float = 1.0) -> void:
	if kind == "truck":
		play("horn_truck", vol * 0.7)
	else:
		play("horn_rickshaw", vol * 0.6, 1.25 if kind == "bike" else 1.0)

func _fade(p: AudioStreamPlayer, target: float, dt: float) -> void:
	var cur := db_to_linear(p.volume_db)
	cur = U.damp(cur, target, 3.0, dt)
	p.volume_db = linear_to_db(maxf(cur, 0.0001))

func update(dt: float, night: float, crowd: float, in_city: bool, veh_kind: String, speed: float, driving: bool) -> void:
	var mv := 0.32 if (music_on and sound_on) else 0.0
	_fade(music_day, mv * (1.0 - night), dt)
	_fade(music_night, mv * night, dt)
	_fade(ambience, ((0.12 + crowd * 0.55) * (1.0 - night * 0.6) * (1.0 if in_city else 0.5)) if sound_on else 0.0, dt)
	var want := "rickshaw_engine" if (veh_kind == "rickshaw" or veh_kind == "truck") else "bike_engine"
	if driving and engine_kind != want:
		engine.stream = streams[want]
		engine_kind = want
		engine.play()
	var sp := absf(speed)
	var rate := 0.85 + sp * 0.04
	if veh_kind == "truck":
		rate = 0.6 + sp * 0.03
	elif veh_kind == "car":
		rate = 0.55 + sp * 0.03
	elif veh_kind == "bike":
		# eases off towards top speed instead of climbing in a straight line
		rate = 0.8 + 0.75 * (1.0 - exp(-sp / 10.0))
	# glide to the new pitch so gear changes and bumps don't make it jump
	engine.pitch_scale = clampf(U.damp(engine.pitch_scale, rate, 4.0, dt), 0.3, 3.0)
	var vol := 0.35 if veh_kind == "car" else 0.55
	if veh_kind == "bike":
		vol *= db_to_linear(-10.0)
	_fade(engine, vol if (driving and sound_on) else 0.0, dt)
	if not driving and engine.playing and db_to_linear(engine.volume_db) < 0.002:
		engine.stop()
		engine_kind = ""
