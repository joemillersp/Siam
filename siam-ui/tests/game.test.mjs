import assert from 'node:assert/strict'
import test from 'node:test'
import {
  actionsForSelection, cancelAction, chooseRotation, chooseSquare, dropPiece,
  samePosition, selectSource, startTurn, targetOf,
} from '../src/game.ts'

// Match the API's explicit null fields, including an occupied edge that can be
// either an entry push or the source of an animal already on the board.
const edge = { row: 2, col: 0 }
const neighbor = { row: 2, col: 1 }
const secondAnimal = { row: 0, col: 4 }
const actions = [
  { actionType: 'enter', position: edge, facing: 'East', from: null, to: null },
  { actionType: 'enter', position: secondAnimal, facing: 'South', from: null, to: null },
  { actionType: 'move', from: edge, to: neighbor, position: null, facing: null },
  { actionType: 'moveandrotate', from: edge, to: neighbor, position: null, facing: 'South' },
  { actionType: 'rotate', position: edge, facing: 'North', from: null, to: null },
  { actionType: 'move', from: secondAnimal, to: { row: 1, col: 4 }, position: null, facing: null },
]

test('reserve selection offers entries, including occupied-edge pushes, without mixing board moves', () => {
  const selected = actionsForSelection(actions, 'reserve')
  assert.deepEqual(selected, actions.slice(0, 2))
  assert.deepEqual(selected.map(targetOf), [edge, secondAnimal])
})

test('selecting an animal offers its moves and rotations but never entry at the same square', () => {
  // A click creates a new coordinate object; identity must not control selection.
  const selected = actionsForSelection(actions, { row: 2, col: 0 })
  assert.deepEqual(selected, actions.slice(2, 5))
  assert.deepEqual(actionsForSelection(actions, secondAnimal), [actions[5]])
})

test('choosing a destination keeps both straight movement and legal new facings', () => {
  const selected = actionsForSelection(actions, edge)
  const choices = selected.filter(action => samePosition(targetOf(action), { row: 2, col: 1 }))
  assert.deepEqual(choices, [actions[2], actions[3]])
  assert.equal(targetOf(actions[4]), null, 'in-place rotations must not become movement targets')
  assert.deepEqual(selected.filter(action => action.actionType === 'rotate'), [actions[4]])
})

test('clearing selection or clicking an unrelated square reveals no old action choices', () => {
  assert.deepEqual(actionsForSelection(actions, null), [])
  assert.deepEqual(actionsForSelection(actions, { row: 3, col: 3 }), [])
  assert.deepEqual(actionsForSelection([], edge), [])
  assert.deepEqual(actionsForSelection([], 'reserve'), [])
})

test('new-turn options replace previous options even when a square remains selected', () => {
  const nextTurnActions = [
    { actionType: 'rotate', position: edge, facing: 'West', from: null, to: null },
    { actionType: 'enter', position: { row: 4, col: 2 }, facing: 'North', from: null, to: null },
  ]
  assert.deepEqual(actionsForSelection(actions, edge), actions.slice(2, 5))
  assert.deepEqual(actionsForSelection(nextTurnActions, edge), [nextTurnActions[0]])
  assert.deepEqual(actionsForSelection(nextTurnActions, 'reserve'), [nextTurnActions[1]])
})

test('missing and explicit null coordinates cannot match each other or a selected square', () => {
  assert.equal(samePosition(null, null), false)
  assert.equal(samePosition(undefined, undefined), false)
  assert.equal(samePosition(null, edge), false)
  assert.equal(samePosition(edge, undefined), false)
  assert.equal(samePosition(edge, { row: 2, col: 1 }), false)
  assert.equal(samePosition(edge, { row: 1, col: 0 }), false)
  const incomplete = [
    { actionType: 'rotate', position: null, from: null, to: null, facing: 'North' },
    { actionType: 'move', to: neighbor },
  ]
  assert.deepEqual(actionsForSelection(incomplete, edge), [])
})

