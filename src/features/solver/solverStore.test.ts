import { beforeEach, describe, expect, it } from 'vitest'
import { cellKey, edgeKey, lineKey, tileKey } from '../../domain/ir/keys'
import {
  addPearl,
  fillAllTiles,
  markRectLoop,
} from '../../domain/rules/masyu/tests/testUtils'
import { createMasyuPuzzle } from '../../domain/ir/masyu'
import {
  buildTraceStatsView,
  rebuildTraceStatsCache,
} from '../../domain/difficulty/traceStats'
import { semanticEquals } from '../../domain/ir/normalize'
import { createSlitherPuzzle } from '../../domain/ir/slither'
import type { PuzzleIR } from '../../domain/ir/types'
import { createMasyuCutParityRule } from '../../domain/rules/masyu/rules/cutParity'
import { buildPuzzleFromSteps, runNextRule } from '../../domain/rules/engine'
import {
  DEFAULT_MASYU_SAMPLE_URL,
  REPLAY_CHECKPOINT_INTERVAL,
  sumRuleStepDurationMs,
  useSolverStore,
  type TerminalSolveReport,
} from './solverStore'
import type { RuleStep } from '../../domain/rules/types'

const SAMPLE_URL = 'https://puzz.link/p?slither/3/3/g0h'

const createSolvedLoopPuzzle = () => {
  const puzzle = createSlitherPuzzle(1, 1)
  for (const edge of Object.values(puzzle.edges)) edge.mark = 'line'
  return puzzle
}

const createSolvedMasyuLoopPuzzle = () => {
  const puzzle = createMasyuPuzzle(4, 4)
  markRectLoop(puzzle, 0, 0, 3, 3)
  addPearl(puzzle, 0, 0, 'black')
  addPearl(puzzle, 0, 1, 'white')
  return puzzle
}

const makeEdgeSteps = (puzzle: PuzzleIR, count: number): RuleStep[] =>
  Object.keys(puzzle.edges)
    .slice(0, count)
    .map((edge, index) => ({
      id: `step-${index + 1}`,
      ruleId: `test-rule-${index % 3}`,
      ruleName: `Test Rule ${index % 3}`,
      message: `step ${index + 1}`,
      diffs: [
        {
          kind: 'edge' as const,
          edgeKey: edge,
          from: 'unknown' as const,
          to: index % 2 === 0 ? ('line' as const) : ('blank' as const),
        },
      ],
      affectedCells: [],
      affectedEdges: [edge],
      affectedSectors: [],
      timestamp: Date.now() + index,
      durationMs: 1,
    }))

const mockTerminalReport: TerminalSolveReport = {
  status: 'stalled',
  stepCount: 0,
  totalDurationMs: 0,
  reasons: ['No line edges have been drawn.'],
  stats: {
    totalUnits: 4,
    lineUnits: 0,
    blankUnits: 0,
    unknownUnits: 4,
    decidedUnits: 0,
    decidedRatio: 0,
    unitLabel: 'Edges',
    totalEdges: 4,
    lineEdges: 0,
    blankEdges: 0,
    unknownEdges: 4,
    decidedEdges: 0,
    decidedEdgeRatio: 0,
  },
}

