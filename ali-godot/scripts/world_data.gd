class_name WorldData
extends RefCounted
## City layout exported from the generator: colliders (boxes + circles on the ground plane),
## sidewalks, road graph, landmarks. Collision is a fast 2D test in a spatial hash.

const CELL := 16.0
var data: Dictionary
var cols: Array = []          # ["b", minX, maxX, minZ, maxZ, tag] or ["c", x, z, r, tag]
var grid: Dictionary = {}
var bounds := Rect2()
var places: Dictionary = {}

const SOFT_TAGS := {"tree": true, "pool": true, "pond": true, "water": true, "rail": true, "cart": true, "charpai": true, "npc": true, "tandoor": true, "counter": true, "pav": true, "": true}

func load_from(path: String) -> void:
	data = U.load_json(path)
	for c in data["colliders"]:
		add(c)
	var b: Dictionary = data["bounds"]
	bounds = Rect2(b["minX"], b["minZ"], b["maxX"] - b["minX"], b["maxZ"] - b["minZ"])
	places = data["places"]

func add(c: Array) -> void:
	var i := cols.size()
	cols.append(c)
	if c[0] == "b":
		_index(i, c[1], c[2], c[3], c[4])
	else:
		_index(i, c[1] - c[3], c[1] + c[3], c[2] - c[3], c[2] + c[3])

func add_circle(x: float, z: float, r: float, tag: String) -> void:
	add(["c", x, z, r, tag])

func _index(i: int, minx: float, maxx: float, minz: float, maxz: float) -> void:
	for gx in range(floori(minx / CELL), floori(maxx / CELL) + 1):
		for gz in range(floori(minz / CELL), floori(maxz / CELL) + 1):
			var k := gx * 10007 + gz
			if not grid.has(k):
				grid[k] = []
			grid[k].append(i)

## Push a circle out of every collider. Returns [x, z, hit, nx, nz].
func collide(x: float, z: float, r: float) -> Array:
	var hit := false
	var nx := 0.0
	var nz := 0.0
	for _pass in 2:
		for gx in range(floori((x - r) / CELL), floori((x + r) / CELL) + 1):
			for gz in range(floori((z - r) / CELL), floori((z + r) / CELL) + 1):
				var k := gx * 10007 + gz
				if not grid.has(k):
					continue
				for i in grid[k]:
					var c: Array = cols[i]
					if c[0] == "b":
						var px := clampf(x, c[1], c[2])
						var pz := clampf(z, c[3], c[4])
						var dx := x - px
						var dz := z - pz
						var d2 := dx * dx + dz * dz
						if d2 < r * r:
							if d2 < 0.000001:
								var l: float = x - c[1]
								var rr: float = c[2] - x
								var t: float = z - c[3]
								var bo: float = c[4] - z
								var m := minf(minf(l, rr), minf(t, bo))
								if m == l:
									x = c[1] - r; dx = -1.0; dz = 0.0
								elif m == rr:
									x = c[2] + r; dx = 1.0; dz = 0.0
								elif m == t:
									z = c[3] - r; dx = 0.0; dz = -1.0
								else:
									z = c[4] + r; dx = 0.0; dz = 1.0
							else:
								var d := sqrt(d2)
								dx /= d; dz /= d
								x = px + dx * r; z = pz + dz * r
							hit = true; nx += dx; nz += dz
					else:
						var dx2: float = x - c[1]
						var dz2: float = z - c[2]
						var d3 := sqrt(dx2 * dx2 + dz2 * dz2)
						var mm: float = r + c[3]
						if d3 < mm:
							if d3 < 0.000001:
								dx2 = 1.0; dz2 = 0.0
							else:
								dx2 /= d3; dz2 /= d3
							x = c[1] + dx2 * mm; z = c[2] + dz2 * mm
							hit = true; nx += dx2; nz += dz2
	if x > 1500.0 and z > 1500.0:
		var l0 := maxf(sqrt(nx * nx + nz * nz), 0.0001)
		return [x, z, hit, nx / l0, nz / l0]  # interiors live out here: no map-edge clamp
	if x < bounds.position.x:
		x = bounds.position.x; hit = true; nx += 1.0
	if x > bounds.end.x:
		x = bounds.end.x; hit = true; nx -= 1.0
	if z < bounds.position.y:
		z = bounds.position.y; hit = true; nz += 1.0
	if z > bounds.end.y:
		z = bounds.end.y; hit = true; nz -= 1.0
	var ln := sqrt(nx * nx + nz * nz)
	if ln < 0.0001:
		ln = 1.0
	return [x, z, hit, nx / ln, nz / ln]

func blocked(x: float, z: float, r: float) -> bool:
	return collide(x, z, r)[2]

func free_spot(x: float, z: float, r: float) -> Vector2:
	if not blocked(x, z, r):
		return Vector2(x, z)
	for d in range(1, 30):
		for a in 16:
			var px := x + cos(a / 16.0 * TAU) * d
			var pz := z + sin(a / 16.0 * TAU) * d
			if not blocked(px, pz, r):
				return Vector2(px, pz)
	return Vector2(x, z)

## Is a camera point inside something tall?
func cam_blocked(x: float, z: float, y: float) -> bool:
	if y > 22.0:
		return false
	var k := floori(x / CELL) * 10007 + floori(z / CELL)
	if not grid.has(k):
		return false
	for i in grid[k]:
		var c: Array = cols[i]
		var tag: String = c[5] if c[0] == "b" else c[4]
		if SOFT_TAGS.has(tag):
			continue
		if c[0] == "b":
			if x > c[1] - 0.2 and x < c[2] + 0.2 and z > c[3] - 0.2 and z < c[4] + 0.2:
				return true
		elif U.dist(x, z, c[1], c[2]) < c[3] + 0.2:
			return true
	return false

func place(key: String) -> Vector2:
	var p: Dictionary = places[key]
	return Vector2(p["x"], p["z"])
