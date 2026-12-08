import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { dropPiece, selectSource } from './game'
import type { GameAction, Position, Selection, TurnChoice } from './game'
import { pickCell, SCENE_HEIGHT, SCENE_WIDTH } from './boardScene'

type DragPreview = {
  source: Selection
  x: number
  y: number
  target: Position | null
  valid: boolean
}

type Gesture = {
  source: Selection
  pointerId: number
  element: HTMLButtonElement
  startX: number
  startY: number
  dragging: boolean
}

export function usePieceDrag(actions: GameAction[], active: boolean,
  onDrop: (choice: TurnChoice) => void, onEnd: () => void) {
  const [preview, setPreview] = useState<DragPreview | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const suppressClick = useRef(false)
  const endCallback = useRef(onEnd)
  endCallback.current = onEnd

  const cancel = useCallback(() => {
    const current = gesture.current
    if (current?.dragging) suppressClick.current = true
    gesture.current = null
    if (current?.element.hasPointerCapture(current.pointerId)) {
      current.element.releasePointerCapture(current.pointerId)
    }
    setPreview(null)
    if (current) endCallback.current()
  }, [])

  useEffect(() => {
    cancel()
  }, [actions, active, cancel])

  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && gesture.current) {
        suppressClick.current = true
        cancel()
      }
    }
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', cancel)
      cancel()
    }
  }, [cancel])

  function targetAt(x: number, y: number): Position | null {
    const board = document.querySelector<HTMLElement>('[data-siam-board]')
    if (board && !board.dataset.flat) {
      const rect = board.getBoundingClientRect()
      return pickCell((x - rect.left) / rect.width * SCENE_WIDTH, (y - rect.top) / rect.height * SCENE_HEIGHT)
    }
    const cell = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-siam-cell]')
    return cell ? { row: Number(cell.dataset.row), col: Number(cell.dataset.col) } : null
  }

  function pointerDown(event: ReactPointerEvent<HTMLButtonElement>, source: Selection) {
    suppressClick.current = false
    if (!active || event.button !== 0 || !event.isPrimary || !selectSource(actions, source).selection) return
    gesture.current = {
      source, pointerId: event.pointerId, element: event.currentTarget,
      startX: event.clientX, startY: event.clientY, dragging: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function pointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId) return
    if (!current.dragging && Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 6) return
    current.dragging = true
    event.preventDefault()
    const target = targetAt(event.clientX, event.clientY)
    setPreview({ source: current.source, x: event.clientX, y: event.clientY, target,
      valid: !!target && !!dropPiece(actions, current.source, target) })
  }

  function pointerUp(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = gesture.current
    if (!current || current.pointerId !== event.pointerId) return
    if (current.dragging) {
      suppressClick.current = true
      const target = targetAt(event.clientX, event.clientY)
      const prepared = active && target ? dropPiece(actions, current.source, target) : null
      if (prepared) onDrop(prepared)
    }
    cancel()
  }

  function ignoreClick() {
    const ignored = suppressClick.current
    suppressClick.current = false
    return ignored
  }

  return {
    preview, ignoreClick,
    bind: (source: Selection) => ({
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => pointerDown(event, source),
      onPointerMove: pointerMove,
      onPointerUp: pointerUp,
      onPointerCancel: () => { suppressClick.current = true; cancel() },
      onLostPointerCapture: cancel,
    }),
  }
}
