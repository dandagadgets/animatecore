// Screen finish: radial speed blur, slight chromatic fringe at the edges, vignette and film grain.
shader_type canvas_item;

uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap;
uniform float vignette = 0.35;
uniform float grain = 0.03;
uniform float speed = 0.0;
uniform float fringe = 0.0005;
uniform float flash = 0.0;

void fragment() {
	vec2 uv = SCREEN_UV;
	vec2 d = uv - 0.5;
	vec3 col = vec3(0.0);
	if (speed > 0.01) {
		for (int i = 0; i < 6; i++) {
			float s = 1.0 - float(i) * speed * 0.011;
			col += texture(screen_tex, 0.5 + d * s).rgb;
		}
		col /= 6.0;
	} else {
		col = texture(screen_tex, uv).rgb;
	}
	float r = texture(screen_tex, uv + d * fringe * length(d) * 10.0).r;
	float b = texture(screen_tex, uv - d * fringe * length(d) * 10.0).b;
	col.r = mix(col.r, r, 0.7);
	col.b = mix(col.b, b, 0.7);
	col *= 1.0 - dot(d, d) * vignette * 1.8;
	float n = fract(sin(dot(uv * (TIME + 1.0), vec2(12.9898, 78.233))) * 43758.5453);
	col += (n - 0.5) * grain;
	col += vec3(0.75, 0.8, 1.0) * flash;
	COLOR = vec4(col, 1.0);
}
