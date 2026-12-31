import { describe, expect, it } from 'vitest'
import {
  cellKey,
  edgeKey,
  getCornerEdgeKeys,
  getVertexIncidentEdges,
  sectorKey,
  vertexKey,
} from '../../../ir/keys'
import { createSlitherPuzzle } from '../../../ir/slither'
import {
  SECTOR_MASK_ALL,
  SECTOR_MASK_NOT_0,
  SECTOR_MASK_NOT_1,
  SECTOR_MASK_NOT_2,
  SECTOR_MASK_ONLY_0,
  SECTOR_MASK_ONLY_1,
  SECTOR_MASK_ONLY_2,
} from '../../../ir/types'
import { runNextRule } from '../../engine'
import { slitherRules } from '../rules'
import { getSlitherRule, edgeDiff, solveUntil, setClue } from './testUtils'

describe('slither sector notOne clue-2 propagation rule', () => {
  const propagationRule = getSlitherRule('sector-not-one-clue-two-propagation')

  it('marks target corner edges blank when clue=2, target sector is notOne, and opposite corner has a line', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, 2)
    puzzle.sectors[sectorKey(0, 0, 'nw')].constraintsMask = SECTOR_MASK_NOT_1
    const [seTopOrBottom] = getCornerEdgeKeys(0, 0, 'se')
    puzzle.edges[seTopOrBottom].mark = 'line'

    const result = propagationRule.apply(puzzle)

    expect(result).not.toBeNull()
    const [nwTop, nwLeft] = getCornerEdgeKeys(0, 0, 'nw')
    expect(result?.diffs).toEqual([
      edgeDiff(nwTop, 'blank'),
      edgeDiff(nwLeft, 'blank'),
    ])
    expect(result?.affectedCells).toEqual([cellKey(0, 0)])
    expect(result?.affectedSectors).toEqual([
      sectorKey(0, 0, 'nw'),
      sectorKey(0, 0, 'se'),
    ])
  })

  it('does not apply when clue is not 2', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, 3)
    puzzle.sectors[sectorKey(0, 0, 'nw')].constraintsMask = SECTOR_MASK_NOT_1
    const [seEdge] = getCornerEdgeKeys(0, 0, 'se')
    puzzle.edges[seEdge].mark = 'line'

    const result = propagationRule.apply(puzzle)

    expect(result).toBeNull()
  })

  it('does not apply when opposite corner has no line', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, 2)
    puzzle.sectors[sectorKey(0, 0, 'nw')].constraintsMask = SECTOR_MASK_NOT_1

    const result = propagationRule.apply(puzzle)

    expect(result).toBeNull()
  })
})

describe('slither sector diagonal shared-vertex propagation rule', () => {
  const diagonalSectorRule = getSlitherRule(
    'sector-diagonal-shared-vertex-propagation',
  )

  it.each([
    [SECTOR_MASK_ONLY_1, SECTOR_MASK_ONLY_1],
    [SECTOR_MASK_NOT_1, SECTOR_MASK_NOT_1],
    [SECTOR_MASK_NOT_0, SECTOR_MASK_NOT_2],
  ])('propagates mask %i across a diagonal as %i', (mask, toMask) => {
    const puzzle = createSlitherPuzzle(4, 4)
    const source = sectorKey(2, 2, 'ne')
    const target = sectorKey(1, 3, 'sw')
    puzzle.sectors[source].constraintsMask = mask
    const result = diagonalSectorRule.apply(puzzle)
    expect(result?.diffs).toEqual([
      { kind: 'sector', sectorKey: target, fromMask: SECTOR_MASK_ALL, toMask },
    ])
    expect(result?.affectedSectors).toEqual([source, target])
  })
  it('skips conflicts when intersection would become zero', () => {
    const puzzle = createSlitherPuzzle(4, 4)
    puzzle.sectors[sectorKey(2, 2, 'ne')].constraintsMask = SECTOR_MASK_NOT_0
    puzzle.sectors[sectorKey(1, 3, 'sw')].constraintsMask = SECTOR_MASK_ONLY_2

    const result = diagonalSectorRule.apply(puzzle)

    expect(result).toBeNull()
  })
})

