class_name Fx
extends RefCounted
## Camera finish (colour grade LUT, auto exposure, depth of field, TAA, screen shader) and particle effects.

var dn: DayNight
var attrs: CameraAttributesPractical
var post_layer: CanvasLayer
var post_mat: ShaderMaterial
var sparks: GPUParticles3D
var smoke_tex: GradientTexture2D
var quality := 2
var root: Node3D

func build(parent: Node3D, d: DayNight, q: int) -> void:
	dn = d
	root = parent
	dn.env.adjustment_enabled = true
	dn.env.adjustment_color_correction = make_lut()
	attrs = CameraAttributesPractical.new()
	attrs.auto_exposure_enabled = true
	attrs.auto_exposure_min_sensitivity = 70.0
	attrs.auto_exposure_max_sensitivity = 260.0
	attrs.auto_exposure_speed = 0.6
	attrs.auto_exposure_scale = 0.42
	attrs.dof_blur_far_distance = 170.0
	attrs.dof_blur_far_transition = 140.0
	attrs.dof_blur_amount = 0.045
	dn.world_env.camera_attributes = attrs
	post_layer = CanvasLayer.new()
	post_layer.layer = 1
	var rect := ColorRect.new()
	rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	post_mat = ShaderMaterial.new()
	post_mat.shader = load("res://shaders/post.gdshader")
	rect.material = post_mat
	post_layer.add_child(rect)
	parent.add_child(post_layer)
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	smoke_tex = GradientTexture2D.new()
	smoke_tex.gradient = g
	smoke_tex.fill = GradientTexture2D.FILL_RADIAL
	smoke_tex.fill_from = Vector2(0.5, 0.5)
	smoke_tex.fill_to = Vector2(0.5, 0.0)
	smoke_tex.width = 64; smoke_tex.height = 64
	sparks = _sparks()
	parent.add_child(sparks)
	apply_quality(q)

## GTA IV style grade: warm sodium highlights, slightly green-grey shadows, muted saturation, punchy S-curve.
func make_lut() -> ImageTexture3D:
	var n := 32
	var imgs: Array[Image] = []
	for b in n:
		var img := Image.create(n, n, false, Image.FORMAT_RGB8)
		for g in n:
			for r in n:
				var c := Vector3(r, g, b) / float(n - 1)
				var l := c.dot(Vector3(0.299, 0.587, 0.114))
				c = Vector3(l, l, l).lerp(c, 0.84)
				c *= Vector3(1.045, 1.0, 0.9)
				var sh := pow(1.0 - l, 2.0)
				c += Vector3(-0.012, 0.006, 0.004) * sh
				var s := Vector3(c.x * c.x * (3.0 - 2.0 * c.x), c.y * c.y * (3.0 - 2.0 * c.y), c.z * c.z * (3.0 - 2.0 * c.z))
				c = c.lerp(s, 0.32)
				c = (c - Vector3(0.015, 0.015, 0.015)) / 0.985
				img.set_pixel(r, g, Color(clampf(c.x, 0, 1), clampf(c.y, 0, 1), clampf(c.z, 0, 1)))
		imgs.append(img)
	var tex := ImageTexture3D.new()
	tex.create(Image.FORMAT_RGB8, n, n, n, false, imgs)
	return tex

func apply_quality(q: int) -> void:
	quality = q
	attrs.auto_exposure_enabled = q >= 1
	attrs.dof_blur_far_enabled = q >= 2
	post_layer.visible = q >= 1
	var vp := root.get_viewport()
	vp.use_taa = q >= 2

func update(dt: float, speed: float, flash: float) -> void:
	post_mat.set_shader_parameter("speed", clampf((absf(speed) - 12.0) / 14.0, 0.0, 1.0))
	post_mat.set_shader_parameter("flash", flash)
	post_mat.set_shader_parameter("vignette", 0.35 + dn.night * 0.15)

func _quad_mat(col: Color, unshaded: bool) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = smoke_tex
	m.albedo_color = col
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED if unshaded else BaseMaterial3D.SHADING_MODE_PER_PIXEL
	m.disable_receive_shadows = true
	return m

