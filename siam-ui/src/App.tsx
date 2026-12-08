import { useRef, useState } from 'react'
import {
  actionsForSelection, arrowFor, cancelAction, cellName, chooseRotation,
  chooseSquare, samePosition, selectSource, startTurn, targetOf,
} from './game'
import { usePieceDrag } from './usePieceDrag'
import { Board3D, PieceModel } from './Board3D'
import { projectedCell } from './boardScene'
import type { Direction, GameAction, Match, Piece, PlayerSide, Position, Selection, TurnChoice } from './game'

const facingArrow = (direction: Direction) => ({ North: '↗', East: '↘', South: '↙', West: '↖' })[direction]

function App() {
  const [match, setMatch] = useState<Match | null>(null)
  const [matchIdInput, setMatchIdInput] = useState('')
  const [choice, setChoice] = useState<TurnChoice>(() => startTurn())
  const [hovered, setHovered] = useState<Selection>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [flatMode, setFlatMode] = useState(false)
  const directionArrow = flatMode ? arrowFor : facingArrow
  const requestInFlight = useRef(false)
  const { selection, destination, action: pendingAction } = choice
  const state = match?.state
  const board = state?.board ?? []
  const actions = match?.legalActions ?? []
  const active = !!match && !state?.winner && !busy
  const placing = selection === 'reserve'
  const canPlace = actions.some(action => action.actionType === 'enter')
  const drag = usePieceDrag(actions, active, setChoice, () => setHovered(null))
  const hoverSource = selection === null && !pendingAction ? hovered : null
  const shownSource = drag.preview?.source ?? hoverSource ?? selection
  const shownActions = actionsForSelection(actions, shownSource)
  const targets = shownActions.filter(action => action.actionType !== 'rotate')
  const selectedActions = actionsForSelection(actions, selection)
  const rotations = selectedActions.filter(action => action.actionType === 'rotate')
  const hoverRotations = hoverSource ? shownActions.filter(action => action.actionType === 'rotate') : []
  const choices = pendingAction?.actionType === 'rotate'
    ? rotations
    : selectedActions.filter(action => samePosition(targetOf(action), destination))
  const selectedPiece = selection && selection !== 'reserve' ? board[selection.row][selection.col] : null
  const shownPiece = shownSource && shownSource !== 'reserve' ? board[shownSource.row][shownSource.col] : null
  const reserves = (side: PlayerSide) => 5 - board.flat().filter(piece => piece?.owner === side).length
  const pushing = !!destination && !!board[destination.row][destination.col]
  const commitLabel = pendingAction?.actionType === 'rotate' ? `Rotate ${state?.currentPlayer}`
    : placing ? pushing ? `Place ${state?.currentPlayer} + push` : `Place ${state?.currentPlayer}`
    : pushing ? 'Push' : `Move ${state?.currentPlayer}`
  const instruction = state?.winner ? 'Game over.'
    : drag.preview ? 'Drop on a highlighted square.'
    : pendingAction ? `Choose facing, then ${pendingAction.actionType === 'rotate' ? 'rotate' : placing ? 'place' : pushing ? 'push' : 'move'}.`
    : shownSource === 'reserve' ? placing ? 'Click a highlighted edge square, or drag a reserve piece.' : 'Drag a reserve piece, or click it to select.'
    : shownPiece ? selectedPiece ? 'Drag or click a destination, or choose a rotation.' : 'Drag to a highlighted square, or click the piece to rotate.'
    : 'Drag or click a piece to see its moves.'
  const ghostPiece: Piece | null = drag.preview && state ? (drag.preview.source === 'reserve'
    ? { type: state.currentPlayer, owner: state.currentPlayer, facing: null }
    : drag.preview.source ? board[drag.preview.source.row][drag.preview.source.col] : null) : null
  const previewPosition = pendingAction?.actionType === 'rotate'
    ? selection !== 'reserve' ? selection : null : destination
  const scene = {
    board,
    legal: active ? targets.map(targetOf).filter((position): position is Position => !!position) : [],
    selected: selection !== 'reserve' ? selection : null,
    hovered: hoverSource !== 'reserve' ? hoverSource : null,
    destination,
    dropTarget: drag.preview?.valid ? drag.preview.target : null,
    dragSource: drag.preview?.source && drag.preview.source !== 'reserve' ? drag.preview.source : null,
    preview: pendingAction && previewPosition && state && (pendingAction.actionType === 'rotate' || !board[previewPosition.row][previewPosition.col])
      ? { position: previewPosition, piece: { type: state.currentPlayer, owner: state.currentPlayer, facing: pendingAction.facing ?? selectedPiece?.facing ?? null } } : null,
  }

  async function requestMatch(url: string, options: RequestInit, success: string) {
    if (requestInFlight.current) return
    requestInFlight.current = true
    setBusy(true)
    setError('')
    setHovered(null)
    try {
      const response = await fetch(url, options)
      const data = await response.json().catch(() => null)
      if (!response.ok) throw new Error(data?.error ?? (response.status === 404
        ? 'Match not found. Check the ID or create a new match.'
        : 'Request failed. Try again.'))
      if (!data?.state?.board || !Array.isArray(data.legalActions))
        throw new Error('Restart the game server to load the updated API.')
      const next = data as Match
      setMatch(next)
      setMatchIdInput(next.id)
      setChoice(startTurn())
      setNotice(success)
    } catch (err) {
      setError(err instanceof TypeError ? 'Server unavailable. Check the launcher.'
        : err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      requestInFlight.current = false
      setBusy(false)
    }
  }

  function createMatch() {
    void requestMatch('/matches', { method: 'POST' }, '')
  }

  function loadMatch(event: React.FormEvent) {
    event.preventDefault()
    const id = matchIdInput.trim()
    if (!id) { setError('Enter a match ID first.'); return }
    void requestMatch(`/matches/${encodeURIComponent(id)}`, {}, 'Match loaded.')
  }

  function submitAction() {
    if (!match || !active || !pendingAction) return
    void requestMatch(`/matches/${match.id}/actions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pendingAction),
    }, `${state?.currentPlayer}: ${describeAction(pendingAction, board)}.`)
  }

  function selectPiece(source: Selection) {
    if (!active || drag.ignoreClick()) return
    setChoice(selectSource(actions, source))
    setHovered(null)
  }

  return (
    <main className="app-shell" onKeyDown={event => {
      if (event.key === 'Escape' && !drag.preview) { setChoice(startTurn()); setHovered(null) }
    }}>
      <header className="topbar">
        <h1>Siam</h1>
        <button onClick={createMatch} disabled={busy}>New match</button>
      </header>
      <div className={match ? 'layout' : 'setup'}>
        {match && <section className="board-panel" aria-label="Game board">
          <div className="board-heading">
            <h2>{state?.winner ? `Winner: ${state.winner}` : `Turn: ${state?.currentPlayer}`}</h2>
          </div>
          <div className="reserve-trays" aria-label="Reserves">
            {(['Elephant', 'Rhino'] as const).map(side => {
              const count = reserves(side)
              const usable = active && state?.currentPlayer === side && canPlace
              return <section key={side} className={`reserve-tray ${state?.currentPlayer === side && active ? 'active' : ''} ${placing && state?.currentPlayer === side ? 'selected' : ''}`}
                aria-label={`${side} reserve: ${count} remaining`}>
                <div className="reserve-heading"><strong>{side}</strong><span>{count} left</span></div>
                <div className="reserve-pieces">
                  {Array.from({ length: count }, (_, index) => <button key={index}
                    className="reserve-piece" disabled={!usable}
                    aria-label={`${side} reserve piece ${index + 1} of ${count}`}
                    {...drag.bind('reserve')}
                    onPointerEnter={() => usable && !drag.preview && setHovered('reserve')}
                    onPointerLeave={() => setHovered(null)}
                    onFocus={() => usable && setHovered('reserve')}
                    onBlur={() => setHovered(null)}
                    onClick={() => selectPiece('reserve')}>
                    <PieceModel piece={{ type: side, owner: side, facing: 'South' }} />
                  </button>)}
                </div>
              </section>
            })}
          </div>
          <p className="board-instruction" id="board-instruction">{instruction}</p>
          <Board3D scene={scene} onFallbackChange={setFlatMode}>
            {board.flatMap((row, rowIndex) => row.map((piece, colIndex) => {
              const position = { row: rowIndex, col: colIndex }
              const isTarget = active && targets.some(action => samePosition(targetOf(action), position))
              const isSource = selection !== 'reserve' && samePosition(selection, position)
              const isDestination = samePosition(destination, position)
              const canSelect = active && actionsForSelection(actions, position).length > 0
              const isHovered = hoverSource !== 'reserve' && samePosition(hoverSource, position)
              const isDragSource = drag.preview?.source !== 'reserve' && samePosition(drag.preview?.source, position)
              const isDropTarget = !!drag.preview?.valid && samePosition(drag.preview.target, position)
              const hint = shownSource === 'reserve' ? piece ? 'Place + push' : 'Place' : piece ? 'Push' : 'Move'
              const preview = scene.preview && samePosition(scene.preview.position, position) ? scene.preview.piece : null
              const displayedPiece = preview ?? piece
              const projection = projectedCell(rowIndex, colIndex, !!piece || !!preview)
              return (
                <button key={cellName(position)} data-siam-cell data-row={rowIndex} data-col={colIndex}
                  style={projection.style}
                  className={`cell ${(rowIndex + colIndex) % 2 ? 'alternate' : ''} ${isTarget ? 'legal' : ''} ${canSelect ? 'selectable draggable' : ''} ${isSource ? 'selected' : ''} ${isDestination ? 'destination' : ''} ${isHovered ? 'hover-source' : ''} ${isDragSource ? 'drag-source' : ''} ${isDropTarget ? 'drop-target' : ''}`}
                  {...drag.bind(canSelect ? position : null)}
                  onPointerEnter={() => canSelect && !drag.preview && setHovered(position)}
                  onPointerLeave={() => setHovered(null)}
                  onFocus={() => canSelect && setHovered(position)}
                  onBlur={() => setHovered(null)}
                  onClick={() => {
                    if (!active || drag.ignoreClick()) return
                    setChoice(chooseSquare(actions, choice, position))
                    setHovered(null)
                  }}
                  disabled={!active || (!isTarget && !canSelect)} aria-pressed={isSource || isDestination}
                  aria-label={`${cellName(position)}: ${piece ? `${piece.type}${piece.facing ? ` facing ${piece.facing}` : ''}` : 'empty'}${isTarget ? `; legal ${hint.toLowerCase()}` : canSelect ? '; select or drag piece' : ''}${preview ? `; preview ${preview.type} facing ${preview.facing}` : ''}`}>
                  <span className="coord" style={projection.coordStyle} aria-hidden="true">{cellName(position)}</span>
                  <span className="flat-piece" aria-hidden="true">{displayedPiece ? `${displayedPiece.type === 'Elephant' ? 'E' : displayedPiece.type === 'Rhino' ? 'R' : '▲'} ${displayedPiece.facing ? arrowFor(displayedPiece.facing) : ''}` : '·'}</span>
                </button>
              )
            }))}
          </Board3D>
          <div className="board-legend">
            <span><i className="legend-legal" /> Available</span><span><i className="legend-selected" /> Selected</span>
          </div>
        </section>}
        <aside className="sidebar">
          {match && <section className="action-panel" aria-label="Move details">
            {state?.winner ? <h2>Game over</h2> : <>
              <h2>{pendingAction?.actionType === 'rotate' ? `Rotate at ${cellName(selection as Position)}`
                : destination ? `${placing ? pushing ? 'Place + push at' : 'Place at' : pushing ? 'Push into' : 'Move to'} ${cellName(destination)}`
                : shownPiece ? `${shownPiece.type} at ${cellName(shownSource as Position)}`
                : shownSource === 'reserve' ? `Place ${state?.currentPlayer}` : 'Select a piece'}</h2>
              {pendingAction && <>
                <div className="action-summary">{pendingAction.actionType === 'rotate' ? `Facing: ${pendingAction.facing}`
                  : `${placing ? 'From reserve' : cellName(selection as Position)} → ${cellName(destination!)}`}</div>
                <h3>Facing</h3>
                <div className="facing-choices" role="radiogroup" aria-label="Facing direction">
                  {choices.map((action, index) => {
                    const facing = action.facing ?? selectedPiece?.facing
                    return <label key={index} className={`facing-choice${pendingAction === action ? ' checked' : ''}`}>
                      <input type="radio" name="facing" value={facing!} checked={pendingAction === action} disabled={!active}
                        onChange={() => setChoice({ ...choice, action })} />
                      <span className="direction-arrow" aria-hidden="true">{directionArrow(facing!)}</span>{facing}{action.actionType === 'move' ? ' (keep)' : ''}
                    </label>
                  })}
                </div>
                <div className="draft-actions">
                  <button className="commit-action" onClick={submitAction} disabled={!active}>{commitLabel}</button>
                  <button onClick={() => setChoice(cancelAction(choice))} disabled={!active}>Cancel</button>
                </div>
              </>}
              {!pendingAction && selectedPiece && rotations.length > 0 && <div className="rotation-section">
                <h3>Rotate in place</h3>
                <div className="rotation-choices">{rotations.map(action => <button key={action.facing} disabled={!active}
                  onClick={() => setChoice(chooseRotation(actions, choice, action.facing!))}>
                  <span aria-hidden="true">{directionArrow(action.facing!)}</span>{action.facing}
                </button>)}</div>
              </div>}
              {!pendingAction && !selectedPiece && hoverRotations.length > 0 && <p className="hover-hint">
                Rotate: {hoverRotations.map(action => `${directionArrow(action.facing!)} ${action.facing}`).join(' · ')}. Click the piece to select.
              </p>}
              {actions.length === 0 && <p>No legal actions.</p>}
            </>}
          </section>}
          <div className="status-message" role="status" aria-live="polite">{busy ? 'Loading…' : notice}</div>
          {error && <div className="error-box" role="alert">{error}{match && <button className="text-button" disabled={busy}
            onClick={() => void requestMatch(`/matches/${match.id}`, {}, 'Board refreshed.')}>Refresh match</button>}</div>}
          <details className="match-details">
            <summary>{match ? 'Match ID / load' : 'Load match'}</summary>
            <form onSubmit={loadMatch}>
              <label htmlFor="match-id">Match ID</label>
              <input id="match-id" value={matchIdInput} onChange={event => setMatchIdInput(event.target.value)} placeholder="Match ID" disabled={busy} spellCheck={false} />
              <button type="submit" disabled={busy}>Load match</button>
            </form>
            {match && <p>Current: <code>{match.id}</code></p>}
          </details>
        </aside>
      </div>
      {drag.preview && ghostPiece && <div className={`drag-ghost${drag.preview.valid ? '' : ' invalid'}`}
        style={{ left: drag.preview.x, top: drag.preview.y }} aria-hidden="true"><PieceModel piece={ghostPiece} /></div>}
    </main>
  )
}

function describeAction(action: GameAction, board: (Piece | null)[][]) {
  if (action.actionType === 'enter') return `placed at ${cellName(action.position!)} facing ${action.facing}`
  if (action.actionType === 'rotate') return `rotated at ${cellName(action.position!)} to face ${action.facing}`
  const verb = board[action.to!.row][action.to!.col] ? 'pushed' : 'moved'
  return `${verb} ${cellName(action.from!)} to ${cellName(action.to!)}${action.facing ? `, facing ${action.facing}` : ''}`
}
export default App