describe('slither vertex candidate edge pruning rule', () => {
  const vertexRule = getSlitherRule('vertex-candidate-edge-pruning')

  it('prunes vertex candidates from known line and blank edges and forces the remaining continuation', () => {
    const puzzle = createSlitherPuzzle(2, 2)
    const [up, down, left, right] = getVertexIncidentEdges(
      1,
      1,
      puzzle.rows,
      puzzle.cols,
    )
    puzzle.edges[up].mark = 'line'
    puzzle.edges[down].mark = 'blank'
    puzzle.edges[left].mark = 'blank'

    const result = vertexRule.apply(puzzle)

    expect(result?.diffs).toContainEqual({
      kind: 'vertex',
      vertexKey: vertexKey(1, 1),
      fromCandidates: puzzle.vertices[vertexKey(1, 1)].candidateEdgeSets,
      toCandidates: [[right, up].sort()],
    })
    expect(result?.diffs).toContainEqual(edgeDiff(right, 'line'))
  })
})

describe('slither clue vertex-candidate combination pruning rule', () => {
  const combinationRule = getSlitherRule(
    'clue-vertex-candidate-combination-pruning',
  )

  it.each([
    [0, SECTOR_MASK_ONLY_0],
    [1, SECTOR_MASK_NOT_2],
    [3, SECTOR_MASK_NOT_0],
  ])('prunes all corners for clue %i to mask %i', (clue, toMask) => {
    const puzzle = createSlitherPuzzle(3, 3)
    setClue(puzzle, 1, 1, clue)
    const result = combinationRule.apply(puzzle)
    for (const corner of ['nw', 'ne', 'sw', 'se'] as const) {
      expect(result?.diffs).toContainEqual({
        kind: 'sector',
        sectorKey: sectorKey(1, 1, corner),
        fromMask: SECTOR_MASK_ALL,
        toMask,
      })
    }
  })
  it('prunes clue-2 boundary corners using the full four-corner candidate check', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    setClue(puzzle, 0, 0, 2)

    const result = combinationRule.apply(puzzle)

    expect(result?.diffs).toEqual(
      expect.arrayContaining([
        {
          kind: 'sector',
          sectorKey: sectorKey(0, 0, 'nw'),
          fromMask: SECTOR_MASK_ALL,
          toMask: SECTOR_MASK_NOT_1,
        },
        {
          kind: 'sector',
          sectorKey: sectorKey(0, 0, 'ne'),
          fromMask: SECTOR_MASK_ALL,
          toMask: SECTOR_MASK_ONLY_1,
        },
        {
          kind: 'sector',
          sectorKey: sectorKey(0, 0, 'sw'),
          fromMask: SECTOR_MASK_ALL,
          toMask: SECTOR_MASK_ONLY_1,
        },
        {
          kind: 'sector',
          sectorKey: sectorKey(0, 0, 'se'),
          fromMask: SECTOR_MASK_ALL,
          toMask: SECTOR_MASK_NOT_1,
        },
      ]),
    )
  })

  it('removes a vertex candidate that is locally legal but unsupported by a neighboring clue', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    setClue(puzzle, 0, 0, 0)
    const [down, right] = getVertexIncidentEdges(0, 0, puzzle.rows, puzzle.cols)

    const result = combinationRule.apply(puzzle)

    expect(result?.diffs).toContainEqual({
      kind: 'vertex',
      vertexKey: vertexKey(0, 0),
      fromCandidates: [[], [down, right].sort()],
      toCandidates: [[]],
    })
  })
})

