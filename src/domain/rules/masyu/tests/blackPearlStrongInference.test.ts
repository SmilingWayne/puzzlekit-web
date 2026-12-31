import { describe, expect, it } from 'vitest'
import { cellKey, lineKey } from '../../../ir/keys'
import { createMasyuPuzzle } from '../../../ir/masyu'
import { createBlackPearlStrongInferenceRule } from '../rules/blackPearlStrongInference'
import {
  forceTrialLines,
  markLine,
  addPearl,
  expectLineDiffs,
} from './testUtils'

describe('Masyu black pearl strong inference', () => {
  it('crosses out a black pearl exit whose two-step assumption causes a degree contradiction', () => {
    const puzzle = createMasyuPuzzle(5, 5)
    addPearl(puzzle, 2, 2, 'black')
    markLine(puzzle, lineKey([1, 1], [1, 2]), 'line')
    markLine(puzzle, lineKey([1, 2], [1, 3]), 'line')
    const north = lineKey([1, 2], [2, 2])

    const result = createBlackPearlStrongInferenceRule(() => []).apply(puzzle)

    expectLineDiffs(result?.diffs, { [north]: 'blank' })
    expect(result?.affectedCells).toEqual([cellKey(2, 2)])
    expect(result?.affectedLines).toEqual([north])
    expect(result?.message).toContain('cell-degree contradiction')
    expect(result?.inferenceDetails).toMatchObject({
      kind: 'masyu-strong',
      defaultBranchId: 'assumption',
      branches: [
        {
          role: 'trial',
          status: 'contradiction',
          contradiction: { kind: 'cell-degree', cells: [cellKey(1, 2)] },
        },
        {
          role: 'forced-conclusion',
          status: 'forced',
          initialDiffs: result?.diffs,
        },
      ],
    })
  })

  it('uses deterministic downstream rules to find a contradiction', () => {
    const puzzle = createMasyuPuzzle(5, 5)
    addPearl(puzzle, 2, 2, 'black')
    const north = lineKey([1, 2], [2, 2])
    const westOfNeighbor = lineKey([1, 1], [1, 2])
    const eastOfNeighbor = lineKey([1, 2], [1, 3])
    const downstreamRule = forceTrialLines(north, [
      westOfNeighbor,
      eastOfNeighbor,
    ])

    const result = createBlackPearlStrongInferenceRule(() => [
      downstreamRule,
    ]).apply(puzzle)

    expectLineDiffs(result?.diffs, { [north]: 'blank' })
    expect(result?.message).toContain('after 1 step')
    expect(result?.inferenceDetails?.branches[0].traceSteps).toMatchObject([
      {
        ruleId: downstreamRule.id,
        affectedLines: [westOfNeighbor, eastOfNeighbor],
      },
    ])
  })

  it('does not overwrite an already decided first exit segment', () => {
    const puzzle = createMasyuPuzzle(5, 5)
    addPearl(puzzle, 2, 2, 'black')
    const north = lineKey([1, 2], [2, 2])
    markLine(puzzle, north, 'line')
    markLine(puzzle, lineKey([1, 1], [1, 2]), 'line')
    markLine(puzzle, lineKey([1, 2], [1, 3]), 'line')

    const result = createBlackPearlStrongInferenceRule(() => []).apply(puzzle)

    expect(result?.diffs).not.toContainEqual({
      kind: 'line',
      lineKey: north,
      from: 'line',
      to: 'blank',
    })
    expect(puzzle.lines[north]?.mark).toBe('line')
  })
})
