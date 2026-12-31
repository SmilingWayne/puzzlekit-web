import { describe, expect, it } from 'vitest'
import { cellKey, edgeKey, sectorKey } from '../../../ir/keys'
import { createSlitherPuzzle } from '../../../ir/slither'
import {
  SECTOR_MASK_ALL,
  SECTOR_MASK_NOT_1,
  SECTOR_MASK_ONLY_0,
  SECTOR_MASK_ONLY_1,
  SECTOR_MASK_ONLY_2,
} from '../../../ir/types'
import { getSlitherRule, edgeDiff, cellDiff, setClue } from './testUtils'

describe('slither color-edge propagation rule', () => {
  const colorRule = getSlitherRule('color-edge-propagation')

  it.each([
    ['green', 'blank'],
    ['yellow', 'line'],
  ] as const)('green next to %s marks the shared edge %s', (neighbor, mark) => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 0)] = { fill: 'green' }
    puzzle.cells[cellKey(0, 1)] = { fill: neighbor }
    const between = edgeKey([0, 1], [1, 1])

    const result = colorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(edgeDiff(between, mark))
  })

  it('marks top boundary edge line when the boundary cell is green', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }
    const top = edgeKey([0, 1], [0, 2])

    const result = colorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(edgeDiff(top, 'line'))
  })

  it('marks both outer boundary edges line when a corner cell is green', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 0)] = { fill: 'green' }
    const top = edgeKey([0, 0], [0, 1])
    const left = edgeKey([0, 0], [1, 0])

    const result = colorRule.apply(puzzle)

    expect(result?.diffs).toEqual(
      expect.arrayContaining([edgeDiff(top, 'line'), edgeDiff(left, 'line')]),
    )
  })

  it('marks boundary edges blank when the boundary cell is yellow', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 0)] = { fill: 'yellow' }
    const top = edgeKey([0, 0], [0, 1])
    const left = edgeKey([0, 0], [1, 0])

    const result = colorRule.apply(puzzle)

    expect(result?.diffs).toEqual(
      expect.arrayContaining([edgeDiff(top, 'blank'), edgeDiff(left, 'blank')]),
    )
  })

  it('does not emit a phantom cell diff across an already decided boundary edge', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    const top = edgeKey([0, 0], [0, 1])
    puzzle.edges[top].mark = 'line'
    puzzle.cells[cellKey(0, 0)] = { fill: 'green' }

    const result = colorRule.apply(puzzle)

    expect(
      result?.diffs.some(
        (diff) => diff.kind === 'cell' && diff.cellKey === undefined,
      ),
    ).not.toBe(true)
  })

  it.each([
    ['line', 'green'],
    ['blank', 'yellow'],
  ] as const)('across a %s edge from %s, infers yellow', (mark, fill) => {
    const puzzle = createSlitherPuzzle(2, 2)
    const between = edgeKey([0, 1], [1, 1])
    puzzle.edges[between].mark = mark
    puzzle.cells[cellKey(0, 0)] = { fill }

    const result = colorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(0, 1, 'yellow'))
  })
})

describe('slither color outside seeding rule', () => {
  const outsideRule = getSlitherRule('color-outside-seeding')

  it.each([
    ['blank', 'yellow'],
    ['line', 'green'],
  ] as const)('a %s boundary edge seeds %s', (mark, fill) => {
    const puzzle = createSlitherPuzzle(2, 2)
    const topLeftTop = edgeKey([0, 0], [0, 1])
    puzzle.edges[topLeftTop].mark = mark

    const result = outsideRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(0, 0, fill))
  })

  it('colors a whole boundary-anchored parity component in one application', () => {
    const puzzle = createSlitherPuzzle(2, 3)
    puzzle.edges[edgeKey([0, 0], [0, 1])].mark = 'blank'
    puzzle.edges[edgeKey([0, 1], [1, 1])].mark = 'line'
    puzzle.edges[edgeKey([0, 2], [1, 2])].mark = 'blank'

    const result = outsideRule.apply(puzzle)

    expect(result?.diffs).toEqual(
      expect.arrayContaining([
        cellDiff(0, 0, 'yellow'),
        cellDiff(0, 1, 'green'),
        cellDiff(0, 2, 'green'),
      ]),
    )
  })

  it('does not color an unanchored parity component', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.edges[edgeKey([0, 1], [1, 1])].mark = 'line'

    const result = outsideRule.apply(puzzle)

    expect(result).toBeNull()
  })

  it('uses an existing colored cell as a parity component anchor', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 0)] = { fill: 'green' }
    puzzle.edges[edgeKey([0, 1], [1, 1])].mark = 'line'

    const result = outsideRule.apply(puzzle)

    expect(result?.diffs).toEqual([cellDiff(0, 1, 'yellow')])
  })

  it('does not color a component with conflicting anchors', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.edges[edgeKey([0, 0], [0, 1])].mark = 'blank'
    puzzle.edges[edgeKey([0, 0], [1, 0])].mark = 'line'

    const result = outsideRule.apply(puzzle)

    expect(result).toBeNull()
  })

  it('colors multiple anchored components independently', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.edges[edgeKey([0, 0], [0, 1])].mark = 'blank'
    puzzle.edges[edgeKey([2, 1], [2, 2])].mark = 'line'

    const result = outsideRule.apply(puzzle)

    expect(result?.diffs).toEqual(
      expect.arrayContaining([
        cellDiff(0, 0, 'yellow'),
        cellDiff(1, 1, 'green'),
      ]),
    )
  })
})

