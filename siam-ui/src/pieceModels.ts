/** Small, original sculpted pieces. Coordinates are in board-cell units; north is -Z. */
export type Vec3 = [number, number, number]
export type Color = [number, number, number]
export type Mesh = { positions: number[]; normals: number[]; colors: number[] }

export function createMesh(): Mesh { return { positions: [], normals: [], colors: [] } }

function subtract(a: Vec3, b: Vec3): Vec3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]] }
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
function dot(a: Vec3, b: Vec3) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] }
function unit(a: Vec3): Vec3 {
  const length = Math.hypot(...a) || 1
  return [a[0] / length, a[1] / length, a[2] / length]
}

function triangle(mesh: Mesh, a: Vec3, b: Vec3, c: Vec3, color: Color, outward?: Vec3) {
  let normal = cross(subtract(b, a), subtract(c, a))
  if (Math.hypot(...normal) < 1e-9) return
  if (outward && dot(normal, outward) < 0) {
    const swap = b; b = c; c = swap
    normal = normal.map(value => -value) as Vec3
  }
  normal = unit(normal)
  mesh.positions.push(...a, ...b, ...c)
  for (let index = 0; index < 3; index++) {
    mesh.normals.push(...normal)
    mesh.colors.push(...color)
  }
}

export function addBox(mesh: Mesh, center: Vec3, size: Vec3, color: Color) {
  const points: Vec3[] = []
  for (const z of [-1, 1]) for (const y of [-1, 1]) for (const x of [-1, 1]) {
    points.push([center[0] + x * size[0] / 2, center[1] + y * size[1] / 2, center[2] + z * size[2] / 2])
  }
  for (const face of [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]]) {
    const [a, b, c, d] = face.map(index => points[index])
    const outward = subtract(a.map((value, axis) => (value + c[axis]) / 2) as Vec3, center)
    triangle(mesh, a, b, c, color, outward)
    triangle(mesh, a, c, d, color, outward)
  }
}

