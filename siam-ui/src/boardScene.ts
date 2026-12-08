import type { Direction, Piece, Position } from './game'
import { addBox, appendMesh, buildPiece, createMesh } from './pieceModels'
import type { Color, Mesh, Vec3 } from './pieceModels'

export const SCENE_WIDTH = 900
export const SCENE_HEIGHT = 640

export type SceneState = {
  board: (Piece | null)[][]
  legal: Position[]
  selected: Position | null
  hovered: Position | null
  destination: Position | null
  dropTarget: Position | null
  dragSource: Position | null
  preview: { position: Position; piece: Piece } | null
}

type Point = { x: number; y: number }
const right: Vec3 = [0.8, 0, -0.6]
const up: Vec3 = [-0.384, 0.7683749085, -0.512]
const front: Vec3 = [0.4610249451, 0.64, 0.6146999268]
const worldWidth = 8
const worldHeight = worldWidth * SCENE_HEIGHT / SCENE_WIDTH
const centerY = 325

/** The DOM hit areas and WebGL camera use the same orthographic projection. */
export function projectPoint(x: number, y: number, z: number): Point {
  return {
    x: SCENE_WIDTH / 2 + (x * right[0] + y * right[1] + z * right[2]) * SCENE_WIDTH / worldWidth,
    y: centerY - (x * up[0] + y * up[1] + z * up[2]) * SCENE_HEIGHT / worldHeight,
  }
}

/** Resolve a drop against the board plane rather than a tall piece's silhouette. */
export function pickCell(x: number, y: number): Position | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  const horizontal = (x - SCENE_WIDTH / 2) * worldWidth / SCENE_WIDTH
  const vertical = (centerY - y) * worldHeight / SCENE_HEIGHT
  const worldX = 0.8 * horizontal - 0.9375 * vertical
  const worldZ = -0.6 * horizontal - 1.25 * vertical
  const col = Math.floor(worldX + 2.5), row = Math.floor(worldZ + 2.5)
  return row >= 0 && row < 5 && col >= 0 && col < 5 ? { row, col } : null
}

/** A cell's ground footprint, optionally including the animal above it. */
export function cellPolygon(row: number, col: number, includePiece: boolean): Point[] {
  const points: Point[] = []
  for (const y of includePiece ? [0, 0.86] : [0]) {
    const radius = y ? 0.4 : 0.49
    for (const x of [-radius, radius]) for (const z of [-radius, radius]) {
      points.push(projectPoint(col - 2 + x, y, row - 2 + z))
    }
  }
  points.sort((a, b) => a.x - b.x || a.y - b.y)
  const cross = (o: Point, a: Point, b: Point) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: Point[] = [], upper: Point[] = []
  for (const point of points) {
    while (lower.length > 1 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) lower.pop()
    lower.push(point)
  }
  for (const point of [...points].reverse()) {
    while (upper.length > 1 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) upper.pop()
    upper.push(point)
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}

export function projectedCell(row: number, col: number, hasPiece: boolean) {
  const points = cellPolygon(row, col, hasPiece)
  const left = Math.min(...points.map(p => p.x))
  const top = Math.min(...points.map(p => p.y))
  const width = Math.max(...points.map(p => p.x)) - left
  const height = Math.max(...points.map(p => p.y)) - top
  const coord = projectPoint(col - 2.30, 0.025, row - 1.62)
  return {
    style: {
      left: `${left / SCENE_WIDTH * 100}%`, top: `${top / SCENE_HEIGHT * 100}%`,
      width: `${width / SCENE_WIDTH * 100}%`, height: `${height / SCENE_HEIGHT * 100}%`,
      clipPath: `polygon(${points.map(p => `${(p.x - left) / width * 100}% ${(p.y - top) / height * 100}%`).join(',')})`,
      zIndex: row + col + 1,
    },
    coordStyle: { left: `${(coord.x - left) / width * 100}%`, top: `${(coord.y - top) / height * 100}%` },
  }
}

function projection(width: number, height: number, verticalCenter: number) {
  return new Float32Array([
    right[0] * 2 / width, up[0] * 2 / height, -front[0] / 12, 0,
    right[1] * 2 / width, up[1] * 2 / height, -front[1] / 12, 0,
    right[2] * 2 / width, up[2] * 2 / height, -front[2] / 12, 0,
    0, verticalCenter, 0, 1,
  ])
}

const boardProjection = projection(worldWidth, worldHeight, 1 - centerY * 2 / SCENE_HEIGHT)
const facingYaw = { North: 0, East: -Math.PI / 2, South: Math.PI, West: Math.PI / 2 }
const models = new Map<Piece['type'], Mesh>()
function model(type: Piece['type']) {
  let result = models.get(type)
  if (!result) { result = buildPiece(type); models.set(type, result) }
  return result
}
function at(position: Position | null, row: number, col: number) {
  return position?.row === row && position.col === col
}

function triangle(mesh: Mesh, a: Vec3, b: Vec3, c: Vec3, color: Color) {
  mesh.positions.push(...a, ...b, ...c)
  mesh.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0)
  mesh.colors.push(...color, ...color, ...color)
}

