// Canal and river water: layered moving ripples, fresnel and screen-space reflections.
shader_type spatial;
render_mode cull_disabled;

uniform vec3 deep : source_color = vec3(0.12, 0.33, 0.38);
uniform vec3 shallow : source_color = vec3(0.25, 0.5, 0.52);
uniform float night = 0.0;

float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
}
float waves(vec2 p, float t) {
	return n(p * 0.35 + vec2(t * 0.12, t * 0.05)) * 0.6 + n(p * 0.9 - vec2(t * 0.2, -t * 0.1)) * 0.3 + n(p * 2.3 + vec2(t * 0.3, 0.0)) * 0.1;
}

void fragment() {
	vec3 wp = (INV_VIEW_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float t = TIME;
	float e = 0.15;
	float c0 = waves(wp.xz, t);
	float cx = waves(wp.xz + vec2(e, 0.0), t);
	float cz = waves(wp.xz + vec2(0.0, e), t);
	vec3 nrm = normalize(vec3((c0 - cx) * 2.2, 1.0, (c0 - cz) * 2.2));
	NORMAL = normalize((VIEW_MATRIX * vec4(nrm, 0.0)).xyz);
	float fres = pow(1.0 - clamp(dot(normalize(VIEW), NORMAL), 0.0, 1.0), 4.0);
	ALBEDO = mix(deep, shallow, c0 * 0.6) * (1.0 - night * 0.7);
	METALLIC = 0.0;
	ROUGHNESS = 0.04;
	SPECULAR = 0.6 + fres * 0.4;
}
