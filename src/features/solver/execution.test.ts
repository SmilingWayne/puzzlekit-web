import { createSlitherPuzzle } from '../../domain/ir/slither'
import { afterEach, expect, it, vi } from 'vitest'
import { useSolverStore as store } from './solverStore'
import { playback } from './execution'
import { runNextRule } from '../../domain/rules/engine'
import { puzzleRegistry } from '../../domain/plugins/registry'
import { semanticEquals } from '../../domain/ir/normalize'
import { buildPuzzleFromSteps } from '../../domain/rules/engine'
import {
  DEFAULT_MASYU_SAMPLE_URL,
  DEFAULT_SLITHERLINK_SAMPLE_URL,
} from './solverStore'
import type { RuleStep } from '../../domain/rules/types'

const read = store.getState
let worker: Delayed
function register(instance: Delayed) {
  worker = instance
}
class Delayed {
  constructor() {
    register(this)
  }
  postMessage = vi.fn()
  terminate = vi.fn()
  onmessage!: (event: { data: RuleStep | null }) => void
  onerror!: (event: { message: string }) => void
}
afterEach(() => {
  read().stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  read().loadDefaultPuzzle()
})
function fixture() {
  vi.stubGlobal('Worker', Delayed)
  const { step } = runNextRule(
    read().initialPuzzle,
    puzzleRegistry.get('slitherlink')!.getRules(),
    1,
  )
  return step!
}
it('continues past 1000 and starts at latest after rewind', async () => {
  const step = fixture()
  read().loadPuzzle(createSlitherPuzzle(23, 23))
  const edges = Object.keys(read().currentPuzzle.edges)
  const pending = read().solveAll()
  await Promise.resolve()
  for (let n = 0; n < 1005; n++) {
    worker.onmessage({
      data: {
        ...step,
        id: String(n),
        affectedEdges: [edges[n]],
        diffs: [
          { kind: 'edge', edgeKey: edges[n], from: 'unknown', to: 'blank' },
        ],
      },
    })
    await Promise.resolve()
  }
  read().stop()
  await pending
  expect(read().pointer).toBe(1005)
  read().goToStep(20)
  const resume = read().solveAll()
  await Promise.resolve()
  expect(worker.postMessage).toHaveBeenCalledWith(
    expect.objectContaining({ index: 1006, initial: read().currentPuzzle }),
  )
  worker.onmessage({ data: null })
  await resume
  expect(read().terminalReport?.status).toBe('stalled')
  expect(read().steps.length).toBe(1005)
})
it('interrupts a pending step, rejects late responses after stop, resume and replacement', async () => {
  const step = fixture()
  const pending = read().solveAll()
  await Promise.resolve()
  worker.onmessage({ data: step })
  await Promise.resolve()
  const old = worker
  expect(old.postMessage).toHaveBeenCalledTimes(2)
  read().stop()
  await pending
  expect(old.terminate).toHaveBeenCalledOnce()
  expect(read().result.reason).toBe('Stopped')
  read().nextStep()
  old.onmessage({ data: step })
  expect(read().pointer).toBe(1)
  const second = runNextRule(
    read().currentPuzzle,
    puzzleRegistry.get('slitherlink')!.getRules(),
    2,
  ).step
  worker.onmessage({ data: second })
  expect(read().pointer).toBe(2)
  const next = read().solveAll()
  await Promise.resolve()
  read().importFromUrl(DEFAULT_MASYU_SAMPLE_URL, 'masyu')
  worker.onmessage({ data: step })
  await next
  expect(read().steps).toHaveLength(0)
  expect(read().traceStatsCache.points).toHaveLength(1)
  expect(read().pluginId).toBe('masyu')
  expect(worker.terminate).toHaveBeenCalledOnce()
})
it('separates timeout and worker error from completion and permits retry', async () => {
  vi.useFakeTimers()
  const step = fixture()
  const pending = read().solveAll()
  await Promise.resolve()
  worker.onmessage({ data: step })
  await Promise.resolve()
  vi.advanceTimersByTime(playback.timeoutMs)
  await pending
  worker.onmessage({ data: step })
  expect(read().result.reason).toBe('Timeout')
  const retry = read().solveAll()
  await Promise.resolve()
  worker.onerror({ message: 'test failure' })
  await retry
  expect(read().result).toEqual({ reason: 'Error', error: 'test failure' })
  expect(read().pointer).toBe(1)
  expect(read().terminalReport).toBeNull()
  expect(read().mode).toBeNull()
})
it('serializes Play, pauses on seek and replays a terminal record without a worker', () => {
  vi.useFakeTimers()
  const step = fixture()
  read().play()
  const first = worker
  read().play()
  expect(worker).toBe(first)
  worker.onmessage({ data: step })
  read().goToStep(0)
  vi.advanceTimersByTime(5000)
  expect(read().pointer).toBe(0)
  read().play()
  expect(read().pointer).toBe(1)
  vi.advanceTimersByTime(playback.intervalMs)
  worker.onmessage({ data: null })
  const terminal = read()
  expect(terminal.terminalReport?.status).toBe('stalled')
  read().play()
  vi.runAllTimers()
  expect(read().mode).toBeNull()
  expect(read().terminalReport).toBe(terminal.terminalReport)
  expect(worker.postMessage).toHaveBeenCalledOnce()
})
it.each([
  [DEFAULT_SLITHERLINK_SAMPLE_URL, 'slitherlink'],
  [DEFAULT_MASYU_SAMPLE_URL, 'masyu'],
])(
  'matches full rebuild across checkpoints for %s',
  async (url, id) => {
    read().importFromUrl(url, id)
    await read().solveAll()
    const { steps, initialPuzzle, terminalReport, traceStatsCache } = read()
    expect(terminalReport).toBeTruthy()
    expect(steps.length).toBeGreaterThan(50)
    const evidence = steps.find(
      (step) => step.inferenceDetails,
    )?.inferenceDetails
    if (id === 'slitherlink') expect(evidence).toBeDefined()
    const checkpoints = read().replayCheckpoints
    read().goToStep(20)
    read().nextStep()
    expect(read().pointer).toBe(21)
    expect(read().steps).toBe(steps)
    expect(read().replayCheckpoints).toBe(checkpoints)
    expect(
      read().steps.find((step) => step.inferenceDetails)?.inferenceDetails,
    ).toBe(evidence)
    for (const p of [0, 49, 51, 50, steps.length, 20, 0, steps.length]) {
      read().goToStep(p)
      expect(read().currentPuzzle, 'pointer ' + p).toEqual(
        buildPuzzleFromSteps(initialPuzzle, steps, p),
      )
      expect(
        semanticEquals(
          read().currentPuzzle,
          buildPuzzleFromSteps(initialPuzzle, steps, p),
        ),
      ).toBe(true)
      expect(read().traceStatsCache).toBe(traceStatsCache)
      expect(read().terminalReport).toBe(terminalReport)
    }
  },
  30000,
)
it('restores all six diff kinds together in both directions', () => {
  const board = read().initialPuzzle
  const v = '0,0'
  const initial = {
    ...board,
    tiles: { [v]: {} },
    lines: { '0,0-0,1': { mark: 'unknown' as const } },
  }
  read().loadPuzzle(initial)
  const step: RuleStep = {
    id: 'mixed',
    ruleId: 'mixed',
    ruleName: 'Mixed',
    timestamp: 0,
    durationMs: 3,
    message: 'Fixture',
    affectedEdges: [],
    affectedSectors: [],
    affectedCells: [],
    diffs: [
      { kind: 'edge', edgeKey: '0,0-0,1', from: 'unknown', to: 'blank' },
      { kind: 'line', lineKey: '0,0-0,1', from: 'unknown', to: 'line' },
      { kind: 'tile', tileKey: v, fromFill: null, toFill: 'green' },
      { kind: 'cell', cellKey: '0,2', fromFill: null, toFill: 'green' },
      {
        kind: 'vertex',
        vertexKey: v,
        fromCandidates: board.vertices[v].candidateEdgeSets,
        toCandidates: [[]],
      },
      { kind: 'sector', sectorKey: '0,0:nw', fromMask: 7, toMask: 2 },
    ],
  }
  store.setState({ steps: [step] })
  read().nextStep()
  expect(read().currentPuzzle).toEqual(buildPuzzleFromSteps(initial, [step], 1))
  read().prevStep()
  expect(read().currentPuzzle).toEqual(initial)
})
it.each([4, 8])(
  'plays an existing prefix at %dx before computing once at the frontier',
  (speed) => {
    vi.useFakeTimers()
    read().loadDefaultPuzzle()
    for (let n = 0; n < 3; n++) read().nextStep()
    const { steps, traceStatsCache } = read()
    read().goToStep(0)
    read().setSpeed(speed)
    const create = vi.fn()
    vi.stubGlobal(
      'Worker',
      class extends Delayed {
        constructor() {
          super()
          create()
        }
      },
    )
    read().play()
    expect(read().pointer).toBe(1)
    vi.advanceTimersByTime((playback.intervalMs / speed) * 2)
    expect(read().pointer).toBe(3)
    expect(create).not.toHaveBeenCalled()
    expect(read().traceStatsCache).toBe(traceStatsCache)
    expect(read().steps).toBe(steps)
    vi.advanceTimersByTime(playback.intervalMs / speed)
    expect(create).toHaveBeenCalledOnce()
    expect(worker.postMessage).toHaveBeenCalledOnce()
    read().stop()
    vi.runAllTimers()
    expect(read().pointer).toBe(3)
    read().setSpeed(1)
  },
)
