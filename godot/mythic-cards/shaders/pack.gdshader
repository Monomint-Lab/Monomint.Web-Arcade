shader_type canvas_item;
// A foil booster: crimped ends, zigzag cut, region art under a sheen.
uniform sampler2D art : source_color, filter_linear_mipmap, repeat_disable;
uniform float gold = 0.0;
uniform vec3 el = vec3(0.6, 0.5, 0.9);
uniform float tilt = 0.0;
uniform float torn = 0.0;    // 1 = the top strip is gone
uniform float strip = 0.0;   // 1 = draw only the top strip
uniform float calm = 0.0;
uniform float peel = 0.0;    // how far the top has been torn across
uniform float from_right = 0.0;
vec3 hue(float x) { return clamp(abs(fract(x + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
void fragment() {
	vec2 u = UV;
	float T = TIME * (1.0 - calm);
	float z = abs(fract(u.x * 18.0) - 0.5) * 0.022;
	float aa = fwidth(u.y) * 1.2;
	float a = smoothstep(z - aa, z + aa, u.y) * smoothstep(z - aa, z + aa, 1.0 - u.y);
	float cut = 0.115 + 0.006 * sin(u.x * 40.0) + 0.004 * sin(u.x * 97.0);
	if (torn > 0.5) a *= smoothstep(cut - aa, cut + aa, u.y);
	if (strip > 0.5) a *= smoothstep(cut + aa, cut - aa, u.y);
	float along = from_right > 0.5 ? 1.0 - u.x : u.x;
	float gone = step(along, peel) * step(0.001, peel);
	if (strip > 0.5) a *= gone;
	else if (u.y < cut) a *= 1.0 - gone;
	float L = u.x * 1.1 + u.y * 0.5 + tilt * 0.6 + 0.04 * sin(T * 0.6);
	float sh = pow(0.5 + 0.5 * sin(L * 10.0), 3.0);
	vec3 base = gold > 0.5 ? mix(vec3(0.50, 0.32, 0.08), vec3(1.0, 0.85, 0.48), 0.5 + 0.5 * sin(L * 6.0)) : mix(el * 0.32, el * 0.95 + 0.05, 0.5 + 0.5 * sin(L * 6.0));
	vec2 au = (u - vec2(0.5, 0.47)) * vec2(1.12, 1.17) + 0.5;
	vec3 col = base;
	float win = smoothstep(0.50, 0.47, abs(au.x - 0.5)) * smoothstep(0.50, 0.44, abs(au.y - 0.45));
	col = mix(col, texture(art, au).rgb * (gold > 0.5 ? vec3(1.06, 0.98, 0.82) : vec3(1.0)), win);
	col = mix(col, vec3(0.05, 0.043, 0.08), smoothstep(0.70, 0.80, u.y) * 0.92);
	float cr = max(smoothstep(0.105, 0.10, u.y), smoothstep(0.915, 0.92, u.y));
	vec3 crc = (gold > 0.5 ? vec3(0.95, 0.76, 0.38) : vec3(0.74, 0.77, 0.84)) * (0.50 + 0.38 * sin(u.x * 260.0) * 0.5 + 0.45 * sh);
	col = mix(col, crc, cr);
	float q = fract(L * 0.8 - T * 0.05);
	col += (hue(L * 0.7) * 0.5 + 0.5) * smoothstep(0.44, 0.5, q) * smoothstep(0.56, 0.5, q) * 0.30;
	float edge = min(u.x, 1.0 - u.x);
	col *= 0.55 + 0.45 * smoothstep(0.0, 0.06, edge);
	col += 0.10 * smoothstep(0.02, 0.0, abs(edge - 0.03));
	if (strip < 0.5 && peel > 0.001) {   // light spills from the opening
		float lit = step(along, peel) * exp(-max(u.y - cut, 0.0) * 22.0);
		col += vec3(1.0, 0.9, 0.62) * lit * (0.8 + 0.2 * sin(T * 30.0 + u.x * 50.0));
	}
	COLOR = vec4(col, a) * COLOR;
}
