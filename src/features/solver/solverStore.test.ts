import { beforeEach, describe, expect, it } from 'vitest'
import { cellKey, edgeKey, lineKey, tileKey } from '../../domain/ir/keys'
import {
  addPearl,
  fillAllTiles,
  markRectLoop,
} from '../../domain/rules/masyu/tests/testUtils'
import { createMasyuPuzzle } from '../../domain/ir/masyu'
import { rebuildTraceStatsCache } from '../../domain/difficulty/traceStats'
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

const read = useSolverStore.getState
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
    .map(
      (edge, index): RuleStep => ({
        id: `step-${index + 1}`,
        ruleId: `test-rule-${index % 3}`,
        ruleName: `Test Rule ${index % 3}`,
        message: `step ${index + 1}`,
        diffs: [
          {
            kind: 'edge',
            edgeKey: edge,
            from: 'unknown',
            to: index % 2 === 0 ? 'line' : 'blank',
          },
        ],
        affectedCells: [],
        affectedEdges: [edge],
        affectedSectors: [],
        timestamp: Date.now() + index,
        durationMs: 1,
      }),
    )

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
    read().importFromUrl(SAMPLE_URL, 'slitherlink')
  })

  it('retains future steps after previous step and re-next', () => {
    const store = read()
    store.nextStep()
    expect(read().steps.length).toBe(1)
    expect(read().traceStatsCache.points).toHaveLength(2)
    expect(read().pointer).toBe(1)

    store.prevStep()
    expect(read().pointer).toBe(0)
    expect(read().steps.length).toBe(1)

    store.nextStep()
    expect(read().pointer).toBe(1)
    expect(read().steps.length).toBe(1)
    expect(read().traceStatsCache.points).toHaveLength(2)
  })

  it('replays across checkpoints without rebuilding history or losing highlights', () => {
    const puzzle = createSlitherPuzzle(1, REPLAY_CHECKPOINT_INTERVAL * 3)
    const steps = makeEdgeSteps(puzzle, REPLAY_CHECKPOINT_INTERVAL * 2 + 7)
    steps[0].affectedCells = [cellKey(0, 0)]
    const store = read()
    store.loadPuzzle(puzzle)
    const traceStatsCache = rebuildTraceStatsCache(puzzle, steps)
    useSolverStore.setState({
      steps,
      traceStatsCache,
      terminalReport: mockTerminalReport,
    })

    for (const pointer of [steps.length, REPLAY_CHECKPOINT_INTERVAL + 3, 1]) {
      store.goToStep(pointer)
      const current = read()
      expect(current.pointer).toBe(pointer)
      expect(current.highlightedEdges).toEqual(steps[pointer - 1].affectedEdges)
      expect(current.highlightedCells).toEqual(steps[pointer - 1].affectedCells)
      expect(
        semanticEquals(
          current.currentPuzzle,
          buildPuzzleFromSteps(puzzle, steps, pointer),
        ),
      ).toBe(true)
    }
    store.prevStep()
    expect(read()).toMatchObject({
      pointer: 0,
      highlightedEdges: [],
      highlightedCells: [],
    })
    expect(semanticEquals(read().currentPuzzle, puzzle)).toBe(true)
    expect(read().terminalReport).toBe(mockTerminalReport)
    store.nextStep()
    expect(read().steps).toBe(steps)
    expect(read().traceStatsCache).toBe(traceStatsCache)
    expect(read().highlightedEdges).toEqual(steps[0].affectedEdges)
  })

  it('blocks timeline jumps during a solve', () => {
    const store = read()
    store.nextStep()
    expect(read().pointer).toBe(1)
    useSolverStore.setState({ isRunning: true })
    store.goToStep(0)
    expect(read().pointer).toBe(1)
    useSolverStore.setState({ isRunning: false })
  })
})

