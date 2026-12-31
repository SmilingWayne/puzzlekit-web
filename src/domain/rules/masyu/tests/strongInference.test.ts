import { describe, expect, it, vi } from 'vitest'
import { cellKey, lineKey } from '../../../ir/keys'
import { createMasyuPuzzle } from '../../../ir/masyu'
import type { Rule } from '../../types'
import { createBlackPearlStrongInferenceRule } from '../rules/blackPearlStrongInference'
import { createLineComponentEndpointStrongInferenceRule } from '../rules/lineComponentEndpointStrongInference'
import { createWhitePearlStrongInferenceRule } from '../rules/whitePearlStrongInference'
import { addPearl, forceTrialLines, markLine } from './testUtils'

function pearl(color: 'black' | 'white') {
  const puzzle = createMasyuPuzzle(5, 5)
  addPearl(puzzle, 2, 2, color)
  return {
    puzzle,
    trigger: lineKey([1, 2], [2, 2]),
    unrelated: lineKey([4, 3], [4, 4]),
  }
}

function endpoint() {
  const puzzle = createMasyuPuzzle(3, 4)
  markLine(puzzle, lineKey([0, 0], [0, 1]), 'line')
  return {
    puzzle,
    trigger: lineKey([0, 1], [0, 2]),
    unrelated: lineKey([2, 2], [2, 3]),
  }
}

describe.each([
  {
    name: 'black pearl',
    create: createBlackPearlStrongInferenceRule,
    setup: () => pearl('black'),
    branches: 1,
  },
  {
    name: 'white pearl',
    create: createWhitePearlStrongInferenceRule,
    setup: () => pearl('white'),
    branches: 2,
  },
  {
    name: 'line endpoint',
    create: createLineComponentEndpointStrongInferenceRule,
    setup: endpoint,
    branches: 1,
  },
])('Masyu $name strong inference', ({ create, setup, branches }) => {
  it('keeps trial-only progress off the real board', () => {
    const { puzzle, trigger, unrelated } = setup()
    const progress = forceTrialLines(trigger, [unrelated])
    const apply = vi.spyOn(progress, 'apply')
    const result = create(() => [progress], { maxTrialSteps: 1 }).apply(puzzle)
    expect(apply.mock.results.some(({ value }) => value?.diffs.length)).toBe(
      true,
    )
    expect(result).toBeNull()
    expect(puzzle.lines[unrelated].mark).toBe('unknown')
  })

  const budget = { maxCandidates: 1, maxTrialSteps: 13 }
  it('does not retry settled branches at higher budgets', () => {
    const apply = vi.fn(() => null)
    const settled = { id: 'settled', name: 'Settled', apply }
    expect(create(() => [settled], budget).apply(setup().puzzle)).toBeNull()
    expect(apply).toHaveBeenCalledTimes(branches)
  })

  it('resumes budget-limited branches without repeating steps', () => {
    const target = cellKey(2, 3)
    const apply = vi.fn<Rule['apply']>((trial) => {
      const fromFill = trial.cells[target]?.fill ?? null
      return {
        message: 'Keep the trial progressing',
        diffs: [
          {
            kind: 'cell',
            cellKey: target,
            fromFill,
            toFill: fromFill === 'a' ? 'b' : 'a',
          },
        ],
        affectedCells: [target],
      }
    })
    const progress = { id: 'progress', name: 'Progress', apply }
    expect(create(() => [progress], budget).apply(setup().puzzle)).toBeNull()
    expect(apply).toHaveBeenCalledTimes(branches * budget.maxTrialSteps)
  })

  it('returns no conclusion on timeout', () => {
    expect(create(() => [], { maxMs: -1 }).apply(setup().puzzle)).toBeNull()
  })
})
