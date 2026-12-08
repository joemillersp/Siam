export type PlayerSide = 'Elephant' | 'Rhino'
export type Direction = 'North' | 'South' | 'East' | 'West'
export type Position = { row: number; col: number }
export type Piece = { type: PlayerSide | 'Mountain'; owner: PlayerSide | null; facing: Direction | null }
export type GameAction = {
  actionType: 'enter' | 'move' | 'rotate' | 'moveandrotate'
  position?: Position | null
  from?: Position | null
  to?: Position | null
  facing?: Direction | null
}
export type Match = {
  id: string
  state: { board: (Piece | null)[][]; currentPlayer: PlayerSide; winner: PlayerSide | null }
  legalActions: GameAction[]
}
export type Selection = Position | 'reserve' | null
export type TurnChoice = {
  selection: Selection
  destination: Position | null
  action: GameAction | null
}

export function startTurn(_actions?: GameAction[]): TurnChoice {
  return { selection: null, destination: null, action: null }
}

export function selectSource(actions: GameAction[], source: Selection): TurnChoice {
  if (!source || (source !== 'reserve' && !isBoardPosition(source)) || !actionsForSelection(actions, source).length) {
    return startTurn()
  }
  return { selection: source, destination: null, action: null }
}

export function cancelAction(choice: TurnChoice): TurnChoice {
  return { ...choice, destination: null, action: null }
}

export function chooseSquare(actions: GameAction[], choice: TurnChoice, position: Position): TurnChoice {
  const dropped = dropPiece(actions, choice.selection, position)
  if (dropped) return dropped
  const selected = selectSource(actions, position)
  return selected.selection ? selected : choice
}

export function dropPiece(actions: GameAction[], source: Selection, target: Position): TurnChoice | null {
  // A failed drop must not turn into selecting a different animal or create a
  // request. Only an exact legal destination for the dragged source can stage it.
  if (!source || !isBoardPosition(target) || (source !== 'reserve' &&
    (!isBoardPosition(source) || samePosition(source, target)))) return null

  const options = actionsForSelection(actions, source)
    .filter(action => samePosition(targetOf(action), target))
  const action = options.find(option => option.actionType === 'move') ?? options[0]
  return action ? { selection: source, destination: target, action } : null
}

function isBoardPosition(position: Position) {
  return Number.isInteger(position.row) && Number.isInteger(position.col) &&
    position.row >= 0 && position.row < 5 && position.col >= 0 && position.col < 5
}

export function chooseRotation(actions: GameAction[], choice: TurnChoice, facing: Direction): TurnChoice {
  const action = actionsForSelection(actions, choice.selection)
    .find(option => option.actionType === 'rotate' && option.facing === facing)
  return action ? { ...choice, destination: null, action } : choice
}
export function samePosition(a: Position | null | undefined, b: Position | null | undefined) {
  return !!a && !!b && a.row === b.row && a.col === b.col
}
export function cellName(position: Position) { return `${'ABCDE'[position.col]}${position.row + 1}` }
export function arrowFor(direction: Direction) { return { North: '↑', East: '→', South: '↓', West: '←' }[direction] }
export function targetOf(action: GameAction) { return action.actionType === 'enter' ? action.position : action.to }
export function actionsForSelection(actions: GameAction[], selection: Selection) {
  if (!selection) return []
  if (selection === 'reserve') return actions.filter(action => action.actionType === 'enter')
  return actions.filter(action => action.actionType !== 'enter' && samePosition(action.from ?? action.position, selection))
}