describe('slither sector constraint edge propagation rule', () => {
  const edgePropagationRule = getSlitherRule(
    'sector-constraint-edge-propagation',
  )

  it.each([
    [SECTOR_MASK_ONLY_2, 'line'],
    [SECTOR_MASK_ONLY_0, 'blank'],
  ] as const)('mask %i forces both edges to %s', (mask, mark) => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.sectors[sectorKey(0, 0, 'nw')].constraintsMask = mask
    const edges = getCornerEdgeKeys(0, 0, 'nw')
    expect(edgePropagationRule.apply(puzzle)?.diffs).toEqual(
      edges.map((edge) => edgeDiff(edge, mark)),
    )
  })
  it.each([
    [SECTOR_MASK_ONLY_1, 'blank', 'line'],
    [SECTOR_MASK_NOT_1, 'line', 'line'],
    [SECTOR_MASK_NOT_1, 'blank', 'blank'],
  ] as const)('mask %i with one %s forces %s', (mask, known, expected) => {
    const puzzle = createSlitherPuzzle(2, 2)
    puzzle.sectors[sectorKey(0, 0, 'nw')].constraintsMask = mask
    const [top, left] = getCornerEdgeKeys(0, 0, 'nw')
    puzzle.edges[top].mark = known
    expect(edgePropagationRule.apply(puzzle)?.diffs).toEqual([
      edgeDiff(left, expected),
    ])
  })

  it('resolves both top corner edges by the step after onlyTwo is inferred', () => {
    const target = sectorKey(0, 1, 'ne')
    const { puzzle, stepNumber } = solveUntil(
      'https://puzz.link/p?slither/10/10/g88b227637bg2067a7bj8c6a223c1adh1cb1bi32di1dc33783',
      80,
      slitherRules,
      (step) =>
        step.diffs.some(
          (d) =>
            d.kind === 'sector' &&
            d.sectorKey === target &&
            d.toMask === SECTOR_MASK_ONLY_2,
        ),
    )
    if (stepNumber === null) throw new Error('Expected onlyTwo inference')
    const { nextPuzzle } = runNextRule(puzzle, slitherRules, stepNumber + 1)
    for (const edge of getCornerEdgeKeys(0, 1, 'ne'))
      expect(nextPuzzle.edges[edge].mark).toBe('line')
  })
})

describe('slither sector clue-1/3 onlyOne opposite edges rule', () => {
  const clueOneThreeRule = getSlitherRule(
    'sector-clue-one-three-intra-cell-propagation',
  )

  it.each([
    [1, 'blank'],
    [3, 'line'],
  ] as const)('clue %i with onlyOne forces opposite edges %s', (clue, mark) => {
    const puzzle = createSlitherPuzzle(2, 2)
    setClue(puzzle, 0, 0, clue)
    const sector = sectorKey(0, 0, 'nw')
    puzzle.sectors[sector].constraintsMask = SECTOR_MASK_ONLY_1
    const result = clueOneThreeRule.apply(puzzle)
    const opposite = getCornerEdgeKeys(0, 0, 'se')
    expect(result?.diffs).toHaveLength(2)
    for (const edge of opposite)
      expect(result?.diffs).toContainEqual(edgeDiff(edge, mark))
    expect(result?.affectedSectors).toContain(sector)
  })
})

describe('slither vertex onlyOne non-sector balance rule', () => {
  const vertexBalanceRule = getSlitherRule('vertex-onlyone-non-sector-balance')

  it('forces the other non-sector edge to line when one non-sector edge is blank', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.sectors[sectorKey(0, 0, 'se')].constraintsMask = SECTOR_MASK_ONLY_1
    const bottom = edgeKey([1, 1], [2, 1])
    const right = edgeKey([1, 1], [1, 2])
    puzzle.edges[bottom].mark = 'blank'

    const result = vertexBalanceRule.apply(puzzle)

    expect(result?.diffs).toEqual([edgeDiff(right, 'line')])
    expect(result?.affectedSectors).toContain(sectorKey(0, 0, 'se'))
  })

  it('forces the other non-sector edge to blank when one non-sector edge is line', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.sectors[sectorKey(0, 0, 'se')].constraintsMask = SECTOR_MASK_ONLY_1
    const bottom = edgeKey([1, 1], [2, 1])
    const right = edgeKey([1, 1], [1, 2])
    puzzle.edges[right].mark = 'line'

    const result = vertexBalanceRule.apply(puzzle)

    expect(result?.diffs).toEqual([edgeDiff(bottom, 'blank')])
  })

  it('forces the single non-sector boundary edge to line when a boundary corner sector is onlyOne', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.sectors[sectorKey(0, 1, 'nw')].constraintsMask = SECTOR_MASK_ONLY_1

    const result = vertexBalanceRule.apply(puzzle)

    expect(result?.diffs).toEqual([edgeDiff(edgeKey([0, 0], [0, 1]), 'line')])
    expect(result?.affectedSectors).toContain(sectorKey(0, 1, 'nw'))
  })

  it('does not force boundary non-sector edge when sector is not onlyOne', () => {
    const puzzle = createSlitherPuzzle(3, 3)
    puzzle.sectors[sectorKey(0, 1, 'nw')].constraintsMask = SECTOR_MASK_NOT_1

    const result = vertexBalanceRule.apply(puzzle)

    expect(result).toBeNull()
  })
})
