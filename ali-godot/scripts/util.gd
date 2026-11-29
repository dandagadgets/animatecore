class_name U
## Small math helpers shared by every system.

static func damp(a: float, b: float, k: float, dt: float) -> float:
	return a + (b - a) * (1.0 - exp(-k * dt))

static func wrap_angle(a: float) -> float:
	return wrapf(a, -PI, PI)

static func damp_angle(a: float, b: float, k: float, dt: float) -> float:
	return a + wrap_angle(b - a) * (1.0 - exp(-k * dt))

static func dist(ax: float, az: float, bx: float, bz: float) -> float:
	return sqrt((ax - bx) * (ax - bx) + (az - bz) * (az - bz))

static func smooth(t: float) -> float:
	return t * t * (3.0 - 2.0 * t)

static func pick(arr: Array):
	return arr[randi() % arr.size()]

## Euler (XYZ order, like three.js) to quaternion.
static func qxyz(x: float, y: float, z: float) -> Quaternion:
	return Basis.from_euler(Vector3(x, y, z), EULER_ORDER_XYZ).get_rotation_quaternion()

static func load_json(path: String):
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return null
	return JSON.parse_string(f.get_as_text())
