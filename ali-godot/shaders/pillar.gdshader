// Mission marker: glowing column of light that fades upward and when the camera is close.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled;

uniform vec3 color : source_color = vec3(1.0, 0.8, 0.2);
uniform float strength = 1.0;

void fragment() {
	float fade = pow(1.0 - UV.y, 1.6);
	ALBEDO = color * 1.6;
	ALPHA = fade * 0.75 * strength;
}