describe('slither color clue propagation rule', () => {
  const clueColorRule = getSlitherRule('color-clue-propagation')

  it('colors numbered cell green when clue is less than innercnt', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    setClue(puzzle, 1, 1, 1)
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(1, 0)] = { fill: 'green' }

    const result = clueColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(1, 1, 'green'))
  })

  it('propagates yellow neighbors when yellow numbered cell has clue equal to innercnt', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    setClue(puzzle, 1, 1, 1)
    puzzle.cells[cellKey(1, 1)] = {
      ...puzzle.cells[cellKey(1, 1)],
      fill: 'yellow',
    }
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }

    const result = clueColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(2, 1, 'yellow'))
    expect(result?.diffs).toContainEqual(cellDiff(1, 0, 'yellow'))
    expect(result?.diffs).toContainEqual(cellDiff(1, 2, 'yellow'))
  })

  it.each([
    ['green', 'yellow'],
    ['yellow', 'green'],
  ] as const)(
    'two %s neighbors of an uncolored 2 force the others %s',
    (fill, other) => {
      const puzzle = createSlitherPuzzle(3, 3)
      setClue(puzzle, 1, 1, 2)
      puzzle.cells[cellKey(0, 1)] = { fill }
      puzzle.cells[cellKey(1, 0)] = { fill }

      const result = clueColorRule.apply(puzzle)

      expect(result?.diffs).toContainEqual(cellDiff(2, 1, other))
      expect(result?.diffs).toContainEqual(cellDiff(1, 2, other))
    },
  )

  it('counts out-of-bounds directions as yellow when propagating from a corner clue 2', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, 2)

    const result = clueColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(1, 0, 'green'))
    expect(result?.diffs).toContainEqual(cellDiff(0, 1, 'green'))
  })

  it('counts out-of-bounds directions as yellow when coloring a corner numbered cell', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, 1)
    puzzle.cells[cellKey(1, 0)] = { fill: 'yellow' }
    puzzle.cells[cellKey(0, 1)] = { fill: 'yellow' }

    const result = clueColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(0, 0, 'green'))
  })
})

describe('slither color orthogonal consensus propagation rule', () => {
  const orthogonalColorRule = getSlitherRule(
    'color-orthogonal-consensus-propagation',
  )

  it.each(['green', 'yellow'] as const)(
    'four %s neighbors force the same center color',
    (fill) => {
      const puzzle = createSlitherPuzzle(3, 3)
      puzzle.cells[cellKey(0, 1)] = { fill }
      puzzle.cells[cellKey(2, 1)] = { fill }
      puzzle.cells[cellKey(1, 0)] = { fill }
      puzzle.cells[cellKey(1, 2)] = { fill }

      const result = orthogonalColorRule.apply(puzzle)

      expect(result?.diffs).toContainEqual(cellDiff(1, 1, fill))
    },
  )

  it('treats out-of-bounds orthogonals as yellow for boundary inference', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 1)] = { fill: 'yellow' }
    puzzle.cells[cellKey(1, 0)] = { fill: 'yellow' }

    const result = orthogonalColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(0, 0, 'yellow'))
  })

  it('does not apply when an in-bounds orthogonal neighbor is unknown', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(2, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(1, 0)] = { fill: 'green' }

    const result = orthogonalColorRule.apply(puzzle)

    expect(result).toBeNull()
  })

  it('does not apply when orthogonal neighbors are mixed colors', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(2, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(1, 0)] = { fill: 'green' }
    puzzle.cells[cellKey(1, 2)] = { fill: 'yellow' }

    const result = orthogonalColorRule.apply(puzzle)

    expect(result).toBeNull()
  })

  it('does not overwrite an already colored cell', () => {
    const puzzle = createSlitherPuzzle(1, 1)
    puzzle.cells[cellKey(0, 0)] = { fill: 'green' }

    const result = orthogonalColorRule.apply(puzzle)

    expect(result).toBeNull()
  })
})

