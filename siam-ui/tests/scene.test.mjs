import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'

// Vite resolves extensionless source imports. Give Node's TypeScript loader the
// same local resolution for these pure geometry tests, without building files.
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context) }
    catch (error) {
      if (error.code === 'ERR_MODULE_NOT_FOUND' && context.parentURL?.includes('/siam-ui/src/') &&
        /^\.{1,2}\//.test(specifier) && !/\.[^/]+$/.test(specifier)) {
        return nextResolve(`${specifier}.ts`, context)
      }
      throw error
    }
  },
})
const { projectPoint, pickCell, cellPolygon, SCENE_WIDTH, SCENE_HEIGHT } = await import('../src/boardScene.ts')
const { buildPiece, createMesh, appendMesh } = await import('../src/pieceModels.ts')
hooks.deregister()

test('every rendered square can be picked at its center and near each corner', () => {
  for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) {
    for (const [dx, dz] of [[0, 0], [-.49, -.49], [.49, -.49], [-.49, .49], [.49, .49]]) {
      const point = projectPoint(col - 2 + dx, 0, row - 2 + dz)
      assert.ok(point.x > 0 && point.x < SCENE_WIDTH && point.y > 0 && point.y < SCENE_HEIGHT,
        `square ${row},${col} must remain within the canvas`)
      assert.deepEqual(pickCell(point.x, point.y), { row, col },
        `square ${row},${col}, offset ${dx},${dz}`)
    }
  }
})

test('drops beyond each tilted board edge cannot snap onto the board', () => {
  for (const along of [-2.49, -1, 0, 1, 2.49]) {
    for (const [x, z] of [[-2.501, along], [2.501, along], [along, -2.501], [along, 2.501]]) {
      const point = projectPoint(x, 0, z)
      assert.equal(pickCell(point.x, point.y), null, `outside world position ${x},${z}`)
    }
  }
  for (const [x, y] of [[0, 0], [SCENE_WIDTH, 0], [0, SCENE_HEIGHT], [SCENE_WIDTH, SCENE_HEIGHT]]) {
    assert.equal(pickCell(x, y), null, `canvas corner ${x},${y}`)
  }
})

test('camera projection preserves distinct board directions and gives pieces visible height', () => {
  const center = projectPoint(0, 0, 0)
  const north = projectPoint(0, 0, -1)
  const east = projectPoint(1, 0, 0)
  const top = projectPoint(0, .7, 0)
  assert.ok(north.x > center.x && north.y < center.y, 'North is the upper-right board direction')
  assert.ok(east.x > center.x && east.y > center.y, 'East is the lower-right board direction')
  assert.ok(top.y < center.y, 'a raised animal must appear above its ground square')
})

test('piece hit areas include the raised models in every facing', () => {
  const insideConvexPolygon = (point, polygon) => {
    const sides = polygon.map((a, index) => {
      const b = polygon[(index + 1) % polygon.length]
      return (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x)
    })
    return sides.every(side => side >= -1e-7) || sides.every(side => side <= 1e-7)
  }
  for (const type of ['Elephant', 'Rhino', 'Mountain']) {
    const source = buildPiece(type)
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      for (const [row, col] of [[0, 0], [2, 2], [4, 4]]) {
        const mesh = createMesh()
        appendMesh(mesh, source, [col - 2, .025, row - 2], yaw)
        const polygon = cellPolygon(row, col, true)
        for (let i = 0; i < mesh.positions.length; i += 3) {
          const point = projectPoint(...mesh.positions.slice(i, i + 3))
          assert.ok(insideConvexPolygon(point, polygon),
            `${type} at ${row},${col}, yaw ${yaw}: raised silhouette must stay clickable`)
        }
      }
    }
  }
})

for (const type of ['Elephant', 'Rhino', 'Mountain']) {
  test(`${type} geometry is finite, lit consistently, and fits one board square`, () => {
    const mesh = buildPiece(type)
    assert.ok(mesh.positions.length > 0)
    assert.equal(mesh.positions.length % 9, 0, 'mesh contains complete triangles')
    assert.equal(mesh.positions.length, mesh.normals.length)
    assert.equal(mesh.positions.length, mesh.colors.length)
    assert.ok(mesh.positions.every(Number.isFinite))
    assert.ok(mesh.normals.every(Number.isFinite))
    assert.ok(mesh.colors.every(value => Number.isFinite(value) && value >= 0 && value <= 1))

    for (let i = 0; i < mesh.positions.length; i += 3) {
      const [x, y, z] = mesh.positions.slice(i, i + 3)
      assert.ok(Math.abs(x) <= .55 && Math.abs(z) <= .55, 'piece stays within its tile')
      assert.ok(y >= -.001 && y <= .9, 'piece stands on the tile without hiding a full row')
      assert.ok(Math.abs(Math.hypot(...mesh.normals.slice(i, i + 3)) - 1) < 1e-9,
        'lighting normals have unit length')
    }

    for (let i = 0; i < mesh.positions.length; i += 9) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = mesh.positions.slice(i, i + 9)
      const ux = bx - ax, uy = by - ay, uz = bz - az
      const vx = cx - ax, vy = cy - ay, vz = cz - az
      const cross = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
      const area = Math.hypot(...cross)
      assert.ok(area > 1e-9, 'triangles must not collapse at poles or cone tips')
      const normal = mesh.normals.slice(i, i + 3)
      assert.ok(cross.reduce((sum, value, axis) => sum + value * normal[axis], 0) / area > .999999,
        'lighting agrees with triangle winding')
    }
  })
}

test('placing and rotating model instances preserves their source mesh and unit normals', () => {
  const source = buildPiece('Elephant')
  const original = structuredClone(source)
  Object.freeze(source.positions)
  Object.freeze(source.normals)
  Object.freeze(source.colors)
  Object.freeze(source)
  const scene = createMesh()
  appendMesh(scene, source, [2, 0, -1], -Math.PI / 2, 1)
  appendMesh(scene, source, [-1, 0, 2], Math.PI, .7)
  assert.deepEqual(source, original, 'rendering previews must not alter cached pieces')
  assert.equal(scene.positions.length, source.positions.length * 2)
  assert.equal(scene.normals.length, source.normals.length * 2)
  for (let i = 0; i < scene.normals.length; i += 3) {
    assert.ok(Math.abs(Math.hypot(...scene.normals.slice(i, i + 3)) - 1) < 1e-9)
  }
})