function ellipsoid(mesh: Mesh, center: Vec3, radii: Vec3, color: Color, slices = 10, rings = 6) {
  const point = (ring: number, slice: number): Vec3 => {
    const latitude = -Math.PI / 2 + Math.PI * ring / rings
    const longitude = Math.PI * 2 * slice / slices
    return [center[0] + radii[0] * Math.cos(latitude) * Math.cos(longitude),
      center[1] + radii[1] * Math.sin(latitude),
      center[2] + radii[2] * Math.cos(latitude) * Math.sin(longitude)]
  }
  for (let ring = 0; ring < rings; ring++) for (let slice = 0; slice < slices; slice++) {
    const a = point(ring, slice), b = point(ring, slice + 1)
    const c = point(ring + 1, slice + 1), d = point(ring + 1, slice)
    const outward = subtract([(a[0] + b[0] + c[0] + d[0]) / 4,
      (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4], center)
    triangle(mesh, a, b, c, color, outward)
    triangle(mesh, a, c, d, color, outward)
  }
}

function tube(mesh: Mesh, start: Vec3, end: Vec3, radiusStart: number, radiusEnd: number, color: Color, sides = 8) {
  const axis = unit(subtract(end, start))
  const tangent = unit(cross(axis, Math.abs(axis[1]) > .9 ? [1, 0, 0] : [0, 1, 0]))
  const bitangent = cross(axis, tangent)
  const radial = (index: number): Vec3 => tangent.map((value, component) =>
    value * Math.cos(index * Math.PI * 2 / sides) + bitangent[component] * Math.sin(index * Math.PI * 2 / sides)) as Vec3
  const point = (center: Vec3, radius: number, index: number): Vec3 => {
    const offset = radial(index)
    return center.map((value, component) => value + radius * offset[component]) as Vec3
  }
  for (let index = 0; index < sides; index++) {
    const a = point(start, radiusStart, index), b = point(start, radiusStart, index + 1)
    const c = point(end, radiusEnd, index + 1), d = point(end, radiusEnd, index)
    const outward = radial(index + .5)
    triangle(mesh, a, b, c, color, outward)
    triangle(mesh, a, c, d, color, outward)
    triangle(mesh, start, b, a, color, axis.map(value => -value) as Vec3)
    triangle(mesh, end, d, c, color, axis)
  }
}

const ivory: Color = [.79, .69, .50]
const ivoryShade: Color = [.68, .56, .37]
const tusk: Color = [.96, .91, .76]
const slate: Color = [.32, .39, .43]
const slateShade: Color = [.24, .30, .34]
const eye: Color = [.08, .085, .085]

function elephant(mesh: Mesh) {
  // Four short feet and a round body give the pieces the weight of carved toys.
  for (const x of [-.17, .17]) for (const z of [-.16, .22]) {
    tube(mesh, [x, .02, z], [x, .29, z], .083, .09, ivoryShade)
    ellipsoid(mesh, [x, .06, z - .025], [.09, .055, .10], ivory, 8, 4)
  }
  ellipsoid(mesh, [0, .36, .07], [.285, .25, .305], ivory, 12, 7)
  ellipsoid(mesh, [0, .50, -.22], [.205, .225, .19], ivory, 12, 7)
  for (const side of [-1, 1]) {
    ellipsoid(mesh, [side * .23, .50, -.17], [.125, .20, .075], ivoryShade, 10, 6)
    ellipsoid(mesh, [side * .242, .505, -.202], [.093, .15, .045], ivory, 10, 6)
    ellipsoid(mesh, [side * .164, .555, -.334], [.026, .029, .018], eye, 8, 5)
    // A tiny highlight keeps the eyes readable at board size.
    ellipsoid(mesh, [side * .169, .564, -.345], [.008, .009, .006], tusk, 6, 4)
    tube(mesh, [side * .12, .39, -.325], [side * .135, .325, -.408], .028, .020, tusk)
    tube(mesh, [side * .135, .325, -.408], [side * .145, .36, -.445], .020, 0, tusk)
  }
  const trunk: Vec3[] = [[0, .46, -.34], [0, .34, -.405], [0, .205, -.42], [0, .15, -.445], [0, .19, -.475]]
  const widths = [.070, .062, .048, .038, .028]
  for (let index = 0; index < trunk.length - 1; index++) {
    tube(mesh, trunk[index], trunk[index + 1], widths[index], widths[index + 1], ivory)
    if (index > 0) ellipsoid(mesh, trunk[index], [widths[index], widths[index], widths[index]], ivory, 8, 4)
  }
  // Small downward tail, separate from the unmistakable trunk at the front.
  tube(mesh, [0, .39, .345], [0, .22, .39], .022, .015, ivoryShade, 6)
  ellipsoid(mesh, [0, .205, .394], [.032, .042, .025], ivoryShade, 6, 4)
}

function rhino(mesh: Mesh) {
  for (const x of [-.17, .17]) for (const z of [-.15, .20]) {
    tube(mesh, [x, .015, z], [x, .255, z], .089, .095, slateShade)
    ellipsoid(mesh, [x, .05, z - .02], [.095, .05, .10], slate, 8, 4)
  }
  ellipsoid(mesh, [0, .32, .09], [.29, .235, .30], slate, 12, 7)
  // Overlapping shoulder mass suggests the rhino's thick hide without textures.
  ellipsoid(mesh, [0, .35, -.07], [.275, .225, .205], [.35, .42, .46], 12, 6)
  ellipsoid(mesh, [0, .325, -.235], [.22, .175, .195], slate, 10, 6)
  ellipsoid(mesh, [0, .255, -.355], [.175, .115, .11], slateShade, 10, 6)
  tube(mesh, [0, .34, -.365], [0, .65, -.445], .088, 0, tusk, 7)
  tube(mesh, [0, .435, -.205], [0, .555, -.24], .046, 0, ivoryShade, 7)
  for (const side of [-1, 1]) {
    ellipsoid(mesh, [side * .16, .505, -.09], [.06, .115, .055], slateShade, 8, 5)
    ellipsoid(mesh, [side * .166, .521, -.118], [.032, .068, .026], slate, 8, 5)
    ellipsoid(mesh, [side * .183, .377, -.29], [.022, .024, .019], eye, 8, 5)
    ellipsoid(mesh, [side * .189, .386, -.300], [.006, .007, .006], tusk, 6, 4)
    ellipsoid(mesh, [side * .075, .29, -.453], [.023, .014, .010], eye, 8, 4)
  }
  tube(mesh, [0, .36, .36], [0, .20, .40], .021, .013, slateShade, 6)
  ellipsoid(mesh, [0, .185, .405], [.03, .035, .023], slateShade, 6, 4)
}

function rock(mesh: Mesh, center: Vec3, radius: number, height: number, color: Color, phase: number) {
  const sides = 7
  const bottom: Vec3[] = [], shoulder: Vec3[] = []
  for (let index = 0; index < sides; index++) {
    const angle = phase + index * Math.PI * 2 / sides
    const size = radius * (1 + .12 * Math.sin(index * 3.7 + phase))
    bottom.push([center[0] + Math.cos(angle) * size, center[1], center[2] + Math.sin(angle) * size])
    shoulder.push([center[0] + Math.cos(angle) * size * .7,
      center[1] + height * (.55 + .12 * Math.sin(index * 2.3)), center[2] + Math.sin(angle) * size * .7])
  }
  const top: Vec3 = [center[0] - radius * .13, center[1] + height, center[2] + radius * .10]
  for (let index = 0; index < sides; index++) {
    const next = (index + 1) % sides
    const shade = color.map(channel => channel * (1 + .04 * Math.sin(index * 5))) as Color
    const outward = subtract(bottom[index], center)
    triangle(mesh, bottom[index], bottom[next], shoulder[next], shade, outward)
    triangle(mesh, bottom[index], shoulder[next], shoulder[index], shade, outward)
    triangle(mesh, shoulder[index], shoulder[next], top, shade, [outward[0], height, outward[2]])
    triangle(mesh, center, bottom[next], bottom[index], shade, [0, -1, 0])
  }
}

export function buildPiece(type: 'Elephant' | 'Rhino' | 'Mountain'): Mesh {
  const mesh = createMesh()
  if (type === 'Elephant') elephant(mesh)
  else if (type === 'Rhino') rhino(mesh)
  else {
    rock(mesh, [-.10, 0, -.04], .29, .68, [.52, .49, .43], .2)
    rock(mesh, [.20, 0, .13], .19, .37, [.60, .57, .50], 1.1)
    rock(mesh, [-.22, 0, .20], .15, .28, [.57, .54, .48], 2.3)
  }
  return mesh
}

/** Append a transformed instance; positive yaw follows a standard right-handed Y rotation. */
export function appendMesh(target: Mesh, source: Mesh, position: Vec3 = [0, 0, 0], yaw = 0, scale = 1, tint: Color = [1, 1, 1]) {
  const cosine = Math.cos(yaw), sine = Math.sin(yaw)
  for (let index = 0; index < source.positions.length; index += 3) {
    const x = source.positions[index], y = source.positions[index + 1], z = source.positions[index + 2]
    target.positions.push(position[0] + scale * (cosine * x + sine * z), position[1] + scale * y,
      position[2] + scale * (-sine * x + cosine * z))
    const nx = source.normals[index], ny = source.normals[index + 1], nz = source.normals[index + 2]
    target.normals.push(cosine * nx + sine * nz, ny, -sine * nx + cosine * nz)
    target.colors.push(source.colors[index] * tint[0], source.colors[index + 1] * tint[1], source.colors[index + 2] * tint[2])
  }
}