describe('solver puzzle loading', () => {
  beforeEach(() => {
    read().importFromUrl(SAMPLE_URL, 'slitherlink')
  })

  it('loadPuzzle clones the incoming puzzle and resets terminal state', () => {
    read().nextStep()
    expect(read().pointer).toBeGreaterThan(0)
    useSolverStore.setState({ terminalReport: mockTerminalReport })
    const puzzle = createSlitherPuzzle(4, 4)
    puzzle.cells[cellKey(0, 0)] = { clue: { kind: 'number', value: 2 } }
    read().loadPuzzle(puzzle, {
      pluginId: 'slitherlink',
      sourceUrl: 'editor',
    })
    puzzle.cells[cellKey(0, 0)] = { clue: { kind: 'number', value: 3 } }
    const after = read()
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
    read().loadPuzzle(createSlitherPuzzle(4, 4), { pluginId: 'slitherlink' })
    read().nextStep()
    expect(read().currentPuzzle.rows).toBe(4)
    read().importFromUrl(SAMPLE_URL, 'slitherlink')
    const after = read()
    expect(after.currentPuzzle.rows).toBe(3)
    expect(after.currentPuzzle.cols).toBe(3)
    expect(after.steps.length).toBe(0)
    expect(after.traceStatsCache.points).toHaveLength(1)
    expect(after.sourceUrl).toBe(SAMPLE_URL)
  })

  it('imports the default Masyu sample and produces line decisions', () => {
    read().importFromUrl(DEFAULT_MASYU_SAMPLE_URL, 'masyu')
    const loaded = read()

    expect(loaded.pluginId).toBe('masyu')
    expect(loaded.sourceUrl).toBe(DEFAULT_MASYU_SAMPLE_URL)
    expect(loaded.currentPuzzle.puzzleType).toBe('masyu')

    read().nextStep()
    const afterStep = read()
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
      read().loadPuzzle(puzzle)
      useSolverStore.setState(highlights)
      await read().solveAll()
      const finished = read()
      expect(finished.isRunning).toBe(false)
      expect(finished.terminalReport).toMatchObject({
        status,
        stepCount: finished.pointer,
      })
      expect(finished.terminalReport?.totalDurationMs).toBeGreaterThanOrEqual(0)

      useSolverStore.setState({ ...highlights, terminalReport: null })
      read().nextStep()
      const state = read()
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
      read().loadPuzzle(puzzle)
      useSolverStore.setState({ highlightedLines })
      read().nextStep()
      const state = read()
      expect(state.terminalReport).toMatchObject({
        status,
        stepCount: 0,
        stats: { unitLabel: 'Lines' },
      })
      expect(state.highlightedLines).toEqual(solved ? [] : highlightedLines)
    },
  )

  it('clears terminal report when resetting, importing, or loading a puzzle', () => {
    useSolverStore.setState({ terminalReport: mockTerminalReport })
    read().loadDefaultPuzzle()
    expect(read().terminalReport).toBeNull()

    useSolverStore.setState({ terminalReport: mockTerminalReport })
    read().importFromUrl(SAMPLE_URL, 'slitherlink')
    expect(read().terminalReport).toBeNull()

    useSolverStore.setState({ terminalReport: mockTerminalReport })
    read().loadPuzzle(createSlitherPuzzle(5, 5), { pluginId: 'slitherlink' })
    expect(read().terminalReport).toBeNull()
  })

  it('sums only provided active step durations and treats missing durations as zero', () => {
    const steps = [{ durationMs: 10 }, {}, { durationMs: 2.5 }] as RuleStep[]

    expect(sumRuleStepDurationMs(steps)).toBe(12.5)
  })
})

describe('solver color replay', () => {
  it.each(['cell', 'tile'] as const)(
    'replays and undoes %s color with matching highlights',
    (kind) => {
      const cell = kind === 'cell'
      const puzzle = cell ? createSlitherPuzzle(2, 2) : createMasyuPuzzle(2, 2)
      const key = cell ? cellKey(0, 0) : tileKey(1, 1)
      const target = cell ? 'cells' : 'tiles'
      const highlights = cell
        ? 'highlightedColorCells'
        : 'highlightedColorTiles'
      const step: RuleStep = {
        id: 'step-1',
        ruleId: 'color',
        ruleName: 'Color',
        message: 'Fill green',
        diffs: [
          cell
            ? { kind: 'cell', cellKey: key, fromFill: null, toFill: 'green' }
            : { kind: 'tile', tileKey: key, fromFill: null, toFill: 'green' },
        ],
        affectedCells: cell ? [key] : [],
        affectedTiles: cell ? [] : [key],
        affectedEdges: [],
        affectedSectors: [],
        timestamp: 0,
        durationMs: 1,
      }
      read().loadPuzzle(puzzle)
      useSolverStore.setState({ steps: [step] })
      read().nextStep()
      expect(read().currentPuzzle[target][key]?.fill).toBe('green')
      expect(read()[highlights]).toEqual([key])
      read().prevStep()
      expect(read().currentPuzzle[target][key]?.fill).toBeUndefined()
      expect(read()[highlights]).toEqual([])
      read().goToStep(1)
      expect(read().currentPuzzle[target][key]?.fill).toBe('green')
      expect(read()[highlights]).toEqual([key])
    },
  )

  it('replays a cut with its boundary highlights and no tile fills', () => {
    const puzzle = createMasyuPuzzle(5, 5)
    const crossing = lineKey([1, 2], [2, 2])
    const opening = lineKey([2, 2], [3, 2])
    puzzle.lines[crossing].mark = 'line'
    puzzle.lines[lineKey([2, 1], [2, 2])].mark = 'blank'
    puzzle.lines[lineKey([2, 2], [2, 3])].mark = 'blank'
    const { step } = runNextRule(puzzle, [createMasyuCutParityRule()], 1)
    if (!step) throw new Error('Expected a parity deduction')
    read().loadPuzzle(puzzle)
    useSolverStore.setState({ steps: [step] })
    read().goToStep(1)
    const state = read()
    expect(state.highlightedColorTiles).toHaveLength(4)
    expect(state.highlightedLines).toEqual([opening, crossing])
    expect(state.currentPuzzle.lines[opening].mark).toBe('line')
    expect(state.currentPuzzle.tiles).toEqual(puzzle.tiles)
    state.prevStep()
    expect(read().highlightedColorTiles).toEqual([])
    expect(read().currentPuzzle.lines[opening].mark).toBe('unknown')
  })
})
