class_name DayNight
extends RefCounted
## Sun & moon, sky shader, fog, glow, ambient and emissive city lights over a 24h cycle.

# hour, sky top, horizon, sun colour, sun energy, ambient energy, night factor
const STOPS := [
	[0.0, "050914", "121a33", "9db0ff", 0.0, 0.5, 1.0],
	[5.0, "0a1028", "232a4a", "9db0ff", 0.0, 0.5, 1.0],
	[6.2, "33467a", "f09a62", "ff9c5a", 0.6, 0.5, 0.5],
	[7.5, "4f8ad0", "f0d2a8", "ffd9a8", 1.6, 0.8, 0.05],
	[9.0, "3d82d6", "d9e3ea", "fff3e0", 2.1, 0.9, 0.0],
	[12.0, "2f78d4", "d7e2ea", "ffffff", 2.3, 0.95, 0.0],
	[16.0, "3a80d0", "e2dccb", "fff0d8", 2.1, 0.9, 0.0],
	[17.6, "4b6fb8", "f6b878", "ffb46a", 1.6, 0.75, 0.05],
	[18.6, "3a3d78", "ff8448", "ff7a3a", 0.6, 0.55, 0.35],
	[19.5, "141a3d", "4e3557", "ff6a40", 0.0, 0.5, 0.85],
	[21.0, "070c20", "18213f", "9db0ff", 0.0, 0.5, 1.0],
	[24.0, "050914", "121a33", "9db0ff", 0.0, 0.5, 1.0],
]

var env: Environment
var sky_mat: ShaderMaterial
var sun: DirectionalLight3D
var night := 0.0
var lamps: Array = []          # Vector2 positions of street lamps
var fixed_lights: Array = []   # bazaar string lights, dhaba, tandoor glow
var lamp_lights: Array = []    # pool of OmniLight3D
var lamp_t := 0.0
var glow_mats: Array = []      # unlit lamp heads, string lights
var emis_mats: Array = []      # [material, max energy]
var water_mats: Array = []
var world_env: WorldEnvironment
var named_mats: Array = []     # [material, kind] for weather wetness
var quality := 2

func build(root: Node3D, q: int) -> void:
	quality = q
	sky_mat = ShaderMaterial.new()
	sky_mat.shader = load("res://shaders/sky.gdshader")
	var sky := Sky.new()
	sky.sky_material = sky_mat
	sky.process_mode = Sky.PROCESS_MODE_INCREMENTAL
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.0
	env.tonemap_white = 6.0
	env.glow_enabled = true
	env.glow_normalized = false
	env.glow_intensity = 0.7
	env.glow_bloom = 0.04
	env.glow_hdr_threshold = 1.1
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SOFTLIGHT
	env.fog_enabled = true
	env.fog_light_color = Color("d9d2c0")
	env.fog_density = 0.0016
	env.fog_sky_affect = 0.25
	env.fog_aerial_perspective = 0.35
	env.adjustment_enabled = true
	env.adjustment_saturation = 1.1
	env.adjustment_contrast = 1.05
	apply_quality(q)
	var we := WorldEnvironment.new()
	we.environment = env
	world_env = we
	root.add_child(we)
	sun = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.directional_shadow_max_distance = 220.0
	sun.directional_shadow_blend_splits = true
	sun.shadow_blur = 1.4
	sun.shadow_bias = 0.04
	sun.shadow_normal_bias = 1.2
	sun.light_angular_distance = 0.6
	root.add_child(sun)
	for i in 14:
		var l := OmniLight3D.new()
		l.light_color = Color("ffc98a")
		l.omni_range = 13.0
		l.omni_attenuation = 1.4
		l.light_energy = 0.0
		l.shadow_enabled = false
		l.visible = false
		root.add_child(l)
		lamp_lights.append(l)

func add_fixed_light(root: Node3D, pos: Vector3, col: Color, rng: float, energy: float) -> void:
	var l := OmniLight3D.new()
	l.light_color = col
	l.omni_range = rng
	l.omni_attenuation = 1.3
	l.shadow_enabled = false
	l.position = pos
	root.add_child(l)
	fixed_lights.append([l, energy])

func apply_quality(q: int) -> void:
	quality = q
	# ambient occlusion and sun shadows on every quality level: they ground buildings, props and people
	env.ssao_enabled = true
	env.ssao_radius = 1.8
	env.ssao_intensity = 2.8
	env.ssao_power = 1.6
	env.ssao_detail = 0.6
	env.ssao_light_affect = 0.15
	env.ssil_enabled = q >= 1
	env.ssr_enabled = q >= 2
	env.ssr_max_steps = 48
	env.volumetric_fog_enabled = q >= 2
	env.volumetric_fog_density = 0.006
	env.volumetric_fog_albedo = Color("e8dcc8")
	env.volumetric_fog_anisotropy = 0.6
	env.volumetric_fog_length = 160.0
	env.sdfgi_enabled = q >= 3
	env.sdfgi_use_occlusion = true
	env.sdfgi_cascades = 4
	env.sdfgi_min_cell_size = 0.4
	if sun:
		sun.shadow_enabled = true
		sun.shadow_blur = 1.2
		sun.directional_shadow_max_distance = 140.0 if q == 0 else 220.0
		sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS if q >= 2 else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS

