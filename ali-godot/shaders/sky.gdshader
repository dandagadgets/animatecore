// Lahore sky: gradient, sun glow, drifting clouds, moon and stars. Also feeds reflections and ambient light.
shader_type sky;
render_mode use_half_res_pass;

uniform vec3 top_color : source_color = vec3(0.2, 0.45, 0.8);
uniform vec3 horizon_color : source_color = vec3(0.85, 0.85, 0.8);
uniform vec3 sun_color : source_color = vec3(1.0, 0.95, 0.85);
uniform vec3 moon_dir = vec3(0.3, 0.6, -0.5);
uniform float night = 0.0;
uniform float cloud_time = 0.0;
uniform float brightness = 1.0;
uniform float cloud_cover = 0.0;
uniform float storm = 0.0;

float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) {
	float a = 0.5; float s = 0.0;
	for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
	return s;
}

void sky() {
	vec3 d = normalize(EYEDIR);
	float y = max(d.y, 0.0);
	vec3 c = mix(horizon_color, top_color, pow(y, 0.42));
	vec3 sd3 = normalize(LIGHT0_DIRECTION);
	float sd = max(dot(d, sd3), 0.0);
	float day = 1.0 - night;
	c += sun_color * (pow(sd, 1500.0) * 30.0 + pow(sd, 90.0) * 0.5 + pow(sd, 5.0) * 0.2) * day;
	c = mix(c, horizon_color * 1.04, exp(-y * 10.0) * 0.55);
	float md = max(dot(d, normalize(moon_dir)), 0.0);
	c += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99955, 0.9998, md) * 3.0 + pow(md, 90.0) * 0.08) * night;
	vec3 q = floor(d * 320.0);
	float st = step(0.9978, fract(sin(dot(q, vec3(12.9898, 78.233, 45.164))) * 43758.5453));
	c += vec3(st) * night * smoothstep(0.05, 0.35, d.y) * 1.5;
	if (d.y > 0.0 && !AT_CUBEMAP_PASS) {
		vec2 uv = d.xz / (d.y + 0.16) * 0.85 + vec2(cloud_time * 0.004, cloud_time * 0.0015);
		float n = fbm(uv * 1.4); float n2 = fbm(uv * 3.1 + 4.0);
		float cl = smoothstep(0.5 - cloud_cover * 0.42, 0.78 - cloud_cover * 0.3, n * 0.8 + n2 * 0.25) * smoothstep(0.02, 0.22, d.y);
		float lit = 0.7 + 0.45 * pow(sd, 3.0);
		vec3 cc = mix(vec3(1.0, 0.985, 0.96) * lit, sun_color * 0.75 + horizon_color * 0.35, 0.3 + 0.4 * (1.0 - y));
		cc *= 0.82 + 0.18 * n2;
		cc = mix(cc, vec3(0.06, 0.07, 0.12), night * 0.9);
		cc = mix(cc, vec3(0.32, 0.34, 0.38) * (1.0 - night * 0.8), storm * 0.8);
		c = mix(c, cc, cl * 0.85);
	}
	c = mix(c, vec3(0.42, 0.45, 0.5) * (1.0 - night * 0.85), storm * 0.75);
	if (d.y < 0.0) { c = horizon_color * 0.8; }
	COLOR = c * brightness;
}
