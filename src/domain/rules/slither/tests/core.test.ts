import { describe, expect, it } from 'vitest'
import { cellKey, edgeKey, getCellEdgeKeys } from '../../../ir/keys'
import { createSlitherPuzzle } from '../../../ir/slither'
import { getSlitherRule, edgeDiff, setClue, getEdgeDiffKeys } from './testUtils'

describe('slither cell clue completion rule', () => {
  const cellCountRule = getSlitherRule('cell-count-completion')

  it('fills remaining unknown edges as blank when clue already has enough lines', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, 1)
    const [top, bottom, left, right] = getCellEdgeKeys(0, 0)
    puzzle.edges[top].mark = 'line'

    const result = cellCountRule.apply(puzzle)

    expect(result?.affectedCells).toEqual([cellKey(0, 0)])
    expect(result?.diffs).toEqual([
      edgeDiff(bottom, 'blank'),
      edgeDiff(left, 'blank'),
      edgeDiff(right, 'blank'),
    ])
  })

  it('fills remaining unknown edges as line when all unknowns are required by clue', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, 3)
    const [top, bottom, left, right] = getCellEdgeKeys(0, 0)
    puzzle.edges[top].mark = 'blank'

    const result = cellCountRule.apply(puzzle)

    expect(result?.affectedCells).toEqual([cellKey(0, 0)])
    expect(result?.diffs).toEqual([
      edgeDiff(bottom, 'line'),
      edgeDiff(left, 'line'),
      edgeDiff(right, 'line'),
    ])
  })
})

describe('slither prevent premature loop rule', () => {
  const antiLoopRule = getSlitherRule('prevent-premature-loop')

  it('allows a final closure unless it would leave a clue unsatisfied', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    const top = edgeKey([0, 0], [0, 1])
    const right = edgeKey([0, 1], [1, 1])
    const bottom = edgeKey([1, 0], [1, 1])
    const closing = edgeKey([0, 0], [1, 0])
    puzzle.edges[top].mark = 'line'
    puzzle.edges[right].mark = 'line'
    puzzle.edges[bottom].mark = 'line'

    expect(antiLoopRule.apply(puzzle)).toBeNull()
    setClue(puzzle, 1, 1, 1)
    const result = antiLoopRule.apply(puzzle)

    expect(result).not.toBeNull()
    expect(getEdgeDiffKeys(result)).toEqual([closing])
    expect(result?.diffs).toEqual([edgeDiff(closing, 'blank')])
  })

  it('marks all loop-closing unknown edges in one application', () => {
    const puzzle = createSlitherPuzzle(3, 3)

    const topLeftTop = edgeKey([0, 0], [0, 1])
    const topLeftRight = edgeKey([0, 1], [1, 1])
    const topLeftBottom = edgeKey([1, 0], [1, 1])
    const topLeftClosing = edgeKey([0, 0], [1, 0])

    const bottomRightTop = edgeKey([2, 2], [2, 3])
    const bottomRightRight = edgeKey([2, 3], [3, 3])
    const bottomRightBottom = edgeKey([3, 2], [3, 3])
    const bottomRightClosing = edgeKey([2, 2], [3, 2])

    puzzle.edges[topLeftTop].mark = 'line'
    puzzle.edges[topLeftRight].mark = 'line'
    puzzle.edges[topLeftBottom].mark = 'line'
    puzzle.edges[bottomRightTop].mark = 'line'
    puzzle.edges[bottomRightRight].mark = 'line'
    puzzle.edges[bottomRightBottom].mark = 'line'

    const result = antiLoopRule.apply(puzzle)

    expect(result).not.toBeNull()
    expect(getEdgeDiffKeys(result)).toEqual([
      topLeftClosing,
      bottomRightClosing,
    ])
    expect(
      result?.diffs.every(
        (d) => d.kind === 'edge' && d.from === 'unknown' && d.to === 'blank',
      ),
    ).toBe(true)
  })

  it('does not apply when unknown edges do not close a loop', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.edges[edgeKey([0, 0], [0, 1])].mark = 'line'
    puzzle.edges[edgeKey([1, 1], [2, 1])].mark = 'line'

    const result = antiLoopRule.apply(puzzle)

    expect(result).toBeNull()
  })
})