function disc(mesh: Mesh, x: number, z: number, radiusX: number, radiusZ: number, y: number, color: Color) {
  const segments = 24
  for (let index = 0; index < segments; index++) {
    const a = index * Math.PI * 2 / segments, b = (index + 1) * Math.PI * 2 / segments
    triangle(mesh, [x, y, z], [x + Math.cos(a) * radiusX, y, z + Math.sin(a) * radiusZ],
      [x + Math.cos(b) * radiusX, y, z + Math.sin(b) * radiusZ], color)
  }
}

function ring(mesh: Mesh, x: number, z: number, color: Color, strong: boolean) {
  const thickness = strong ? 0.035 : 0.022
  const inset = 0.458
  for (const sign of [-1, 1]) {
    addBox(mesh, [x + sign * inset, 0.014, z], [thickness, 0.014, 0.94], color)
    addBox(mesh, [x, 0.014, z + sign * inset], [0.94, 0.014, thickness], color)
  }
}

function facingMarker(mesh: Mesh, x: number, z: number, yaw: number, color: Color) {
  const rotate = (px: number, pz: number): Vec3 => [x + px * Math.cos(yaw) + pz * Math.sin(yaw), 0.025,
    z - px * Math.sin(yaw) + pz * Math.cos(yaw)]
  triangle(mesh, rotate(0, -0.455), rotate(-0.085, -0.355), rotate(0.085, -0.355), color)
}

function buildScene(state: SceneState) {
  const mesh = createMesh()
  // A few broad, pale layers give the slab a quiet contact shadow without a texture.
  addBox(mesh, [0.10, -0.30, 0.10], [5.65, 0.012, 5.65], [0.94, 0.94, 0.94])
  addBox(mesh, [0.07, -0.285, 0.07], [5.49, 0.012, 5.49], [0.88, 0.88, 0.87])
  addBox(mesh, [0, -0.17, 0], [5.38, 0.22, 5.38], [0.62, 0.55, 0.44])
  addBox(mesh, [0, -0.065, 0], [5.36, 0.07, 5.36], [0.83, 0.77, 0.65])

  for (let row = 0; row < 5; row++) for (let col = 0; col < 5; col++) {
    const x = col - 2, z = row - 2
    const legal = state.legal.some(position => at(position, row, col))
    const selected = at(state.selected, row, col)
    const hovered = at(state.hovered, row, col)
    const destination = at(state.destination, row, col)
    const drop = at(state.dropTarget, row, col)
    const tile: Color = (row + col) % 2 ? [0.88, 0.84, 0.76] : [0.94, 0.9, 0.82]
    const tileColor: Color = drop || destination ? [0.63, 0.79, 0.86] : legal ? [0.79, 0.87, 0.88] : tile
    addBox(mesh, [x, -0.012, z], [0.975, 0.025, 0.975], tileColor)
    if (legal || selected || hovered || destination || drop) {
      ring(mesh, x, z, drop || selected || destination ? [0.07, 0.39, 0.59] : [0.22, 0.51, 0.65],
        selected || destination || drop)
    }
    let piece = state.board[row]?.[col] ?? null
    const isPreview = !!state.preview && at(state.preview.position, row, col)
    if (isPreview) piece = state.preview!.piece
    if (!piece) {
      if (legal) disc(mesh, x, z, 0.07, 0.07, 0.023, [0.22, 0.51, 0.65])
      continue
    }
    disc(mesh, x + 0.035, z + 0.045, 0.37, 0.30, 0.016, [0.69, 0.67, 0.61])
    disc(mesh, x + 0.02, z + 0.025, 0.29, 0.24, 0.018, [0.60, 0.59, 0.55])
    const yaw = piece.facing ? facingYaw[piece.facing] : 0
    const dragging = at(state.dragSource, row, col)
    appendMesh(mesh, model(piece.type), [x, 0.025, z], yaw, 1,
      dragging ? [0.74, 0.78, 0.80] : isPreview ? [0.86, 0.96, 1] : undefined)
    if (piece.facing) facingMarker(mesh, x, z, yaw, piece.type === 'Elephant' ? [0.44, 0.36, 0.24] : [0.23, 0.29, 0.33])
  }
  return mesh
}

