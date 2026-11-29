// Tree canopies: vertex + instance colour, gentle wind sway that grows with height.
shader_type spatial;

uniform float wind = 0.018;
varying vec3 tint;

void vertex() {
	vec3 wp0 = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float ph = wp0.x * 0.13 + wp0.z * 0.11;
	float hgt = max(VERTEX.y - 2.0, 0.0);
	VERTEX.x += sin(TIME * 1.3 + ph) * wind * hgt;
	VERTEX.z += cos(TIME * 1.1 + ph * 1.3) * wind * 0.7 * hgt;
	tint = COLOR.rgb;
}

void fragment() {
	ALBEDO = tint;
	ROUGHNESS = 0.8;
	SPECULAR = 0.25;
	BACKLIGHT = tint * 0.35;
}
