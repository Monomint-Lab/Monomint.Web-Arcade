shader_type canvas_item;
// Shows a flat picture as if it were turned in 3D (perspective), for the big card.
uniform vec2 rot = vec2(0.0);   // radians: x = around the vertical axis, y = around the horizontal one
uniform float pad = 1.0;
// COLOR already holds the untilted picture here, so it is replaced, not multiplied.
void fragment() {
	vec2 p = (UV - 0.5) * vec2(1.0, 1.397) * pad;
	vec3 n = vec3(sin(rot.x) * cos(rot.y), sin(rot.y), cos(rot.x) * cos(rot.y));
	vec3 r = normalize(vec3(p, 2.4)) ;
	vec3 o = vec3(0.0, 0.0, -2.4);
	float t = -dot(o, n) / dot(r, n);
	vec3 q = o + r * t;
	vec3 ux = vec3(cos(rot.x), 0.0, -sin(rot.x));
	vec3 uy = cross(n, ux);
	vec2 uv = vec2(dot(q, ux), dot(q, uy)) / vec2(1.0, 1.397) + 0.5;
	vec4 c = textureLod(TEXTURE, uv, 0.0);
	if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) c = vec4(0.0);
	COLOR = c;
}