describe('solver timeline behavior', () => {
  beforeEach(() => {
    useSolverStore.getState().importFromUrl(SAMPLE_URL, 'slitherlink')
  })

  it('retains future steps after previous step and re-next', () => {
    const store = useSolverStore.getState()
    store.nextStep()
    expect(useSolverStore.getState().steps.length).toBe(1)
    expect(useSolverStore.getState().traceStatsCache.points).toHaveLength(2)
    expect(useSolverStore.getState().pointer).toBe(1)

    store.prevStep()
    expect(useSolverStore.getState().pointer).toBe(0)
    expect(useSolverStore.getState().steps.length).toBe(1)

    store.nextStep()
    expect(useSolverStore.getState().pointer).toBe(1)
    expect(useSolverStore.getState().steps.length).toBe(1)
    expect(useSolverStore.getState().traceStatsCache.points).toHaveLength(2)
  })

  it('reuses all 100 records when stepping forward from 20 or zero', () => {
    const puzzle = createSlitherPuzzle(10, 10)
    const steps = makeEdgeSteps(puzzle, 100)
    const traceStatsCache = rebuildTraceStatsCache(puzzle, steps)
    const store = useSolverStore.getState()
    store.loadPuzzle(puzzle)
    useSolverStore.setState({ steps, traceStatsCache })
    for (const start of [20, 0]) {
      store.goToStep(start)
      store.nextStep()
      const current = useSolverStore.getState()
      expect(current.steps).toBe(steps)
      expect(current.traceStatsCache).toBe(traceStatsCache)
      expect(current.pointer).toBe(start + 1)
      expect(
        semanticEquals(
          current.currentPuzzle,
          buildPuzzleFromSteps(puzzle, steps, start + 1),
        ),
      ).toBe(true)
    }
  })

  it('keeps prevStep state consistent with replayed prefix state', () => {
    const store = useSolverStore.getState()
    store.nextStep()
    store.nextStep()
    const stateBeforePrev = useSolverStore.getState()
    expect(stateBeforePrev.pointer).toBeGreaterThan(0)

    store.prevStep()
    const stateAfterPrev = useSolverStore.getState()
    const replayed = buildPuzzleFromSteps(
      stateAfterPrev.initialPuzzle,
      stateAfterPrev.steps,
      stateAfterPrev.pointer,
    )

    expect(semanticEquals(stateAfterPrev.currentPuzzle, replayed)).toBe(true)
  })

  it('goToStep jumps to a replayed prefix and restores matching highlights', () => {
    const initialPuzzle = createSlitherPuzzle(1, 2)
    const firstEdge = edgeKey([0, 0], [0, 1])
    const secondEdge = edgeKey([0, 1], [0, 2])
    const steps: RuleStep[] = [
      {
        id: 'step-1',
        ruleId: 'test-rule-a',
        ruleName: 'Test Rule A',
        message: 'first',
        diffs: [
          { kind: 'edge', edgeKey: firstEdge, from: 'unknown', to: 'line' },
        ],
        affectedCells: [cellKey(0, 0)],
        affectedEdges: [firstEdge],
        affectedSectors: [],
        timestamp: Date.now(),
        durationMs: 1,
      },
      {
        id: 'step-2',
        ruleId: 'test-rule-b',
        ruleName: 'Test Rule B',
        message: 'second',
        diffs: [
          { kind: 'edge', edgeKey: secondEdge, from: 'unknown', to: 'blank' },
        ],
        affectedCells: [cellKey(0, 1)],
        affectedEdges: [secondEdge],
        affectedSectors: [],
        timestamp: Date.now(),
        durationMs: 1,
      },
    ]
    useSolverStore.setState((state) => ({
      ...state,
      initialPuzzle,
      currentPuzzle: buildPuzzleFromSteps(initialPuzzle, steps, 2),
      steps,
      traceStatsCache: rebuildTraceStatsCache(initialPuzzle, steps),
      pointer: 2,
      highlightedCells: steps[1].affectedCells,
      highlightedColorCells: [],
      highlightedEdges: steps[1].affectedEdges,
      terminalReport: mockTerminalReport,
      isRunning: false,
    }))

    useSolverStore.getState().goToStep(1)
    const after = useSolverStore.getState()

    expect(after.pointer).toBe(1)
    expect(
      semanticEquals(
        after.currentPuzzle,
        buildPuzzleFromSteps(initialPuzzle, steps, 1),
      ),
    ).toBe(true)
    expect(after.highlightedCells).toEqual([cellKey(0, 0)])
    expect(after.highlightedEdges).toEqual([firstEdge])
    expect(after.terminalReport).toBe(mockTerminalReport)
  })

  it('goToStep clamps out-of-range targets and clears highlights at step zero', () => {
    const initialPuzzle = createSlitherPuzzle(1, 1)
    const topEdge = edgeKey([0, 0], [0, 1])
    const steps: RuleStep[] = [
      {
        id: 'step-1',
        ruleId: 'test-rule',
        ruleName: 'Test Rule',
        message: 'test',
        diffs: [
          { kind: 'edge', edgeKey: topEdge, from: 'unknown', to: 'line' },
        ],
        affectedCells: [cellKey(0, 0)],
        affectedEdges: [topEdge],
        affectedSectors: [],
        timestamp: Date.now(),
        durationMs: 1,
      },
    ]
    useSolverStore.setState((state) => ({
      ...state,
      initialPuzzle,
      currentPuzzle: buildPuzzleFromSteps(initialPuzzle, steps, 1),
      steps,
      traceStatsCache: rebuildTraceStatsCache(initialPuzzle, steps),
      pointer: 1,
      highlightedCells: steps[0].affectedCells,
      highlightedColorCells: [],
      highlightedEdges: steps[0].affectedEdges,
      isRunning: false,
    }))

    useSolverStore.getState().goToStep(-10)
    expect(useSolverStore.getState().pointer).toBe(0)
    expect(useSolverStore.getState().highlightedCells).toEqual([])
    expect(useSolverStore.getState().highlightedColorCells).toEqual([])
    expect(useSolverStore.getState().highlightedEdges).toEqual([])
    expect(
      semanticEquals(useSolverStore.getState().currentPuzzle, initialPuzzle),
    ).toBe(true)

    useSolverStore.getState().goToStep(99)
    expect(useSolverStore.getState().pointer).toBe(steps.length)
    expect(useSolverStore.getState().highlightedEdges).toEqual([topEdge])
  })

  it('goToStep does not move while solve is running', () => {
    useSolverStore.setState((state) => ({
      ...state,
      isRunning: true,
      pointer: 0,
    }))

    useSolverStore.getState().goToStep(1)

    expect(useSolverStore.getState().pointer).toBe(0)
    useSolverStore.setState((state) => ({ ...state, isRunning: false }))
  })

  it('keeps trace stats cache when moving through existing replay states', () => {
    const initialPuzzle = createSlitherPuzzle(1, 1)
    const topEdge = edgeKey([0, 0], [0, 1])
    const step: RuleStep = {
      id: 'step-1',
      ruleId: 'test-rule',
      ruleName: 'Test Rule',
      message: 'test',
      diffs: [{ kind: 'edge', edgeKey: topEdge, from: 'unknown', to: 'line' }],
      affectedCells: [cellKey(0, 0)],
      affectedEdges: [topEdge],
      affectedSectors: [],
      timestamp: Date.now(),
      durationMs: 2,
    }
    useSolverStore.setState((state) => ({
      ...state,
      initialPuzzle,
      currentPuzzle: buildPuzzleFromSteps(initialPuzzle, [step], 1),
      steps: [step],
      traceStatsCache: rebuildTraceStatsCache(initialPuzzle, [step]),
      pointer: 1,
      isRunning: false,
    }))

    useSolverStore.getState().goToStep(0)

    expect(useSolverStore.getState().traceStatsCache.points).toHaveLength(2)
    expect(
      buildTraceStatsView(useSolverStore.getState().traceStatsCache, 0).current
        .coverageRatios.edge,
    ).toBe(0)

    useSolverStore.getState().goToStep(1)

    expect(
      buildTraceStatsView(useSolverStore.getState().traceStatsCache, 1).current
        .coverageRatios.edge,
    ).toBe(0.25)
  })

  it('jumps across a large replay trace and matches a full rebuild', () => {
    const initialPuzzle = createSlitherPuzzle(1, REPLAY_CHECKPOINT_INTERVAL * 3)
    const steps = makeEdgeSteps(
      initialPuzzle,
      REPLAY_CHECKPOINT_INTERVAL * 2 + 7,
    )
    useSolverStore.setState((state) => ({
      ...state,
      initialPuzzle,
      currentPuzzle: buildPuzzleFromSteps(initialPuzzle, steps, steps.length),
      steps,
      traceStatsCache: rebuildTraceStatsCache(initialPuzzle, steps),
      pointer: steps.length,
      highlightedCells: [],
      highlightedColorCells: [],
      highlightedEdges: [],
      terminalReport: mockTerminalReport,
      isRunning: false,
    }))

    useSolverStore.getState().goToStep(REPLAY_CHECKPOINT_INTERVAL + 3)
    const middle = useSolverStore.getState()
    expect(
      semanticEquals(
        middle.currentPuzzle,
        buildPuzzleFromSteps(initialPuzzle, steps, middle.pointer),
      ),
    ).toBe(true)
    expect(middle.pointer).toBe(REPLAY_CHECKPOINT_INTERVAL + 3)
    expect(middle.terminalReport).toBe(mockTerminalReport)

    useSolverStore.getState().goToStep(steps.length)
    const end = useSolverStore.getState()
    expect(
      semanticEquals(
        end.currentPuzzle,
        buildPuzzleFromSteps(initialPuzzle, steps, steps.length),
      ),
    ).toBe(true)
  })
})