function createPipeline(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, preserveDrawingBuffer: true })
  if (!gl) throw new Error('3D rendering is unavailable in this browser.')
  const vertexSource = `
    attribute vec3 position;
    attribute vec3 normal;
    attribute vec3 color;
    uniform mat4 camera;
    varying vec3 surfaceColor;
    void main() {
      vec3 light = normalize(vec3(-0.6, 1.0, 0.65));
      float diffuse = max(dot(normalize(normal), light), 0.0);
      float sky = max(normal.y, 0.0) * 0.08;
      surfaceColor = color * (0.61 + diffuse * 0.31 + sky);
      gl_Position = camera * vec4(position, 1.0);
    }
  `
  const fragmentSource = `
    precision mediump float;
    varying vec3 surfaceColor;
    void main() { gl_FragColor = vec4(surfaceColor, 1.0); }
  `
  const shaders: WebGLShader[] = []
  function shader(type: number, source: string) {
    const result = gl!.createShader(type)
    if (!result) throw new Error('Could not create the 3D renderer.')
    gl!.shaderSource(result, source)
    gl!.compileShader(result)
    if (!gl!.getShaderParameter(result, gl!.COMPILE_STATUS)) {
      const reason = gl!.getShaderInfoLog(result)
      gl!.deleteShader(result)
      throw new Error(`Could not compile the 3D renderer: ${reason}`)
    }
    shaders.push(result)
    return result
  }
  const program = gl.createProgram()
  if (!program) throw new Error('Could not create the 3D renderer.')
  gl.attachShader(program, shader(gl.VERTEX_SHADER, vertexSource))
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragmentSource))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Could not link the 3D renderer.')
  gl.useProgram(program)
  const camera = gl.getUniformLocation(program, 'camera')
  const buffers = ['position', 'normal', 'color'].map(name => {
    const buffer = gl.createBuffer()
    if (!buffer) throw new Error('Could not allocate the 3D renderer.')
    const attribute = gl.getAttribLocation(program, name)
    return { buffer, attribute }
  })
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  gl.clearColor(0, 0, 0, 0)
  return {
    draw(mesh: Mesh, matrix: Float32Array) {
      if (gl.isContextLost()) return
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.useProgram(program)
      gl.uniformMatrix4fv(camera, false, matrix)
      ;[mesh.positions, mesh.normals, mesh.colors].forEach((values, index) => {
        const { buffer, attribute } = buffers[index]
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(values), gl.DYNAMIC_DRAW)
        gl.enableVertexAttribArray(attribute)
        gl.vertexAttribPointer(attribute, 3, gl.FLOAT, false, 0, 0)
      })
      gl.drawArrays(gl.TRIANGLES, 0, mesh.positions.length / 3)
    },
    dispose(loseContext = false) {
      for (const { buffer } of buffers) gl.deleteBuffer(buffer)
      for (const item of shaders) gl.deleteShader(item)
      gl.deleteProgram(program)
      if (loseContext) gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}

export function createBoardRenderer(canvas: HTMLCanvasElement) {
  const pipeline = createPipeline(canvas)
  let disposed = false
  let lastScene = ''
  return {
    render(state: SceneState) {
      if (disposed) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.max(1, Math.round((canvas.clientWidth || SCENE_WIDTH) * ratio))
      const height = Math.max(1, Math.round((canvas.clientHeight || SCENE_HEIGHT) * ratio))
      const signature = JSON.stringify(state)
      if (signature === lastScene && canvas.width === width && canvas.height === height) return
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height }
      pipeline.draw(buildScene(state), boardProjection)
      lastScene = signature
    },
    dispose() { if (!disposed) { pipeline.dispose(); disposed = true } },
  }
}

const pieceImages = new Map<string, string>()
export function pieceImage(type: Piece['type'], facing: Direction = 'South'): string {
  const key = `${type}:${type === 'Mountain' ? 'North' : facing}`
  const cached = pieceImages.get(key)
  if (cached) return cached
  // Render all thumbnails once in one temporary context; reserve tokens remain ordinary images.
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 168
  const pipeline = createPipeline(canvas)
  const camera = projection(1.6, 1.4, -0.47)
  try {
    for (const pieceType of ['Elephant', 'Rhino', 'Mountain'] as const) {
      const directions: Direction[] = pieceType === 'Mountain' ? ['North'] : ['North', 'East', 'South', 'West']
      for (const direction of directions) {
        const thumbnail = createMesh()
        appendMesh(thumbnail, model(pieceType), [0, 0, 0], facingYaw[direction])
        pipeline.draw(thumbnail, camera)
        pieceImages.set(`${pieceType}:${direction}`, canvas.toDataURL('image/png'))
      }
    }
  } finally { pipeline.dispose(true) }
  return pieceImages.get(key)!
}