## Two-stroke exhaust (bluish for rickshaws) trailing behind a vehicle.
func exhaust(v) -> void:
	# many small, softly rotating puffs that grow and fade quickly instead of one flat blob
	var p := GPUParticles3D.new()
	var rick: bool = v.type == "rickshaw"
	var bike: bool = v.type == "bike"
	p.amount = 26 if rick else 18
	p.lifetime = 1.3
	p.local_coords = false
	p.randomness = 0.6
	p.visibility_aabb = AABB(Vector3(-6, -2, -6), Vector3(12, 8, 12))
	var pm := ParticleProcessMaterial.new()
	pm.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_SPHERE
	pm.emission_sphere_radius = 0.04
	pm.direction = Vector3(0, 0.25, -1)
	pm.spread = 25.0
	pm.initial_velocity_min = 0.6; pm.initial_velocity_max = 1.4
	pm.damping_min = 1.2; pm.damping_max = 2.0
	pm.gravity = Vector3(0, 0.45, 0)
	pm.angle_min = 0.0; pm.angle_max = 360.0
	pm.angular_velocity_min = -40.0; pm.angular_velocity_max = 40.0
	pm.turbulence_enabled = true
	pm.turbulence_noise_strength = 0.6
	pm.turbulence_noise_scale = 2.5
	pm.scale_min = 0.35; pm.scale_max = 0.6
	var sc := Curve.new()
	sc.add_point(Vector2(0, 0.25)); sc.add_point(Vector2(0.4, 0.9)); sc.add_point(Vector2(1, 1.9))
	var sct := CurveTexture.new()
	sct.curve = sc
	pm.scale_curve = sct
	var gr := Gradient.new()
	var base := Color(0.62, 0.66, 0.74) if rick else Color(0.5, 0.5, 0.52)
	gr.offsets = PackedFloat32Array([0.0, 0.12, 0.55, 1.0])
	gr.colors = PackedColorArray([Color(base, 0.0), Color(base, 0.17 if rick else 0.1), Color(base.lightened(0.1), 0.06), Color(base.lightened(0.25), 0.0)])
	var grt := GradientTexture1D.new()
	grt.gradient = gr
	pm.color_ramp = grt
	p.process_material = pm
	var qm := QuadMesh.new()
	qm.size = Vector2(0.45, 0.45)
	var m := _quad_mat(Color(1, 1, 1, 1), false)
	m.proximity_fade_enabled = true
	m.proximity_fade_distance = 0.4
	qm.material = m
	p.draw_pass_1 = qm
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var back: float = -v.def["len"] * 0.5
	p.position = Vector3(0.16 if bike else 0.35, 0.3 if bike else 0.28, back + (0.25 if bike else 0.0))  # at the muffler / tail pipe
	v.node.add_child(p)

func steam(parent: Node3D, pos: Vector3, amount: int = 12, size: float = 0.45) -> void:
	var p := GPUParticles3D.new()
	p.amount = amount
	p.lifetime = 2.6
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0, 1, 0)
	pm.spread = 12.0
	pm.initial_velocity_min = 0.3; pm.initial_velocity_max = 0.6
	pm.gravity = Vector3(0.1, 0.2, 0)
	var sc := Curve.new()
	sc.add_point(Vector2(0, 0.3)); sc.add_point(Vector2(1, 1.5))
	var sct := CurveTexture.new()
	sct.curve = sc
	pm.scale_curve = sct
	var gr := Gradient.new()
	gr.set_color(0, Color(1, 1, 1, 0.38))
	gr.set_color(1, Color(1, 1, 1, 0))
	var grt := GradientTexture1D.new()
	grt.gradient = gr
	pm.color_ramp = grt
	p.process_material = pm
	var qm := QuadMesh.new()
	qm.size = Vector2(size, size)
	qm.material = _quad_mat(Color(1, 1, 1, 1), false)
	p.draw_pass_1 = qm
	p.position = pos
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(p)

func _sparks() -> GPUParticles3D:
	var p := GPUParticles3D.new()
	p.amount = 40
	p.lifetime = 0.6
	p.one_shot = true
	p.explosiveness = 1.0
	p.emitting = false
	var pm := ParticleProcessMaterial.new()
	pm.direction = Vector3(0, 1, 0)
	pm.spread = 80.0
	pm.initial_velocity_min = 3.0; pm.initial_velocity_max = 7.0
	pm.gravity = Vector3(0, -12, 0)
	pm.scale_min = 0.04; pm.scale_max = 0.08
	p.process_material = pm
	var sm := SphereMesh.new()
	sm.radius = 0.5; sm.height = 1.0; sm.radial_segments = 4; sm.rings = 2
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = Color(4.0, 2.2, 0.6)
	sm.material = m
	p.draw_pass_1 = sm
	return p

func spark_at(pos: Vector3) -> void:
	sparks.global_position = pos
	sparks.restart()
	sparks.emitting = true
