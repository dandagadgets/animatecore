// Tree foliage: leaf-card texture with cut-out edges, per-tree colour variation, wind sway that grows
// with height plus a little leaf flutter, and light shining through the leaves.
shader_type spatial;
render_mode cull_disabled;

uniform sampler2D leaf_tex : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform float wind = 0.018;
varying vec3 tint;

void vertex() {
	vec3 wp0 = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float ph = wp0.x * 0.13 + wp0.z * 0.11;
	float hgt = max(VERTEX.y - 2.0, 0.0);
	VERTEX.x += sin(TIME * 1.3 + ph) * wind * hgt;
	VERTEX.z += cos(TIME * 1.1 + ph * 1.3) * wind * 0.7 * hgt;
	float fl = sin(TIME * 6.0 + dot(VERTEX, vec3(3.1, 2.3, 2.7))) * 0.025;
	VERTEX += NORMAL * fl;
	tint = COLOR.rgb;
}

void fragment() {
	vec4 t = texture(leaf_tex, UV);
	float lum = dot(tint, vec3(0.333));
	// instance colour gives each tree a slightly different shade of green
	vec3 var_col = mix(vec3(1.0), tint / max(lum, 0.001) * 0.333, 0.35) * (0.75 + lum * 2.5);
	ALBEDO = t.rgb * var_col;
	ALPHA = t.a;
	ALPHA_SCISSOR_THRESHOLD = 0.45;
	ROUGHNESS = 0.75;
	SPECULAR = 0.3;
	BACKLIGHT = ALBEDO * 0.55;
}