describe('solver puzzle loading', () => {
  beforeEach(() => {
    useSolverStore.getState().importFromUrl(SAMPLE_URL, 'slitherlink')
  })

  it('loadPuzzle clears replay state and source metadata', () => {
    useSolverStore.getState().nextStep()
    expect(useSolverStore.getState().steps.length).toBeGreaterThan(0)
    const puzzle = createSlitherPuzzle(5, 7)
    useSolverStore.getState().loadPuzzle(puzzle, { pluginId: 'slitherlink' })
    const after = useSolverStore.getState()
    expect(after.steps.length).toBe(0)
    expect(after.traceStatsCache.points).toHaveLength(1)
    expect(after.pointer).toBe(0)
    expect(after.sourceUrl).toBe('')
    expect(after.currentPuzzle.rows).toBe(5)
    expect(after.currentPuzzle.cols).toBe(7)
  })

  it('loadPuzzle clones the incoming puzzle and resets terminal state', () => {
    useSolverStore.getState().nextStep()
    expect(useSolverStore.getState().pointer).toBeGreaterThan(0)
    useSolverStore.setState({ terminalReport: mockTerminalReport })
    const puzzle = createSlitherPuzzle(4, 4)
    puzzle.cells[cellKey(0, 0)] = { clue: { kind: 'number', value: 2 } }
    useSolverStore.getState().loadPuzzle(puzzle, {
      pluginId: 'slitherlink',
      sourceUrl: 'editor',
    })
    puzzle.cells[cellKey(0, 0)] = { clue: { kind: 'number', value: 3 } }
    const after = useSolverStore.getState()
    expect(after.pointer).toBe(0)
    expect(after.steps.length).toBe(0)
    expect(after.traceStatsCache.points).toHaveLength(1)
    expect(after.terminalReport).toBeNull()
    expect(after.sourceUrl).toBe('editor')
    expect(after.currentPuzzle.cells[cellKey(0, 0)]?.clue).toEqual({
      kind: 'number',
      value: 2,
    })
  })

  it('importFromUrl replaces a partial custom solve', () => {
    useSolverStore
      .getState()
      .loadPuzzle(createSlitherPuzzle(4, 4), { pluginId: 'slitherlink' })
    useSolverStore.getState().nextStep()
    expect(useSolverStore.getState().currentPuzzle.rows).toBe(4)
    useSolverStore.getState().importFromUrl(SAMPLE_URL, 'slitherlink')
    const after = useSolverStore.getState()
    expect(after.currentPuzzle.rows).toBe(3)
    expect(after.currentPuzzle.cols).toBe(3)
    expect(after.steps.length).toBe(0)
    expect(after.traceStatsCache.points).toHaveLength(1)
    expect(after.sourceUrl).toBe(SAMPLE_URL)
  })

  it('imports the default Masyu sample and produces line decisions', () => {
    useSolverStore.getState().importFromUrl(DEFAULT_MASYU_SAMPLE_URL, 'masyu')
    const loaded = useSolverStore.getState()

    expect(loaded.pluginId).toBe('masyu')
    expect(loaded.sourceUrl).toBe(DEFAULT_MASYU_SAMPLE_URL)
    expect(loaded.currentPuzzle.puzzleType).toBe('masyu')
    expect(loaded.currentPuzzle.rows).toBe(10)
    expect(loaded.currentPuzzle.cols).toBe(18)

    useSolverStore.getState().nextStep()
    const afterStep = useSolverStore.getState()
    expect(afterStep.steps[0]?.ruleName).toBe('White Pearl Rule')
    expect(afterStep.highlightedLines.length).toBeGreaterThan(0)
    expect(afterStep.steps[0]?.diffs.some((diff) => diff.kind === 'line')).toBe(
      true,
    )
  })
})

