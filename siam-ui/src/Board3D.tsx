import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createBoardRenderer, pieceImage, projectPoint, SCENE_HEIGHT, SCENE_WIDTH } from './boardScene'
import type { SceneState } from './boardScene'
import type { Piece } from './game'

export function Board3D({ scene, children, onFallbackChange }: {
  scene: SceneState; children: ReactNode; onFallbackChange: (unavailable: boolean) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ReturnType<typeof createBoardRenderer> | null>(null)
  const currentScene = useRef(scene)
  const [unavailable, setUnavailable] = useState(false)
  currentScene.current = scene

  useEffect(() => {
    const element = canvas.current!
    let resize: ResizeObserver | undefined
    const lost = (event: Event) => { event.preventDefault(); setUnavailable(true) }
    const restored = () => {
      try {
        renderer.current?.dispose()
        renderer.current = createBoardRenderer(element)
        setUnavailable(false)
        renderer.current.render(currentScene.current)
      } catch { setUnavailable(true) }
    }
    element.addEventListener('webglcontextlost', lost)
    element.addEventListener('webglcontextrestored', restored)
    try {
      renderer.current = createBoardRenderer(element)
      const render = () => renderer.current?.render(currentScene.current)
      render()
      resize = new ResizeObserver(render)
      resize.observe(element)
    } catch {
      setUnavailable(true)
    }
    return () => {
      resize?.disconnect()
      element.removeEventListener('webglcontextlost', lost)
      element.removeEventListener('webglcontextrestored', restored)
      renderer.current?.dispose()
      renderer.current = null
    }
  }, [])

  useEffect(() => { renderer.current?.render(scene) }, [scene])
  useEffect(() => { onFallbackChange(unavailable) }, [unavailable, onFallbackChange])

  return <>
    {unavailable && <p className="render-notice">3D is unavailable in this browser. Using the flat board.</p>}
    <div data-siam-board data-flat={unavailable || undefined} className={`board-scene${unavailable ? ' fallback-flat' : ''}`} role="group"
      style={{ aspectRatio: unavailable ? 1 : SCENE_WIDTH / SCENE_HEIGHT }}
      aria-label="Five by five board" aria-describedby="board-instruction">
      <canvas ref={canvas} className="board-canvas" aria-hidden="true" />
      <div className="cell-layer">{children}</div>
      {!unavailable && (['North', 'East', 'South', 'West'] as const).map(direction => {
        const [x, z] = { North: [0, -3.05], East: [3.05, 0], South: [0, 3.05], West: [-3.05, 0] }[direction]
        const point = projectPoint(x, 0, z)
        return <span className="compass-label" aria-hidden="true" key={direction}
          style={{ left: `${point.x / SCENE_WIDTH * 100}%`, top: `${point.y / SCENE_HEIGHT * 100}%` }}>{direction}</span>
      })}
    </div>
  </>
}

export function PieceModel({ piece }: { piece: Piece }) {
  let source = ''
  try { source = pieceImage(piece.type, piece.facing ?? 'South') } catch { /* The flat board remains playable without WebGL. */ }
  return source ? <img className="piece-model" src={source} alt="" draggable={false} />
    : <span className="piece-model-fallback" aria-hidden="true">{piece.type === 'Elephant' ? 'E' : piece.type === 'Rhino' ? 'R' : '▲'}</span>
}