## Find materials in the imported city by name so night can light windows, signs and lamps.
func register_city(node: Node) -> void:
	for mi in node.find_children("*", "MeshInstance3D", true, false):
		var m: Mesh = (mi as MeshInstance3D).mesh
		if m == null:
			continue
		for s in m.get_surface_count():
			var mat := m.surface_get_material(s) as BaseMaterial3D
			if mat == null:
				continue
			var n := mat.resource_name
			for kind in ["asphalt", "tiles", "plain", "brick", "sandstone", "marble", "dirt", "grass", "wood", "curb", "facade"]:
				if n.begins_with(kind):
					named_mats.append([mat, kind])
					break
			if n.begins_with("facade"):
				mat.emission_enabled = true
				emis_mats.append([mat, 2.6])
			elif n.begins_with("sign"):
				# crisp 4x atlas with properly shaped Urdu (tools/sign_atlas.py), same layout as the exported one
				var atlas: Texture2D = load("res://assets/textures/sign_atlas.png")
				mat.albedo_texture = atlas
				mat.cull_mode = BaseMaterial3D.CULL_FRONT  # sign quads come in with reversed winding: this hides their mirrored backs
				mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
				mat.emission_enabled = true
				mat.emission_texture = atlas
				emis_mats.append([mat, 1.2])
			elif n.begins_with("glow"):
				mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				glow_mats.append(mat)

func _col(h: String) -> Color:
	return Color.html(h)

func update(hour: float, focus: Vector3, cam: Vector3, t: float, dt: float) -> void:
	var i := 0
	while i < STOPS.size() - 2 and hour >= STOPS[i + 1][0]:
		i += 1
	var a: Array = STOPS[i]
	var b: Array = STOPS[i + 1]
	var k := U.smooth(clampf((hour - a[0]) / (b[0] - a[0]), 0.0, 1.0))
	var top := _col(a[1]).lerp(_col(b[1]), k)
	var hor := _col(a[2]).lerp(_col(b[2]), k)
	var sc := _col(a[3]).lerp(_col(b[3]), k)
	var sun_e := lerpf(a[4], b[4], k)
	var amb_e := lerpf(a[5], b[5], k)
	night = lerpf(a[6], b[6], k)
	var ang := (hour - 6.0) / 12.0 * PI
	var el := sin(ang)
	var sdir := Vector3(cos(ang) * 0.85, el, -0.42).normalized()
	var ma := (hour - 18.0) / 12.0 * PI
	var mdir := Vector3(cos(ma) * 0.7, maxf(0.15, sin(ma)), 0.45).normalized()
	var use_sun := el > 0.03
	var ldir := Vector3(sdir.x, maxf(sdir.y, 0.1), sdir.z).normalized() if use_sun else mdir
	sun.global_transform = Transform3D(Basis.looking_at(-ldir, Vector3.UP if absf(ldir.y) < 0.99 else Vector3.FORWARD), focus)
	sun.light_color = sc if use_sun else Color("9db6ff")
	sun.light_energy = sun_e * 0.85 if use_sun else night * 0.45  # a touch lower so white walls do not blow out
	sky_mat.set_shader_parameter("top_color", top)
	sky_mat.set_shader_parameter("horizon_color", hor)
	sky_mat.set_shader_parameter("sun_color", sc)
	sky_mat.set_shader_parameter("moon_dir", mdir)
	sky_mat.set_shader_parameter("night", night)
	sky_mat.set_shader_parameter("cloud_time", t)
	env.ambient_light_energy = amb_e
	env.ambient_light_sky_contribution = 1.0
	env.fog_light_color = hor.lerp(top, 0.2)
	env.fog_density = 0.0012 + night * 0.0016
	env.volumetric_fog_albedo = hor.lerp(Color(1, 1, 1), 0.3)
	env.volumetric_fog_density = 0.004 + (1.0 - absf(el)) * 0.006
	env.glow_intensity = 0.55 + night * 0.6
	env.tonemap_exposure = 1.0 + night * 0.8
	for e in emis_mats:
		(e[0] as BaseMaterial3D).emission_energy_multiplier = night * e[1]
	for g in glow_mats:
		(g as BaseMaterial3D).albedo_color = Color(1, 1, 1) * (0.55 + night * 3.5)
	for w in water_mats:
		(w as ShaderMaterial).set_shader_parameter("night", night)
	# street lamps: move a small pool of real lights to the lamps nearest the camera
	lamp_t -= dt
	if lamp_t <= 0.0:
		lamp_t = 0.4
		var near: Array = []
		for l in lamps:
			var d := U.dist(l.x, l.y, cam.x, cam.z)
			if d < 90.0:
				near.append([d, l])
		near.sort_custom(func(p, q): return p[0] < q[0])
		for j in lamp_lights.size():
			var ll: OmniLight3D = lamp_lights[j]
			if j < near.size() and night > 0.15:
				var p: Vector2 = near[j][1]
				ll.position = Vector3(p.x, 6.2, p.y)
				ll.visible = true
			else:
				ll.visible = false
	for ll in lamp_lights:
		(ll as OmniLight3D).light_energy = night * 2.6
	for fl in fixed_lights:
		(fl[0] as OmniLight3D).light_energy = night * fl[1]
		(fl[0] as OmniLight3D).visible = night > 0.1 and U.dist(fl[0].position.x, fl[0].position.z, cam.x, cam.z) < 120.0
