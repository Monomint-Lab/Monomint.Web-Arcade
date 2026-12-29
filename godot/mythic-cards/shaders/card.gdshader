shader_type canvas_item;
// One shader for the whole printed card: metal frame by rarity, art, dark plate, foil.
uniform sampler2D art : source_color, filter_linear_mipmap, repeat_disable;
uniform int tier = 0;
uniform vec3 el = vec3(1.0);
uniform vec2 tilt = vec2(0.0);   // -1..1, moves the light
uniform float foil = 1.0;        // 0 = calm
uniform float back = 0.0;        // 1 = card back
uniform float missing = 0.0;     // 1 = not collected: a dark silhouette slot
uniform float gild = 0.0;        // 1 silver, 2 gold (many copies)
const vec2 S = vec2(1.0, 1.397);
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec3 hue(float x) { return clamp(abs(fract(x + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
void fragment() {
	vec2 p = (UV - 0.5) * S;
	float aa = fwidth(p.x) * 1.2;
	float d = box(p, S * 0.5, 0.055);
	float T = TIME * foil;
	float light = dot(p, vec2(0.7, 0.72)) + tilt.x * 0.55 + tilt.y * 0.35 + 0.05 * sin(T * 0.7);
	float band = 0.5 + 0.5 * sin(light * 9.0);
	vec3 lo = vec3(0.30, 0.19, 0.12), hi = vec3(0.78, 0.56, 0.38);
	if (tier == 1) { lo = vec3(0.32, 0.36, 0.44); hi = vec3(0.90, 0.94, 1.0); }
	if (tier == 2) { lo = vec3(0.48, 0.31, 0.10); hi = vec3(1.0, 0.86, 0.50); }
	if (tier == 3) { lo = vec3(0.45, 0.08, 0.07); hi = vec3(1.0, 0.62, 0.34); }
	if (tier == 4) { lo = vec3(0.62, 0.38, 0.06); hi = vec3(1.0, 0.97, 0.76); }
	if (tier == 5) { vec3 r = hue(light * 0.9 + UV.y * 0.4); lo = r * 0.62 + 0.12; hi = r * 0.45 + 0.6; }
	vec3 metal = mix(lo, hi, band * band);
	float w = tier >= 3 ? 0.040 : 0.032;
	vec3 col;
	if (back > 0.5) {
		col = mix(vec3(0.060, 0.055, 0.115), vec3(0.13, 0.10, 0.23), smoothstep(0.75, 0.0, length(p)));
		float r = length(p), a = atan(p.y, p.x);
		vec3 g = mix(vec3(0.55, 0.40, 0.18), vec3(1.0, 0.86, 0.55), 0.5 + 0.5 * sin(light * 7.0));
		float ln = min(min(abs(r - 0.36), abs(r - 0.27)), abs(r - 0.12));
		ln = min(ln, max(abs(sin(a * 8.0)) * r * 0.125, max(0.27 - r, r - 0.36)));
		ln = min(ln, abs(box(p, S * 0.5 - 0.085, 0.03)));
		float eye = max(length(p - vec2(0.09, 0.0)) - 0.13, length(p + vec2(0.09, 0.0)) - 0.13);
		col = mix(col, g, smoothstep(0.0045 + aa, 0.0045 - aa * 0.2, ln));
		col = mix(col, g, smoothstep(aa, -aa, eye));
		col = mix(col, vec3(0.06, 0.05, 0.11), smoothstep(aa, -aa, abs(p.x) - 0.007) * step(abs(p.y), 0.075));
		lo = vec3(0.45, 0.32, 0.12); hi = vec3(1.0, 0.86, 0.52); metal = mix(lo, hi, band);
	} else {
		vec2 uv = (UV - 0.5) * 0.985 + 0.5 + tilt * vec2(-0.008, -0.008);
		col = texture(art, uv).rgb;
		if (missing > 0.5) {
			float l = dot(col, vec3(0.3, 0.6, 0.1));
			col = vec3(0.055, 0.052, 0.085) + vec3(0.05, 0.045, 0.08) * l;
			metal = mix(vec3(0.13, 0.12, 0.18), vec3(0.24, 0.22, 0.30), band);
		} else {
			col = pow(col, vec3(1.12));
			col *= mix(1.0, 0.72, smoothstep(0.30, 0.80, length(p * vec2(1.0, 0.8))));
			float st = 0.0;
			if (tier >= 2) {
				float q = fract((p.x + p.y * 0.55) * 1.1 - tilt.x * 0.8 + tilt.y * 0.3 - T * 0.045);
				st = smoothstep(0.42, 0.5, q) * smoothstep(0.58, 0.5, q);
				vec2 c = floor(UV * vec2(60.0, 84.0));
				float sp = step(tier >= 4 ? 0.965 : 0.985, h(c)) * (0.5 + 0.5 * sin(T * 2.0 + h(c + 3.0) * 30.0 + (tilt.x + tilt.y) * 9.0));
				vec3 f = tier >= 5 ? hue(p.x * 0.8 + p.y * 0.6 + tilt.x * 0.5 + T * 0.03) : tier == 4 ? vec3(1.0, 0.88, 0.55) : vec3(1.0);
				col += f * (st * (tier >= 4 ? 0.34 : 0.20) + sp * 0.5) * foil;
				if (tier == 5) col = mix(col, col * (0.55 + hue(p.y * 0.9 - p.x * 0.4 + tilt.y * 0.6 + tilt.x * 0.4)), 0.35);
			}
		}
		float plate = smoothstep(0.60, 0.76, UV.y);
		col = mix(col, vec3(0.045, 0.040, 0.070), plate * 0.93);
		col = mix(col, metal, smoothstep(0.004 + aa, 0.004, abs(UV.y - 0.725) * S.y) * smoothstep(0.42, 0.1, abs(p.x)) * (1.0 - missing));
	}
	float inner = box(p, S * 0.5 - w, 0.035);
	col = mix(col, vec3(0.02, 0.018, 0.03), smoothstep(-0.012 - aa, -0.012 + aa, inner));
	col = mix(col, metal, smoothstep(-aa, aa, inner));
	if (gild > 0.5 && missing < 0.5) {
		vec3 gc = gild > 1.5 ? vec3(1.0, 0.86, 0.45) : vec3(0.86, 0.92, 1.0);
		float g2 = abs(box(p, S * 0.5 - w - 0.022, 0.024));
		col = mix(col, gc * (0.7 + 0.4 * band), smoothstep(0.0045 + aa, 0.0045 - aa * 0.3, g2));
	}
	col += (smoothstep(0.012, 0.0, abs(d + 0.006))) * 0.16;
	COLOR = vec4(col, smoothstep(aa, -aa, d)) * COLOR;
}
