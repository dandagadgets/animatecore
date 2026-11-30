class_name Weather
extends RefCounted
## Clear / haze / monsoon rain / winter smog. Rain makes every road and wall wet (glossy, darker, reflective),
## puddles appear, clouds roll in, lightning flashes. Smog thickens yellow-grey volumetric fog.

const STATES := ["clear", "clear", "haze", "rain", "smog"]
var dn: DayNight
var audio: AudioMgr
var state := "clear"
var next_change := 3.0       # game hours until the weather changes
var wet := 0.0
var rain := 0.0
var cloud := 0.0
var smog := 0.0
var haze := 0.0
var rain_fx: GPUParticles3D
var puddles: Array = []
var mats: Array = []         # [material, base_albedo, base_roughness, wet_roughness, darken]
var flash := 0.0
var bolt_t := 6.0
var thunder_t := -1.0
var rain_player: AudioStreamPlayer
var quality := 2
var forced := ""

func build(parent: Node3D, d: DayNight, a: AudioMgr, q: int) -> void:
	dn = d
	audio = a
	quality = q
	for e in dn.named_mats:
		var m: BaseMaterial3D = e[0]
		var kind: String = e[1]
		var ground := kind in ["asphalt", "tiles", "curb", "dirt", "marble"]
		mats.append([m, m.albedo_color, m.roughness, 0.06 if ground else 0.3, 0.38 if ground else 0.22])
	rain_fx = GPUParticles3D.new()
	rain_fx.amount = 9000
	rain_fx.lifetime = 1.1
	rain_fx.local_coords = false
	rain_fx.visibility_aabb = AABB(Vector3(-50, -40, -50), Vector3(100, 60, 100))
	rain_fx.emitting = false
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents = Vector3(40, 1, 40)
	pm.direction = Vector3(0.08, -1, 0.04)
	pm.spread = 3.0
	pm.initial_velocity_min = 26.0; pm.initial_velocity_max = 32.0
	pm.gravity = Vector3(0, -9.8, 0)
	rain_fx.process_material = pm
	var qm := QuadMesh.new()
	qm.size = Vector2(0.025, 0.85)
	var rm := StandardMaterial3D.new()
	rm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	rm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	rm.albedo_color = Color(0.8, 0.85, 0.95, 0.32)
	rm.billboard_mode = BaseMaterial3D.BILLBOARD_FIXED_Y
	rm.disable_receive_shadows = true
	qm.material = rm
	rain_fx.draw_pass_1 = qm
	rain_fx.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(rain_fx)
	rain_player = AudioStreamPlayer.new()
	var rs = load("res://assets/audio/rain_loop.mp3")
	if rs is AudioStreamMP3:
		(rs as AudioStreamMP3).loop = true
	rain_player.stream = rs
	rain_player.volume_db = -80
	parent.add_child(rain_player)

func add_puddle(dec: Decal) -> void:
	puddles.append(dec)

func apply_quality(q: int) -> void:
	quality = q
	rain_fx.amount = [1500, 4000, 9000, 12000][q]

func set_state(s: String) -> void:
	state = s
	forced = s

func update(dt: float, hour_dt: float, cam: Vector3, sun: DirectionalLight3D) -> void:
	next_change -= hour_dt
	if next_change <= 0.0 and forced == "":
		state = U.pick(STATES)
		next_change = randf_range(2.0, 5.0)
	var t_rain := 1.0 if state == "rain" else 0.0
	var t_cloud := 1.0 if state == "rain" else (0.35 if state == "haze" else (0.5 if state == "smog" else 0.0))
	var t_smog := 1.0 if state == "smog" else 0.0
	var t_haze := 1.0 if state == "haze" else 0.0
	rain = move_toward(rain, t_rain, dt / 20.0)
	cloud = move_toward(cloud, t_cloud, dt / 25.0)
	smog = move_toward(smog, t_smog, dt / 30.0)
	haze = move_toward(haze, t_haze, dt / 30.0)
	wet = move_toward(wet, 1.0 if rain > 0.3 else 0.0, dt / (12.0 if rain > 0.3 else 90.0))
	# rain particles follow the camera
	rain_fx.emitting = rain > 0.05
	rain_fx.amount_ratio = rain
	rain_fx.global_position = cam + Vector3(0, 22, 0)
	# wet surfaces
	for m in mats:
		var mat: BaseMaterial3D = m[0]
		mat.roughness = lerpf(m[2], m[3], wet)
		var base: Color = m[1]
		mat.albedo_color = Color(base.r, base.g, base.b, base.a) * (1.0 - m[4] * wet)
		mat.albedo_color.a = base.a
	for p in puddles:
		(p as Decal).modulate.a = clampf((wet - 0.15) * 1.4, 0.0, 1.0)
		(p as Decal).visible = wet > 0.16
	# sky, fog and light
	dn.sky_mat.set_shader_parameter("cloud_cover", cloud)
	dn.sky_mat.set_shader_parameter("storm", rain)
	var env := dn.env
	sun.light_energy *= 1.0 - cloud * 0.72
	env.ambient_light_energy *= 1.0 - rain * 0.25
	env.fog_density += rain * 0.006 + smog * 0.007 + haze * 0.003
	env.volumetric_fog_density += smog * 0.014 + haze * 0.006 + rain * 0.01
	if smog > 0.01:
		env.volumetric_fog_albedo = env.volumetric_fog_albedo.lerp(Color("cfc8b4"), smog * 0.8)
		env.fog_light_color = env.fog_light_color.lerp(Color("b8b2a2"), smog * 0.6)
	if rain > 0.01:
		env.fog_light_color = env.fog_light_color.lerp(Color("6f7680"), rain * 0.6)
	# lightning + thunder
	flash = maxf(0.0, flash - dt * 6.0)
	if rain > 0.7:
		bolt_t -= dt
		if bolt_t <= 0.0:
			flash = 1.0
			bolt_t = randf_range(10.0, 28.0)
			thunder_t = randf_range(0.6, 2.2)
	if thunder_t > 0.0:
		thunder_t -= dt
		if thunder_t <= 0.0:
			audio.play("thunder", 0.9)
	if flash > 0.0:
		env.ambient_light_energy += flash * 2.5
	var target_db := linear_to_db(maxf(rain * 0.7, 0.0001)) if audio.sound_on else -80.0
	rain_player.volume_db = lerpf(rain_player.volume_db, target_db, 1.0 - exp(-3.0 * dt))
	if rain > 0.02 and not rain_player.playing:
		rain_player.play()
	elif rain <= 0.01 and rain_player.playing:
		rain_player.stop()

func label() -> String:
	match state:
		"rain": return "Baarish"
		"smog": return "Smog"
		"haze": return "Dhund"
	return "Saaf mausam"
