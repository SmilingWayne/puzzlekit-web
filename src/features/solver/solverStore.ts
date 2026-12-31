import { createRunner, type Mode, type RunResult } from './execution'
import {
  createInitialReplayCheckpoints,
  seekRecord,
  appendRecord,
  type Mainline,
} from './replay'
export { REPLAY_CHECKPOINT_INTERVAL } from './replay'
import { create } from 'zustand'
import { createTraceStatsCache } from '../../domain/difficulty/traceStats'
import { clonePuzzle } from '../../domain/ir/normalize'
import { createSlitherPuzzle } from '../../domain/ir/slither'
import type { PuzzleIR } from '../../domain/ir/types'
import { puzzleRegistry } from '../../domain/plugins/registry'
import type { PuzzleDisplayOption } from '../../domain/plugins/types'
import {
  analyzePuzzleCompletion,
  type CompletionReport,
} from '../../domain/rules/completion'
import type { RuleStep } from '../../domain/rules/types'

export const DEFAULT_SLITHERLINK_SAMPLE_URL =
  'https://puzz.link/p?slither/18/10/c82chcdgcbgd63c173ah6aibi81b71cdjcdcb123ddbcbjb37d16didi8dh161c36cdgcagdbh28bb'
export const DEFAULT_MASYU_SAMPLE_URL =
  'https://puzz.link/p?mashu/18/10/0130a0331000i0119110633i090001i09399963003000o3163909i093003'
export const DEFAULT_YAJILIN_SAMPLE_URL =
  'https://puzz.link/p?yajilin/10/10/b22m32l22a42a22b22z42b32a32a42l12m12b'
export type TerminalSolveReport = CompletionReport & {
  stepCount: number
  totalDurationMs: number
}

export type DisplaySettings = Record<string, boolean>

type SolverStore = Mainline & {
  session: number
  pluginId: string
  sourceUrl: string
  importError?: string
  highlightedCells: string[]
  highlightedColorCells: string[]
  highlightedColorTiles: string[]
  highlightedEdges: string[]
  highlightedLines: string[]
  isRunning: boolean
  mode: Mode | null
  speed: number
  setSpeed: (speed: number) => void
  stop: () => void
  play: () => void
  result: RunResult
  terminalReport: TerminalSolveReport | null
  displaySettings: DisplaySettings
  loadPuzzle: (puzzle: PuzzleIR, options?: LoadPuzzleOptions) => void
  loadDefaultPuzzle: (importError?: string) => void
  importFromUrl: (url: string, pluginId?: string) => void
  nextStep: () => void
  prevStep: () => void
  goToStep: (targetPointer: number) => void
  solveAll: () => Promise<void>
  setDisplayOption: (optionId: string, enabled: boolean) => void
}

export type LoadPuzzleOptions = {
  pluginId?: string
  sourceUrl?: string
}

const getDisplayOptions = (pluginId: string): PuzzleDisplayOption[] =>
  puzzleRegistry.get(pluginId)?.displayOptions ?? []

const buildDisplayDefaults = (pluginId: string): DisplaySettings =>
  Object.fromEntries(
    getDisplayOptions(pluginId).map((option) => [
      option.id,
      option.enabledByDefault,
    ]),
  )

const mergeDisplaySettings = (
  pluginId: string,
  previousSettings: DisplaySettings = {},
): DisplaySettings =>
  Object.fromEntries(
    getDisplayOptions(pluginId).map((option) => [
      option.id,
      previousSettings[option.id] ?? option.enabledByDefault,
    ]),
  )

export const sumRuleStepDurationMs = (steps: RuleStep[]): number =>
  steps.reduce((sum, step) => sum + (step.durationMs ?? 0), 0)

const buildTerminalReport = (
  pluginId: string,
  puzzle: PuzzleIR,
  activeSteps: RuleStep[],
): TerminalSolveReport | null => {
  const completion = analyzePuzzleCompletion(pluginId, puzzle)
  if (!completion) {
    return null
  }
  return {
    ...completion,
    stepCount: activeSteps.length,
    totalDurationMs: sumRuleStepDurationMs(activeSteps),
  }
}

const getSamplePuzzle = (): PuzzleIR => {
  const plugin = puzzleRegistry.get('slitherlink')
  if (!plugin) {
    return createSlitherPuzzle(3, 3)
  }
  try {
    return plugin.parse(DEFAULT_SLITHERLINK_SAMPLE_URL)
  } catch {
    return createSlitherPuzzle(3, 3)
  }
}

