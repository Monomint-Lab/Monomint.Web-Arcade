class_name Art
extends Node
## Card pictures drawn from SVG text at run time, kept in a small cache.
const MAX := 140
static var cache: Dictionary = {}
static var order: Array = []

static func tex(id: String) -> Texture2D:
	if cache.has(id):
		order.erase(id)
		order.append(id)
		return cache[id]
	var im := Image.new()
	if im.load_svg_from_string(DB.svg(id), 3.0) != OK: return null
	im.generate_mipmaps()
	cache[id] = ImageTexture.create_from_image(im)
	order.append(id)
	if order.size() > MAX: cache.erase(order.pop_front())
	return cache[id]