test('option filtering leaves the server snapshot and submitted action payloads unchanged', () => {
  const snapshot = JSON.parse(JSON.stringify(actions))
  const before = JSON.stringify(snapshot)
  for (const action of snapshot) {
    for (const value of Object.values(action)) {
      if (value && typeof value === 'object') Object.freeze(value)
    }
    Object.freeze(action)
  }
  Object.freeze(snapshot)

  const entries = actionsForSelection(snapshot, 'reserve')
  const moves = actionsForSelection(snapshot, edge)
  entries.forEach(targetOf)
  moves.forEach(targetOf)

  assert.equal(JSON.stringify(snapshot), before)
  assert.equal(entries[0], snapshot[0])
  assert.equal(moves[0], snapshot[2])
})

test('reserve and board-piece drags distinguish entry pushes from existing-animal movement', () => {
  const placement = dropPiece(actions, 'reserve', { ...edge })
  assert.equal(placement.selection, 'reserve')
  assert.deepEqual(placement.destination, edge)
  assert.equal(placement.action, actions[0])

  const movement = chooseSquare(actions, startTurn(actions), { ...edge })
  assert.deepEqual(movement.selection, edge)
  assert.equal(movement.destination, null)
  assert.equal(movement.action, null)

  assert.equal(dropPiece(actions, edge, neighbor).action, actions[2])
  assert.equal(dropPiece(actions, edge, { row: 2, col: -1 }), null)

  // Click fallback can select an animal directly without clearing a reserve.
  const noEntryAtEdge = actions.filter(action => action !== actions[0])
  const placing = selectSource(noEntryAtEdge, 'reserve')
  assert.deepEqual(chooseSquare(noEntryAtEdge, placing, edge), movement)
})

test('choosing a destination stages the keep-facing move even when a turn is listed first', () => {
  const reordered = [actions[3], actions[2], ...actions.filter(action => action !== actions[2] && action !== actions[3])]
  const selected = chooseSquare(reordered, startTurn(reordered), edge)
  const staged = chooseSquare(reordered, selected, neighbor)

  assert.deepEqual(staged.selection, edge)
  assert.deepEqual(staged.destination, neighbor)
  assert.equal(staged.action, actions[2])
  assert.equal(staged.action.facing, null, 'default move must retain the animal’s current facing')
  assert.equal(selected.action, null, 'staging must leave the previous selection unchanged')
})

test('choosing another destination replaces the old direction and target', () => {
  const alternate = { row: 3, col: 0 }
  const alternateMove = { actionType: 'move', from: edge, to: alternate, position: null, facing: null }
  const available = [...actions, alternateMove]
  const staged = { selection: edge, destination: neighbor, action: actions[3] }
  const changed = chooseSquare(available, staged, alternate)

  assert.deepEqual(changed.selection, edge)
  assert.deepEqual(changed.destination, alternate)
  assert.equal(changed.action, alternateMove)
  assert.equal(staged.action, actions[3])
})

test('choosing a different board or reserve source discards a staged action', () => {
  const staged = { selection: edge, destination: neighbor, action: actions[3] }
  const otherSource = chooseSquare(actions, staged, secondAnimal)
  assert.deepEqual(otherSource, { selection: secondAnimal, destination: null, action: null })

  const placement = selectSource(actions, 'reserve')
  assert.deepEqual(placement, { selection: 'reserve', destination: null, action: null })
  assert.deepEqual(selectSource(actions, edge), { selection: edge, destination: null, action: null })
  assert.equal(staged.action, actions[3])
})

test('Cancel removes the draft while retaining the selected reserve or animal', () => {
  const stagedEntry = dropPiece(actions, 'reserve', edge)
  const cancelledEntry = cancelAction(stagedEntry)
  assert.deepEqual(cancelledEntry, { selection: 'reserve', destination: null, action: null })
  assert.equal(stagedEntry.action, actions[0])
  assert.equal(chooseSquare(actions, cancelledEntry, secondAnimal).action, actions[1])

  const stagedMove = { selection: edge, destination: neighbor, action: actions[3] }
  assert.deepEqual(cancelAction(stagedMove), { selection: edge, destination: null, action: null })
  assert.equal(stagedMove.action, actions[3])
})