const initialPuzzle = getSamplePuzzle()
const initialTraceStatsCache = createTraceStatsCache(initialPuzzle)
const initialReplayCheckpoints = createInitialReplayCheckpoints(initialPuzzle)
const initialDisplaySettings = buildDisplayDefaults('slitherlink')

export const useSolverStore = create<SolverStore>((set, get) => {
  const seek = (target: number) => set(seekRecord(get(), target))
  const runner = createRunner({
    read: get,
    seek,
    finish: (result) => set({ mode: null, isRunning: false, result }),
    commit: (step) => {
      if (!step) {
        const { pluginId, currentPuzzle, steps } = get()
        const terminalReport = buildTerminalReport(
          pluginId,
          currentPuzzle,
          steps,
        )
        set({
          terminalReport,
          ...(terminalReport?.status === 'solved'
            ? seekRecord(get(), steps.length)
            : {}),
        })
        return
      }
      set(appendRecord(get(), step))
    },
  })
  function start(mode: Mode) {
    if (get().isRunning) return Promise.resolve()
    runner.stop()
    set({ mode, isRunning: mode === 'solve', result: {} })
    return runner.run(mode)
  }
  return {
    session: 0,
    pluginId: 'slitherlink',
    sourceUrl: DEFAULT_SLITHERLINK_SAMPLE_URL,
    initialPuzzle,
    currentPuzzle: clonePuzzle(initialPuzzle),
    steps: [],
    replayCheckpoints: initialReplayCheckpoints,
    traceStatsCache: initialTraceStatsCache,
    pointer: 0,
    highlightedCells: [],
    highlightedColorCells: [],
    highlightedColorTiles: [],
    highlightedEdges: [],
    highlightedLines: [],
    isRunning: false,
    mode: null,
    speed: 1,
    setSpeed: (speed) => set({ speed }),
    result: {},
    stop: () => runner.stop(get().mode === 'play' ? {} : { reason: 'Stopped' }),
    play: () => {
      if (get().mode) return
      if (get().terminalReport && get().pointer === get().steps.length) seek(0)
      void start('play')
    },
    terminalReport: null,
    displaySettings: initialDisplaySettings,
    setDisplayOption: (optionId, enabled) =>
      set((state) => ({
        displaySettings: {
          ...state.displaySettings,
          [optionId]: enabled,
        },
      })),
    loadPuzzle: (puzzle, options) => {
      runner.stop()
      const nextInitial = clonePuzzle(puzzle)
      const nextPluginId = options?.pluginId ?? puzzle.puzzleType
      set({
        session: get().session + 1,
        pluginId: nextPluginId,
        sourceUrl: options?.sourceUrl ?? '',
        importError: undefined,
        initialPuzzle: nextInitial,
        currentPuzzle: clonePuzzle(nextInitial),
        steps: [],
        replayCheckpoints: createInitialReplayCheckpoints(nextInitial),
        traceStatsCache: createTraceStatsCache(nextInitial),
        pointer: 0,
        highlightedCells: [],
        highlightedColorCells: [],
        highlightedColorTiles: [],
        highlightedEdges: [],
        highlightedLines: [],
        result: {},
        mode: null,
        isRunning: false,
        terminalReport: null,
        displaySettings: mergeDisplaySettings(
          nextPluginId,
          get().displaySettings,
        ),
      })
    },
    loadDefaultPuzzle: (importError) => {
      const puzzle = getSamplePuzzle()
      get().loadPuzzle(puzzle, {
        pluginId: 'slitherlink',
        sourceUrl: DEFAULT_SLITHERLINK_SAMPLE_URL,
      })
      if (importError) {
        set({ importError })
      }
    },
    importFromUrl: (url, pluginId) => {
      const activePluginId = pluginId ?? get().pluginId
      const plugin = puzzleRegistry.get(activePluginId)
      if (!plugin) {
        set({ importError: `Plugin "${activePluginId}" not found.` })
        return
      }
      try {
        const parsed = plugin.parse(url)
        get().loadPuzzle(parsed, { pluginId: activePluginId, sourceUrl: url })
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        set({ importError: message })
      }
    },
    nextStep: () => {
      if (get().mode !== 'step') void start('step')
    },
    prevStep: () => get().goToStep(get().pointer - 1),
    goToStep: (target) => {
      if (get().isRunning) return
      runner.stop()
      seek(target)
    },
    solveAll: () => start('solve'),
  }
})
