shader_type canvas_item;
uniform float calm = 0.0;
uniform vec3 tint = vec3(0.30, 0.22, 0.52);
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void fragment() {
	float T = TIME * (1.0 - calm) * 0.02;
	vec2 p = (UV - 0.5) * vec2(1.78, 1.0);
	float c = n(p * 2.2 + T) * 0.6 + n(p * 5.0 - T * 1.7) * 0.3 + n(p * 11.0) * 0.1;
	vec3 col = mix(vec3(0.030, 0.027, 0.052), tint * 0.42, smoothstep(0.35, 0.95, c) * 0.75);
	col += tint * 0.16 * smoothstep(0.75, 0.0, abs(p.y - 0.12));
	col += vec3(0.32, 0.22, 0.10) * 0.22 * smoothstep(0.9, 0.0, length(p - vec2(0.35, 0.05)));
	vec2 g = p * 26.0, gi = floor(g);
	float s = h(gi);
	float d = length(fract(g) - 0.5 - 0.3 * vec2(h(gi + 7.0) - 0.5, h(gi + 3.0) - 0.5));
	col += vec3(1.0, 0.92, 0.75) * step(0.88, s) * smoothstep(0.07 * s, 0.0, d) * (0.45 + 0.35 * sin(TIME * (1.0 - calm) * (0.6 + s) + s * 40.0));
	float ring = abs(length(p - vec2(0.35, 0.03)) - 0.40);
	col += vec3(0.9, 0.72, 0.4) * 0.10 * smoothstep(0.0016, 0.0, ring);
	col += vec3(0.9, 0.72, 0.4) * 0.05 * smoothstep(0.0016, 0.0, abs(length(p - vec2(0.35, 0.03)) - 0.52));
	col *= 1.0 - 0.75 * smoothstep(0.45, 1.15, length(p));
	COLOR = vec4(col, 1.0);
}
