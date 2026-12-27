import { describe, expect, it } from 'vitest'
import { lineKey, tileKey } from '../../../ir/keys'
import { createMasyuPuzzle } from '../../../ir/masyu'
import { runNextRule } from '../../engine'
import { deterministicMasyuRules } from '../rules'
import { createMasyuCutParityRule } from '../rules/cutParity'
import { expectLineDiffs, markLine } from './testUtils'

const opening = lineKey([7, 6], [8, 6])
const rule = createMasyuCutParityRule()

// A 4x4 interior region. No path of decided segments reaches the exterior.
const makeRegion = (count: number) => {
  const puzzle = createMasyuPuzzle(12, 12)
  for (let i = 4; i <= 7; i++) {
    markLine(puzzle, lineKey([3, i], [4, i]), i === 5 ? 'line' : 'blank')
    markLine(puzzle, lineKey([i, 3], [i, 4]), i === 5 ? 'line' : 'blank')
    markLine(puzzle, lineKey([i, 7], [i, 8]), i === 6 && count === 3 ? 'line' : 'blank')
    if (i !== 6) markLine(puzzle, lineKey([7, i], [8, i]), 'blank')
  }
  return puzzle
}

describe('Masyu cut parity', () => {
  it.each([[2, 'blank'], [3, 'line']] as const)(
    'counts %i crossings and decides the last opening as %s',
    (count, mark) => {
      const puzzle = makeRegion(count)
      const result = rule.apply(puzzle)
      expectLineDiffs(result?.diffs, { [opening]: mark })
      expect(result?.message).toContain(`${count} known crossing`)
      expect(result?.affectedTiles).toHaveLength(16)
      expect(result?.affectedLines).toHaveLength(count + 1)
      expect(puzzle.lines[opening].mark).toBe('unknown')
      const { nextPuzzle } = runNextRule(puzzle, deterministicMasyuRules, 1)
      const { step, nextPuzzle: solved } = runNextRule(nextPuzzle, deterministicMasyuRules, 2)
      expect(step?.ruleId).toBe(rule.id)
      expect(solved.lines[opening].mark).toBe(mark)
      expect(rule.apply(solved)).toBeNull()
    },
  )

  it('handles a horizontal opening with no known crossings', () => {
    const puzzle = createMasyuPuzzle(5, 5)
    markLine(puzzle, lineKey([2, 1], [2, 2]), 'blank')
    markLine(puzzle, lineKey([1, 2], [2, 2]), 'blank')
    markLine(puzzle, lineKey([2, 2], [3, 2]), 'blank')
    const result = rule.apply(puzzle)
    expectLineDiffs(result?.diffs, { [lineKey([2, 2], [2, 3])]: 'blank' })
    expect(result?.message).toContain('0 known crossings')
  })

  it('leaves two openings undecided', () => {
    const puzzle = makeRegion(3)
    markLine(puzzle, lineKey([4, 3], [4, 4]), 'unknown')
    expect(rule.apply(puzzle)).toBeNull()
  })

  it('leaves anchored regions to color propagation', () => {
    const puzzle = makeRegion(2)
    puzzle.tiles[tileKey(4, 4)].fill = 'yellow'
    expect(rule.apply(puzzle)).toBeNull()
  })

  it('skips contradictory parity components', () => {
    const puzzle = makeRegion(3)
    // Add a second path between tiles (4,4) and (4,5) with opposite parity.
    markLine(puzzle, lineKey([3, 3], [3, 4]), 'blank')
    markLine(puzzle, lineKey([2, 4], [3, 4]), 'line')
    markLine(puzzle, lineKey([3, 4], [3, 5]), 'blank')
    expect(rule.apply(puzzle)).toBeNull()
  })
})
