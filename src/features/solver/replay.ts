import {
  appendTraceStatsStep,
  type TraceStatsCache,
} from '../../domain/difficulty/traceStats'
import type { PuzzleIR } from '../../domain/ir/types'
import { applyRuleDiffs, rewindPuzzleByStep } from '../../domain/rules/engine'
import type { RuleStep } from '../../domain/rules/types'
export const REPLAY_CHECKPOINT_INTERVAL = 50

type ReplayCheckpoint = {
  pointer: number
  puzzle: PuzzleIR
}

export const createInitialReplayCheckpoints = (
  initialPuzzle: PuzzleIR,
): ReplayCheckpoint[] => [{ pointer: 0, puzzle: initialPuzzle }]

const getValidReplayCheckpoints = (
  initialPuzzle: PuzzleIR,
  checkpoints: ReplayCheckpoint[] | undefined,
): ReplayCheckpoint[] => {
  if (!checkpoints?.length || checkpoints[0]?.puzzle !== initialPuzzle) {
    return createInitialReplayCheckpoints(initialPuzzle)
  }
  return checkpoints
}

const addReplayCheckpoint = (
  checkpoints: ReplayCheckpoint[],
  pointer: number,
  puzzle: PuzzleIR,
): ReplayCheckpoint[] => {
  if (pointer <= 0 || pointer % REPLAY_CHECKPOINT_INTERVAL !== 0) {
    return checkpoints
  }
  if (checkpoints.some((checkpoint) => checkpoint.pointer === pointer)) {
    return checkpoints
  }
  return [...checkpoints, { pointer, puzzle }]
}

const applyStepsForward = (
  puzzle: PuzzleIR,
  steps: RuleStep[],
  fromPointer: number,
  toPointer: number,
): PuzzleIR => {
  let next = puzzle
  for (let index = fromPointer; index < toPointer; index += 1) {
    next = applyRuleDiffs(next, steps[index].diffs)
  }
  return next
}

const rewindStepsBackward = (
  puzzle: PuzzleIR,
  steps: RuleStep[],
  fromPointer: number,
  toPointer: number,
): PuzzleIR => {
  let next = puzzle
  for (let index = fromPointer - 1; index >= toPointer; index -= 1) {
    next = rewindPuzzleByStep(next, steps[index])
  }
  return next
}

const buildStateFromReplayCache = (
  initialPuzzle: PuzzleIR,
  currentPuzzle: PuzzleIR,
  steps: RuleStep[],
  currentPointer: number,
  targetPointer: number,
  checkpoints: ReplayCheckpoint[] | undefined,
): PuzzleIR => {
  if (targetPointer === currentPointer) {
    return currentPuzzle
  }

  const currentDistance = Math.abs(targetPointer - currentPointer)
  if (currentDistance <= REPLAY_CHECKPOINT_INTERVAL) {
    return targetPointer > currentPointer
      ? applyStepsForward(currentPuzzle, steps, currentPointer, targetPointer)
      : rewindStepsBackward(currentPuzzle, steps, currentPointer, targetPointer)
  }

  const availableCheckpoints = getValidReplayCheckpoints(
    initialPuzzle,
    checkpoints,
  )
  const checkpoint = availableCheckpoints
    .filter((item) => item.pointer <= targetPointer)
    .reduce<ReplayCheckpoint>(
      (best, item) => (item.pointer > best.pointer ? item : best),
      availableCheckpoints[0] ?? { pointer: 0, puzzle: initialPuzzle },
    )

  return applyStepsForward(
    checkpoint.puzzle,
    steps,
    checkpoint.pointer,
    targetPointer,
  )
}

const getStepColorCells = (step?: RuleStep): string[] =>
  step?.diffs.flatMap((diff) =>
    diff.kind === 'cell' && diff.toFill !== null ? [diff.cellKey] : [],
  ) ?? []

const getStepColorTiles = (step?: RuleStep): string[] => {
  // A parity cut highlights the boundary without assigning any tile colors.
  if (step?.ruleId === 'masyu-cut-parity') return step.affectedTiles ?? []
  return (
    step?.diffs.flatMap((diff) =>
      diff.kind === 'tile' && diff.toFill !== null ? [diff.tileKey] : [],
    ) ?? []
  )
}

const clampPointer = (pointer: number, stepsLength: number): number => {
  if (!Number.isFinite(pointer)) {
    return 0
  }
  return Math.min(stepsLength, Math.max(0, Math.floor(pointer)))
}

export type Mainline = {
  initialPuzzle: PuzzleIR
  currentPuzzle: PuzzleIR
  steps: RuleStep[]
  replayCheckpoints: ReplayCheckpoint[]
  traceStatsCache: TraceStatsCache
  pointer: number
}

function highlights(step?: RuleStep) {
  return {
    highlightedCells: step?.affectedCells ?? [],
    highlightedEdges: step?.affectedEdges ?? [],
    highlightedLines: step?.affectedLines ?? [],
    highlightedColorCells: getStepColorCells(step),
    highlightedColorTiles: getStepColorTiles(step),
  }
}

export function seekRecord(record: Mainline, target: number) {
  const { initialPuzzle, currentPuzzle, steps, pointer, replayCheckpoints } =
    record
  const next = clampPointer(target, steps.length)
  return {
    pointer: next,
    currentPuzzle: buildStateFromReplayCache(
      initialPuzzle,
      currentPuzzle,
      steps,
      pointer,
      next,
      replayCheckpoints,
    ),
    ...highlights(steps[next - 1]),
  }
}

export function appendRecord(record: Mainline, step: RuleStep) {
  const {
    initialPuzzle,
    currentPuzzle,
    steps,
    replayCheckpoints,
    traceStatsCache,
  } = record
  if (record.pointer !== steps.length)
    throw new Error('Can only append at the end of the trace.')
  const next = applyRuleDiffs(currentPuzzle, step.diffs)
  const pointer = steps.length + 1
  return {
    currentPuzzle: next,
    steps: [...steps, step],
    pointer,
    ...highlights(step),
    replayCheckpoints: addReplayCheckpoint(
      getValidReplayCheckpoints(initialPuzzle, replayCheckpoints),
      pointer,
      next,
    ),
    traceStatsCache: appendTraceStatsStep(traceStatsCache, step),
  }
}
