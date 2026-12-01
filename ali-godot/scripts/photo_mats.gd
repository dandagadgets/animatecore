class_name PhotoMats
## Swap the generated detail textures for real photo-scanned PBR textures (Poly Haven, CC0).

# kind -> [uv scale (old tile size / photo size), keep vertex colour tint, albedo boost, normal strength]
const SPEC := {
	"asphalt": [1.3, false, 0.62, 1.0],
	"tiles": [1.0, false, 1.0, 1.0],
	"brick": [1.0, true, 1.75, 1.2],
	"sandstone": [1.0, true, 1.55, 1.0],
	"dirt": [2.5, false, 1.0, 1.0],
	"grass": [2.0, false, 1.0, 0.8],
	"marble": [2.0, false, 1.1, 0.6],
	"wood": [1.5, false, 1.0, 0.8],
	"plain": [1.0, true, 1.45, 0.7],
}

static var macro_tex: NoiseTexture2D

## Large, soft light/dark patches in world space (UV2 triplanar) multiplied over the photo texture.
static func _macro() -> NoiseTexture2D:
	if macro_tex == null:
		var nz := FastNoiseLite.new()
		nz.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		nz.frequency = 0.012
		nz.fractal_octaves = 4
		macro_tex = NoiseTexture2D.new()
		macro_tex.width = 512
		macro_tex.height = 512
		macro_tex.seamless = true
		macro_tex.noise = nz
		var grad := Gradient.new()
		grad.set_color(0, Color(0.72, 0.72, 0.72))
		grad.set_color(1, Color(1.12, 1.12, 1.12))
		macro_tex.color_ramp = grad
	return macro_tex

static func apply(named_mats: Array) -> void:
	var cache := {}
	for e in named_mats:
		var mat: BaseMaterial3D = e[0]
		var kind: String = e[1]
		if not SPEC.has(kind):
			continue
		var sp: Array = SPEC[kind]
		if not cache.has(kind):
			cache[kind] = [load("res://assets/textures/photo/%s_diff.jpg" % kind), load("res://assets/textures/photo/%s_nor.jpg" % kind), load("res://assets/textures/photo/%s_rough.jpg" % kind)]
		var t: Array = cache[kind]
		mat.albedo_texture = t[0]
		mat.normal_enabled = true
		mat.normal_texture = t[1]
		mat.normal_scale = sp[3]
		mat.roughness_texture = t[2]
		mat.roughness = 1.0
		mat.uv1_scale = Vector3(sp[0], sp[0], 1.0)
		mat.vertex_color_use_as_albedo = sp[1]
		mat.albedo_color = Color(sp[2], sp[2], sp[2])
		mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
		if kind in ["asphalt", "tiles", "dirt", "grass"]:
			mat.detail_enabled = true
			mat.detail_albedo = _macro()
			mat.detail_blend_mode = BaseMaterial3D.BLEND_MODE_MUL
			mat.detail_uv_layer = BaseMaterial3D.DETAIL_UV_2
			mat.uv2_triplanar = true
			mat.uv2_world_triplanar = true
			mat.uv2_scale = Vector3(0.025, 0.025, 0.025)
			if kind == "asphalt":
				mat.normal_scale = 0.7   # the repeated cracks read less as a pattern