describe('solver terminal reports', () => {
  it.each(['solved', 'stalled'])(
    'Slitherlink terminal reports and highlights when %s',
    async (status) => {
      const solved = status === 'solved'
      const puzzle = solved
        ? createSolvedLoopPuzzle()
        : createSlitherPuzzle(1, 1)
      const highlights = {
        highlightedCells: [cellKey(0, 0)],
        highlightedColorCells: [cellKey(0, 0)],
        highlightedEdges: [edgeKey([0, 0], [0, 1])],
      }
      useSolverStore.getState().loadPuzzle(puzzle)
      useSolverStore.setState(highlights)
      await useSolverStore.getState().solveAll()
      const finished = useSolverStore.getState()
      expect(finished.isRunning).toBe(false)
      expect(finished.terminalReport).toMatchObject({
        status,
        stepCount: finished.pointer,
      })
      expect(finished.terminalReport?.totalDurationMs).toBeGreaterThanOrEqual(0)

      useSolverStore.setState({ ...highlights, terminalReport: null })
      useSolverStore.getState().nextStep()
      const state = useSolverStore.getState()
      expect(state.terminalReport).toMatchObject({
        status,
        stepCount: finished.pointer,
      })
      expect(state.terminalReport?.totalDurationMs).toBeGreaterThanOrEqual(0)
      expect(state).toMatchObject(
        solved
          ? {
              highlightedCells: [],
              highlightedColorCells: [],
              highlightedEdges: [],
            }
          : highlights,
      )
    },
  )

  it.each(['solved', 'stalled'])(
    'Masyu line report and highlights when %s',
    (status) => {
      const solved = status === 'solved'
      const puzzle = solved
        ? createSolvedMasyuLoopPuzzle()
        : createMasyuPuzzle(2, 2)
      for (const line of Object.values(puzzle.lines)) {
        if (line.mark === 'unknown') line.mark = 'blank'
      }
      fillAllTiles(puzzle, 'yellow')
      const highlightedLines = [lineKey([0, 0], [0, 1])]
      useSolverStore.getState().loadPuzzle(puzzle)
      useSolverStore.setState({ highlightedLines })
      useSolverStore.getState().nextStep()
      const state = useSolverStore.getState()
      expect(state.terminalReport).toMatchObject({
        status,
        stepCount: 0,
        stats: { unitLabel: 'Lines' },
      })
      expect(state.highlightedLines).toEqual(solved ? [] : highlightedLines)
    },
  )

  it('keeps terminal report when moving back in the timeline', () => {
    const initialPuzzle = createSlitherPuzzle(1, 1)
    const steps = makeEdgeSteps(initialPuzzle, 1)
    useSolverStore.getState().loadPuzzle(initialPuzzle)
    useSolverStore.setState({
      currentPuzzle: buildPuzzleFromSteps(initialPuzzle, steps, 1),
      steps,
      pointer: 1,
      terminalReport: mockTerminalReport,
    })

    useSolverStore.getState().prevStep()

    expect(useSolverStore.getState().terminalReport).toBe(mockTerminalReport)
  })

  it('clears terminal report when resetting, importing, or loading a puzzle', () => {
    useSolverStore.setState({ terminalReport: mockTerminalReport })
    useSolverStore.getState().loadDefaultPuzzle()
    expect(useSolverStore.getState().terminalReport).toBeNull()

    useSolverStore.setState({ terminalReport: mockTerminalReport })
    useSolverStore.getState().importFromUrl(SAMPLE_URL, 'slitherlink')
    expect(useSolverStore.getState().terminalReport).toBeNull()

    useSolverStore.setState({ terminalReport: mockTerminalReport })
    useSolverStore
      .getState()
      .loadPuzzle(createSlitherPuzzle(5, 5), { pluginId: 'slitherlink' })
    expect(useSolverStore.getState().terminalReport).toBeNull()
  })

  it('sums only provided active step durations and treats missing durations as zero', () => {
    const steps = [{ durationMs: 10 }, {}, { durationMs: 2.5 }] as RuleStep[]

    expect(sumRuleStepDurationMs(steps)).toBe(12.5)
  })
})