test('staging a rotation clears a movement target and retains only a legal rotation', () => {
  const stagedMove = { selection: edge, destination: neighbor, action: actions[2] }
  const rotation = chooseRotation(actions, stagedMove, 'North')
  assert.deepEqual(rotation.selection, edge)
  assert.equal(rotation.destination, null)
  assert.equal(rotation.action, actions[4])
  assert.equal(stagedMove.destination, neighbor)
  assert.equal(chooseRotation(actions, rotation, 'West'), rotation, 'an unavailable direction must not create an action')
  const placing = selectSource(actions, 'reserve')
  assert.equal(chooseRotation(actions, placing, 'North'), placing)
})

test('every fresh turn is neutral so existing animals are directly selectable', () => {
  const oldDraft = dropPiece(actions, 'reserve', edge)
  assert.deepEqual(startTurn(actions), { selection: null, destination: null, action: null })
  assert.deepEqual(startTurn(actions.filter(action => action.actionType !== 'enter')),
    { selection: null, destination: null, action: null })
  assert.deepEqual(startTurn([]), { selection: null, destination: null, action: null })
  const selected = chooseSquare(actions, startTurn(actions), edge)
  assert.deepEqual(selected, { selection: edge, destination: null, action: null })
  assert.equal(chooseSquare(actions, selected, neighbor).action.actionType, 'move')
  assert.equal(oldDraft.action, actions[0])
})

test('staging, changing, rotating and cancelling preserve the server action snapshot', () => {
  const snapshot = structuredClone(actions)
  const before = JSON.stringify(snapshot)
  for (const action of snapshot) {
    for (const value of Object.values(action)) {
      if (value && typeof value === 'object') Object.freeze(value)
    }
    Object.freeze(action)
  }
  Object.freeze(snapshot)

  const selected = Object.freeze(selectSource(snapshot, edge))
  const staged = Object.freeze(chooseSquare(snapshot, selected, neighbor))
  const rotated = Object.freeze(chooseRotation(snapshot, staged, 'North'))
  cancelAction(rotated)
  dropPiece(snapshot, 'reserve', secondAnimal)

  assert.equal(JSON.stringify(snapshot), before)
  assert.equal(staged.action, snapshot[2], 'the eventual submit payload is an unchanged legal server action')
  assert.equal(rotated.action, snapshot[4])
})

test('invalid drops never select the destination animal or create a submit payload', () => {
  for (const target of [edge, secondAnimal, { row: 2, col: -1 }, { row: 5, col: 0 }, { row: 2.5, col: 1 }]) {
    assert.equal(dropPiece(actions, edge, target), null)
  }
  assert.equal(dropPiece(actions, null, neighbor), null)
  assert.equal(dropPiece(actions, { row: -1, col: 0 }, neighbor), null)
  assert.equal(dropPiece([], 'reserve', edge), null)
  assert.equal(dropPiece([], edge, neighbor), null)
  const selected = selectSource(actions, edge)
  assert.equal(chooseSquare(actions, selected, { row: 4, col: 4 }), selected)
})

test('a depleted reserve, opponent animal, or mountain cannot be selected or dragged', () => {
  const noEntries = actions.filter(action => action.actionType !== 'enter')
  assert.deepEqual(selectSource(noEntries, 'reserve'), startTurn())
  assert.equal(dropPiece(noEntries, 'reserve', edge), null)
  for (const source of [null, { row: 3, col: 3 }, { row: 1, col: 2 }]) {
    assert.deepEqual(selectSource(actions, source), startTurn())
    assert.equal(dropPiece(actions, source, neighbor), null)
  }
})

test('drop and click fallback prepare the same entry, move, and push actions', () => {
  const pushTarget = { row: 2, col: 2 }
  const push = { actionType: 'move', from: edge, to: pushTarget, position: null, facing: null }
  const available = [...actions, push]
  for (const [source, target] of [['reserve', edge], [edge, neighbor], [edge, pushTarget]]) {
    const selected = selectSource(available, source)
    assert.deepEqual(dropPiece(available, source, target), chooseSquare(available, selected, target))
    assert.equal(selected.action, null, 'selecting or hovering a source cannot prepare a turn by itself')
  }
})