describe('slither color sector-mask propagation rule', () => {
  const sectorColorRule = getSlitherRule('color-sector-mask-propagation')

  it.each([
    [SECTOR_MASK_NOT_1, 'green', 'green'],
    [SECTOR_MASK_ONLY_1, 'green', 'yellow'],
    [SECTOR_MASK_ONLY_0, 'yellow', 'yellow'],
    [SECTOR_MASK_ONLY_2, 'green', 'green'],
  ] as const)('sector mask %i propagates %s to %s', (mask, fill, expected) => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.sectors[sectorKey(1, 1, 'se')].constraintsMask = mask
    puzzle.cells[cellKey(1, 2)] = { fill }

    const result = sectorColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(2, 1, expected))
  })

  it('treats out-of-bounds adjacent cell as yellow at boundary', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.sectors[sectorKey(0, 0, 'ne')].constraintsMask = SECTOR_MASK_ONLY_1

    const result = sectorColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual(cellDiff(0, 1, 'green'))
  })

  it('infers onlyOne sectors from different diagonal-adjacent colors', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(1, 0)] = { fill: 'yellow' }

    const result = sectorColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(0, 0, 'se'),
      fromMask: SECTOR_MASK_ALL,
      toMask: SECTOR_MASK_ONLY_1,
    })
    expect(result?.diffs).toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(1, 1, 'nw'),
      fromMask: SECTOR_MASK_ALL,
      toMask: SECTOR_MASK_ONLY_1,
    })
  })

  it('infers notOne sectors from same diagonal-adjacent colors', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(1, 0)] = { fill: 'green' }

    const result = sectorColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(0, 0, 'se'),
      fromMask: SECTOR_MASK_ALL,
      toMask: SECTOR_MASK_NOT_1,
    })
    expect(result?.diffs).toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(1, 1, 'nw'),
      fromMask: SECTOR_MASK_ALL,
      toMask: SECTOR_MASK_NOT_1,
    })
  })

  it('uses out-of-bounds yellow for color-to-sector propagation at the boundary', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }

    const result = sectorColorRule.apply(puzzle)

    expect(result?.diffs).toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(0, 0, 'ne'),
      fromMask: SECTOR_MASK_ALL,
      toMask: SECTOR_MASK_ONLY_1,
    })
    expect(result?.diffs).not.toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(-1, 1, 'sw'),
      fromMask: SECTOR_MASK_ALL,
      toMask: SECTOR_MASK_ONLY_1,
    })
  })

  it('does not emit redundant or invalid color-to-sector updates for the target sectors', () => {
    const compatiblePuzzle = createSlitherPuzzle(3, 3)
    compatiblePuzzle.sectors[sectorKey(1, 1, 'se')].constraintsMask =
      SECTOR_MASK_ONLY_1
    compatiblePuzzle.sectors[sectorKey(2, 2, 'nw')].constraintsMask =
      SECTOR_MASK_ONLY_1
    compatiblePuzzle.cells[cellKey(1, 2)] = { fill: 'green' }
    compatiblePuzzle.cells[cellKey(2, 1)] = { fill: 'yellow' }

    const compatibleResult = sectorColorRule.apply(compatiblePuzzle)

    expect(compatibleResult?.diffs).not.toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(1, 1, 'se'),
      fromMask: SECTOR_MASK_ONLY_1,
      toMask: SECTOR_MASK_ONLY_1,
    })
    expect(compatibleResult?.diffs).not.toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(2, 2, 'nw'),
      fromMask: SECTOR_MASK_ONLY_1,
      toMask: SECTOR_MASK_ONLY_1,
    })

    const invalidPuzzle = createSlitherPuzzle(3, 3)
    invalidPuzzle.sectors[sectorKey(1, 1, 'se')].constraintsMask =
      SECTOR_MASK_NOT_1
    invalidPuzzle.sectors[sectorKey(2, 2, 'nw')].constraintsMask =
      SECTOR_MASK_NOT_1
    invalidPuzzle.cells[cellKey(1, 2)] = { fill: 'green' }
    invalidPuzzle.cells[cellKey(2, 1)] = { fill: 'yellow' }

    const invalidResult = sectorColorRule.apply(invalidPuzzle)

    expect(invalidResult?.diffs).not.toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(1, 1, 'se'),
      fromMask: SECTOR_MASK_NOT_1,
      toMask: SECTOR_MASK_ONLY_1,
    })
    expect(invalidResult?.diffs).not.toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(2, 2, 'nw'),
      fromMask: SECTOR_MASK_NOT_1,
      toMask: SECTOR_MASK_ONLY_1,
    })
  })

  it('does not apply when both adjacent cells are unknown and in bounds', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.sectors[sectorKey(1, 1, 'se')].constraintsMask = SECTOR_MASK_NOT_1

    const result = sectorColorRule.apply(puzzle)

    expect(result).toBeNull()
  })

  it('skips conflicting color-to-sector inference without reporting an invalid mask', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.sectors[sectorKey(0, 0, 'se')].constraintsMask = SECTOR_MASK_ONLY_1
    puzzle.sectors[sectorKey(1, 1, 'nw')].constraintsMask = SECTOR_MASK_ONLY_1
    puzzle.cells[cellKey(0, 1)] = { fill: 'green' }
    puzzle.cells[cellKey(1, 0)] = { fill: 'green' }

    const result = sectorColorRule.apply(puzzle)

    expect(result?.diffs).not.toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(0, 0, 'se'),
      fromMask: SECTOR_MASK_ONLY_1,
      toMask: SECTOR_MASK_NOT_1,
    })
    expect(result?.diffs).not.toContainEqual({
      kind: 'sector',
      sectorKey: sectorKey(1, 1, 'nw'),
      fromMask: SECTOR_MASK_ONLY_1,
      toMask: SECTOR_MASK_NOT_1,
    })
  })
})