describe('solver store cell color replay', () => {
  it('replays cell fill diffs and tracks highlightedColorCells', () => {
    const colorCell = cellKey(0, 0)
    const mockStep: RuleStep = {
      id: 'step-1',
      ruleId: 'color-edge-propagation',
      ruleName: 'Color-Edge Consistency',
      message: 'test',
      diffs: [
        {
          kind: 'cell',
          cellKey: colorCell,
          fromFill: null,
          toFill: 'green',
        },
      ],
      affectedCells: [colorCell],
      affectedEdges: [],
      affectedSectors: [],
      timestamp: Date.now(),
      durationMs: 7,
    }
    const state = useSolverStore.getState()
    const originalNextStep = state.nextStep
    useSolverStore.setState({
      ...state,
      steps: [],
      pointer: 0,
      highlightedCells: [],
      highlightedColorCells: [],
      highlightedEdges: [],
      nextStep: () => {
        const now = useSolverStore.getState()
        useSolverStore.setState({
          ...now,
          currentPuzzle: {
            ...now.currentPuzzle,
            cells: {
              ...now.currentPuzzle.cells,
              [colorCell]: {
                ...now.currentPuzzle.cells[colorCell],
                fill: 'green',
              },
            },
          },
          steps: [mockStep],
          pointer: 1,
          highlightedCells: mockStep.affectedCells,
          highlightedColorCells: [colorCell],
          highlightedEdges: [],
        })
      },
    })

    useSolverStore.getState().nextStep()

    expect(useSolverStore.getState().currentPuzzle.cells[colorCell]?.fill).toBe(
      'green',
    )
    expect(useSolverStore.getState().highlightedColorCells).toEqual([colorCell])

    useSolverStore.getState().prevStep()
    expect(
      useSolverStore.getState().currentPuzzle.cells[colorCell]?.fill,
    ).toBeUndefined()
    expect(useSolverStore.getState().highlightedColorCells).toEqual([])

    useSolverStore.getState().nextStep()
    expect(useSolverStore.getState().currentPuzzle.cells[colorCell]?.fill).toBe(
      'green',
    )
    expect(useSolverStore.getState().highlightedColorCells).toEqual([colorCell])

    useSolverStore.setState((prev) => ({ ...prev, nextStep: originalNextStep }))
  })

  it('replays a cut with its boundary highlights and no tile fills', () => {
    const puzzle = createMasyuPuzzle(5, 5)
    const crossing = lineKey([1, 2], [2, 2])
    const opening = lineKey([2, 2], [3, 2])
    puzzle.lines[crossing].mark = 'line'
    puzzle.lines[lineKey([2, 1], [2, 2])].mark = 'blank'
    puzzle.lines[lineKey([2, 2], [2, 3])].mark = 'blank'
    const { step } = runNextRule(puzzle, [createMasyuCutParityRule()], 1)
    if (!step) throw new Error('Expected a parity deduction')
    useSolverStore.setState({
      initialPuzzle: puzzle,
      currentPuzzle: puzzle,
      steps: [step],
      pointer: 0,
    })
    useSolverStore.getState().goToStep(1)
    const state = useSolverStore.getState()
    expect(state.highlightedColorTiles).toHaveLength(4)
    expect(state.highlightedLines).toEqual([opening, crossing])
    expect(state.currentPuzzle.lines[opening].mark).toBe('line')
    expect(state.currentPuzzle.tiles).toEqual(puzzle.tiles)
    state.prevStep()
    expect(useSolverStore.getState().highlightedColorTiles).toEqual([])
    expect(useSolverStore.getState().currentPuzzle.lines[opening].mark).toBe(
      'unknown',
    )
  })

  it('replays tile fill diffs and tracks highlightedColorTiles', () => {
    const puzzle = createMasyuPuzzle(2, 2)
    const colorTile = tileKey(1, 1)
    const mockStep: RuleStep = {
      id: 'step-1',
      ruleId: 'masyu-tile-color-propagation',
      ruleName: 'Masyu Tile Color Propagation',
      message: 'test',
      diffs: [
        {
          kind: 'tile',
          tileKey: colorTile,
          fromFill: null,
          toFill: 'green',
        },
      ],
      affectedCells: [],
      affectedTiles: [colorTile],
      affectedEdges: [],
      affectedSectors: [],
      timestamp: Date.now(),
      durationMs: 7,
    }

    useSolverStore.setState((state) => ({
      ...state,
      initialPuzzle: puzzle,
      currentPuzzle: puzzle,
      steps: [mockStep],
      pointer: 0,
      highlightedCells: [],
      highlightedColorCells: [],
      highlightedColorTiles: [],
      highlightedEdges: [],
      highlightedLines: [],
    }))

    useSolverStore.getState().goToStep(1)

    expect(useSolverStore.getState().currentPuzzle.tiles[colorTile]?.fill).toBe(
      'green',
    )
    expect(useSolverStore.getState().highlightedColorTiles).toEqual([colorTile])

    useSolverStore.getState().goToStep(0)
    expect(
      useSolverStore.getState().currentPuzzle.tiles[colorTile]?.fill,
    ).toBeUndefined()
    expect(useSolverStore.getState().highlightedColorTiles).toEqual([])
  })
})
