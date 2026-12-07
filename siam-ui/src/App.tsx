import { useMemo, useState } from 'react'

type PlayerSide = 'Elephant' | 'Rhino'
type Direction = 'North' | 'South' | 'East' | 'West'
type PieceType = 'Elephant' | 'Rhino' | 'Mountain'

type Position = {
  row: number
  col: number
}

type Piece = {
  type: PieceType
  owner: PlayerSide | null
  facing: Direction | null
}

type GameState = {
  board: (Piece | null)[][]
  currentPlayer: PlayerSide
  winner: PlayerSide | null
}

type Match = {
  id: string
  state: GameState
}

const defaultAction = JSON.stringify(
  {
    actionType: 'enter',
    position: { row: 2, col: 0 },
    facing: 'East',
  },
  null,
  2,
)

function App() {
  const [match, setMatch] = useState<Match | null>(null)
  const [matchIdInput, setMatchIdInput] = useState('')
  const [actionJson, setActionJson] = useState(defaultAction)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const currentMatchId = match?.id ?? matchIdInput

  const cellSize = useMemo(() => 74, [])

  async function createMatch() {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/matches', { method: 'POST' })
      const data = (await res.json()) as Match
      if (!res.ok) throw new Error('Failed to create match')
      setMatch(data)
      setMatchIdInput(data.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setBusy(false)
    }
  }

  async function loadMatch() {
    if (!matchIdInput.trim()) {
      setError('Enter a match id first.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/matches/${matchIdInput}`)
      const data = (await res.json()) as Match
      if (!res.ok) throw new Error((data as unknown as { error?: string }).error ?? 'Failed to load match')
      setMatch(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setBusy(false)
    }
  }

  async function submitAction() {
    if (!currentMatchId.trim()) {
      setError('Create or load a match first.')
      return
    }

    let payload: unknown
    try {
      payload = JSON.parse(actionJson)
    } catch {
      setError('Action JSON is invalid.')
      return
    }

    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/matches/${currentMatchId}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = await res.json()
      if (!res.ok) throw new Error(data?.error ?? 'Action failed')
      setMatch(data as Match)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app-shell">
      <div className="topbar">
        <div>
          <h1>Siam UI</h1>
          <p>Minimal board viewer + action runner for your API.</p>
        </div>
        <div className="controls-row">
          <button onClick={createMatch} disabled={busy}>New Match</button>
          <input
            value={matchIdInput}
            onChange={(e) => setMatchIdInput(e.target.value)}
            placeholder="Paste match id"
          />
          <button onClick={loadMatch} disabled={busy}>Load Match</button>
        </div>
      </div>

      <div className="layout">
        <section className="panel board-panel">
          <div className="panel-header">
            <h2>Board</h2>
            <div className="status-stack">
              <span><strong>Match:</strong> {match?.id ?? 'None'}</span>
              <span><strong>Current:</strong> {match?.state.currentPlayer ?? '—'}</span>
              <span><strong>Winner:</strong> {match?.state.winner ?? 'None'}</span>
            </div>
          </div>

          <div className="board" style={{ gridTemplateColumns: `repeat(5, ${cellSize}px)` }}>
            {match?.state.board?.flatMap((row, rowIndex) =>
              row.map((piece, colIndex) => (
                <div key={`${rowIndex}-${colIndex}`} className="cell" style={{ width: cellSize, height: cellSize }}>
                  <div className="coord">{rowIndex},{colIndex}</div>
                  {piece ? <PieceCard piece={piece} /> : <span className="empty">·</span>}
                </div>
              )),
            ) ??
              Array.from({ length: 25 }, (_, i) => {
                const row = Math.floor(i / 5)
                const col = i % 5
                return (
                  <div key={`${row}-${col}`} className="cell" style={{ width: cellSize, height: cellSize }}>
                    <div className="coord">{row},{col}</div>
                    <span className="empty">·</span>
                  </div>
                )
              })}
          </div>
        </section>

        <section className="panel action-panel">
          <div className="panel-header">
            <h2>Action JSON</h2>
            <button onClick={submitAction} disabled={busy}>Submit Action</button>
          </div>

          <textarea
            value={actionJson}
            onChange={(e) => setActionJson(e.target.value)}
            spellCheck={false}
          />

          <div className="help">
            <h3>Examples</h3>
            <pre>{`{
  "actionType": "enter",
  "position": { "row": 2, "col": 0 },
  "facing": "East"
}`}</pre>
            <pre>{`{
  "actionType": "move",
  "from": { "row": 2, "col": 0 },
  "to": { "row": 2, "col": 1 }
}`}</pre>
            <pre>{`{
  "actionType": "rotate",
  "position": { "row": 2, "col": 0 },
  "facing": "South"
}`}</pre>
            <pre>{`{
  "actionType": "moveandrotate",
  "from": { "row": 2, "col": 0 },
  "to": { "row": 2, "col": 1 },
  "facing": "North"
}`}</pre>
          </div>

          {error ? <div className="error-box">{error}</div> : null}
        </section>
      </div>
    </div>
  )
}

function PieceCard({ piece }: { piece: Piece }) {
  const symbol = piece.type === 'Mountain' ? '⛰' : piece.type === 'Elephant' ? 'E' : 'R'
  const facing = piece.facing ? arrowFor(piece.facing) : ''
  const ownerClass = piece.owner ? piece.owner.toLowerCase() : 'mountain'

  return (
    <div className={`piece ${ownerClass}`}>
      <div className="piece-main">{symbol}</div>
      <div className="piece-sub">{piece.type}</div>
      <div className="piece-sub">{piece.owner ?? 'Neutral'} {facing}</div>
    </div>
  )
}

function arrowFor(direction: Direction) {
  switch (direction) {
    case 'North':
      return '↑'
    case 'South':
      return '↓'
    case 'East':
      return '→'
    case 'West':
      return '←'
  }
}

export default App
