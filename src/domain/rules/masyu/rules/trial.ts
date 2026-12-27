import { cellKey, parseLineKey } from '../../../ir/keys'
import type { LineMark, PuzzleIR } from '../../../ir/types'
import { runNextRule } from '../../engine'
import type { InferenceContradiction, Rule, TrialTraceStep } from '../../types'
import { getMasyuKnownLineComponents } from './lineGraph'
import { buildMasyuTileParityGraph } from './tileParity'
import {
  areMasyuDirectionsOpposite,
  areMasyuDirectionsTurn,
  formatMasyuCellKeyLabel,
  formatMasyuLineLabel,
  getMasyuDirectionalLine,
  getMasyuGeometry,
  getMasyuIncidentDirectionalLines,
  getMasyuTurnCandidateLines,
  getMasyuTwoStepLine,
  MASYU_DIRECTIONS,
  type MasyuDirection,
} from './shared'

export type MasyuTrialContradictionReason = InferenceContradiction & {
  kind:
    | 'cell-degree'
    | 'pearl-shape'
    | 'line-loop'
    | 'tile-color'
    | 'line-assumption'
  message: string
}

export type MasyuTrialResult = {
  contradiction: boolean
  timedOut: boolean
  exhausted: boolean
  puzzle: PuzzleIR
  stepsRun: number
  elapsedMs: number
  contradictionReason?: MasyuTrialContradictionReason
  traceSteps: TrialTraceStep[]
}

export const applyMasyuLineAssumption = (
  puzzle: PuzzleIR,
  lineKeyValue: string,
  to: LineMark,
): boolean => {
  const current = puzzle.lines[lineKeyValue]?.mark ?? 'unknown'
  if (current !== 'unknown') {
    return current === to
  }
  puzzle.lines[lineKeyValue] = { ...puzzle.lines[lineKeyValue], mark: to }
  return true
}

const getLineDirectionsAtCell = (
  puzzle: PuzzleIR,
  key: string,
): MasyuDirection[] =>
  Object.values(getMasyuIncidentDirectionalLines(puzzle, key)).flatMap(
    (item) => (item && item.mark === 'line' ? [item.direction] : []),
  )

const countLines = (puzzle: PuzzleIR, incident: readonly string[]): number => {
  let count = 0
  for (const key of incident) {
    if (puzzle.lines[key]?.mark === 'line') count++
  }
  return count
}

const detectCellDegreeContradiction = (
  puzzle: PuzzleIR,
): MasyuTrialContradictionReason | null => {
  for (const { key, incident } of getMasyuGeometry(puzzle).cells.values()) {
    const lineCount = countLines(puzzle, incident)
    if (lineCount > 2) {
      return {
        kind: 'cell-degree',
        message: `cell-degree contradiction at ${formatMasyuCellKeyLabel(key)}: ${lineCount} line segments meet there`,
        cells: [key],
      }
    }
    if (lineCount === 1 && !incident.some(line =>
      (puzzle.lines[line]?.mark ?? 'unknown') === 'unknown' && canLineStillBeLine(puzzle, line),
    )) {
      return {
        kind: 'cell-degree',
        message: `cell-degree contradiction at ${formatMasyuCellKeyLabel(key)}: a closed cell has only one line segment`,
        cells: [key],
      }
    }
  }
  return null
}

const canLineStillBeLine = (
  puzzle: PuzzleIR,
  lineKeyValue: string,
): boolean => {
  const current = puzzle.lines[lineKeyValue]?.mark ?? 'unknown'
  if (current === 'blank') {
    return false
  }
  if (current === 'line') {
    return true
  }
  const [left, right] = parseLineKey(lineKeyValue)
  return [left, right].every(
    ([row, col]) => countLines(puzzle, getMasyuGeometry(puzzle).cells.get(cellKey(row, col))?.incident ?? []) < 2,
  )
}

const canBlackPearlStillWork = (puzzle: PuzzleIR, key: string): boolean => {
  const lineDirections = new Set(getLineDirectionsAtCell(puzzle, key))
  if (lineDirections.size > 2) {
    return false
  }

  const candidateTurns: Array<[MasyuDirection, MasyuDirection]> = [
    ['N', 'E'],
    ['N', 'W'],
    ['S', 'E'],
    ['S', 'W'],
  ]

  return candidateTurns.some(([leftDirection, rightDirection]) => {
    const exits = new Set<MasyuDirection>([leftDirection, rightDirection])
    for (const direction of lineDirections) {
      if (!exits.has(direction)) {
        return false
      }
    }
    for (const direction of [leftDirection, rightDirection]) {
      const { first, second } = getMasyuTwoStepLine(puzzle, key, direction)
      if (
        !first ||
        !second ||
        !canLineStillBeLine(puzzle, first.lineKey) ||
        !canLineStillBeLine(puzzle, second.lineKey)
      ) {
        return false
      }
    }
    for (const direction of MASYU_DIRECTIONS) {
      if (exits.has(direction)) {
        continue
      }
      const line = getMasyuDirectionalLine(puzzle, key, direction)
      if (line?.mark === 'line') {
        return false
      }
    }
    return true
  })
}

const canWhiteSideStillTurn = (
  puzzle: PuzzleIR,
  key: string,
  direction: MasyuDirection,
): boolean => {
  const first = getMasyuDirectionalLine(puzzle, key, direction)
  if (!first || !canLineStillBeLine(puzzle, first.lineKey)) {
    return false
  }
  const straightContinuation = getMasyuDirectionalLine(
    puzzle,
    first.neighborKey,
    direction,
  )
  if (straightContinuation?.mark === 'line') {
    return false
  }
  return getMasyuTurnCandidateLines(puzzle, first.neighborKey, direction).some(
    (turn) => canLineStillBeLine(puzzle, turn.lineKey),
  )
}

const canWhitePearlStillWork = (puzzle: PuzzleIR, key: string): boolean => {
  const lineDirections = new Set(getLineDirectionsAtCell(puzzle, key))
  if (lineDirections.size > 2) {
    return false
  }

  const axes: Array<[MasyuDirection, MasyuDirection]> = [
    ['N', 'S'],
    ['E', 'W'],
  ]
  return axes.some(([leftDirection, rightDirection]) => {
    const axis = new Set<MasyuDirection>([leftDirection, rightDirection])
    for (const direction of lineDirections) {
      if (!axis.has(direction)) {
        return false
      }
    }
    for (const direction of [leftDirection, rightDirection]) {
      const line = getMasyuDirectionalLine(puzzle, key, direction)
      if (!line || !canLineStillBeLine(puzzle, line.lineKey)) {
        return false
      }
    }
    for (const direction of MASYU_DIRECTIONS) {
      if (axis.has(direction)) {
        continue
      }
      const line = getMasyuDirectionalLine(puzzle, key, direction)
      if (line?.mark === 'line') {
        return false
      }
    }
    return (
      canWhiteSideStillTurn(puzzle, key, leftDirection) ||
      canWhiteSideStillTurn(puzzle, key, rightDirection)
    )
  })
}

const detectPearlContradiction = (
  puzzle: PuzzleIR,
): MasyuTrialContradictionReason | null => {
  for (const [key, cell] of Object.entries(puzzle.cells)) {
    if (cell.clue?.kind !== 'pearl') {
      continue
    }
    const lineDirections = getLineDirectionsAtCell(puzzle, key)
    if (lineDirections.length === 2) {
      if (
        cell.clue.color === 'black' &&
        (!areMasyuDirectionsTurn(lineDirections[0], lineDirections[1]) ||
          !lineDirections.every(
            (direction) =>
              getMasyuTwoStepLine(puzzle, key, direction).second?.mark !==
              'blank',
          ))
      ) {
        return {
          kind: 'pearl-shape',
          message: `pearl-shape contradiction at ${formatMasyuCellKeyLabel(key)}: a black pearl must turn and continue straight after both exits`,
          cells: [key],
        }
      }
      if (
        cell.clue.color === 'white' &&
        !areMasyuDirectionsOpposite(lineDirections[0], lineDirections[1])
      ) {
        return {
          kind: 'pearl-shape',
          message: `pearl-shape contradiction at ${formatMasyuCellKeyLabel(key)}: a white pearl must go straight through`,
          cells: [key],
        }
      }
    }

    const possible =
      cell.clue.color === 'black'
        ? canBlackPearlStillWork(puzzle, key)
        : canWhitePearlStillWork(puzzle, key)
    if (!possible) {
      return {
        kind: 'pearl-shape',
        message: `pearl-shape contradiction at ${formatMasyuCellKeyLabel(key)}: no ${cell.clue.color} pearl continuation remains possible`,
        cells: [key],
      }
    }
  }
  return null
}

const detectLineLoopContradiction = (
  puzzle: PuzzleIR,
): MasyuTrialContradictionReason | null => {
  // The preceding degree check guarantees degree <= 2. A connected
  // component with as many edges as vertices must therefore be a cycle.
  const components = getMasyuKnownLineComponents(puzzle)
  if (components.length <= 1) return null
  const toCellIndex = (row: number, col: number) => row * puzzle.cols + col
  const lineCount = components.reduce((sum, component) => sum + component.edgeCount, 0)
  let closedLoopCount = 0
  let closedLoopLines = 0
  const contradictionLines: string[] = []
  for (const component of components) {
    const { edgeCount, vertices } = component
    if (edgeCount !== vertices.size) {
      continue
    }
    closedLoopCount += 1
    closedLoopLines += edgeCount
    for (const [lineKeyValue, line] of Object.entries(puzzle.lines)) {
      if ((line?.mark ?? 'unknown') !== 'line') {
        continue
      }
      const [left, right] = parseLineKey(lineKeyValue)
      const leftIdx = toCellIndex(left[0], left[1])
      const rightIdx = toCellIndex(right[0], right[1])
      if (vertices.has(leftIdx) && vertices.has(rightIdx)) {
        contradictionLines.push(lineKeyValue)
      }
    }
  }

  if (
    closedLoopCount > 1 ||
    (closedLoopCount === 1 && closedLoopLines < lineCount)
  ) {
    return {
      kind: 'line-loop',
      message:
        closedLoopCount > 1
          ? `line-loop contradiction: ${closedLoopCount} separate closed Masyu loops are present`
          : `line-loop contradiction: a closed Masyu loop of ${closedLoopLines} segments exists while other line segments remain outside it`,
      lines: contradictionLines,
    }
  }
  return null
}

const detectTileColorContradiction = (
  puzzle: PuzzleIR,
): MasyuTrialContradictionReason | null => {
  const conflict = buildMasyuTileParityGraph(puzzle).firstConflict
  if (!conflict) {
    return null
  }
  return {
    kind: 'tile-color',
    message:
      conflict.kind === 'relation'
        ? `tile-color contradiction at ${formatMasyuLineLabel(conflict.source)}: ${conflict.message}`
        : `tile-color contradiction at ${conflict.source}: ${conflict.message}`,
    ...(conflict.kind === 'relation'
      ? { lines: [conflict.source] }
      : { tiles: [conflict.source] }),
  }
}

export const findMasyuHardContradictionReason = (
  puzzle: PuzzleIR,
): MasyuTrialContradictionReason | null =>
  detectCellDegreeContradiction(puzzle) ??
  detectPearlContradiction(puzzle) ??
  detectLineLoopContradiction(puzzle) ??
  detectTileColorContradiction(puzzle)

export const runMasyuTrialUntilFixpoint = (
  puzzle: PuzzleIR,
  deterministicRules: Rule[],
  maxTrialSteps: number,
  deadlineMs: number,
  completedSteps = 0,
): MasyuTrialResult => {
  const startedAt = performance.now()
  // A resumed state was already checked after its last diff.
  const initialContradictionReason = completedSteps ? null : findMasyuHardContradictionReason(puzzle)
  if (initialContradictionReason) {
    return {
      contradiction: true,
      timedOut: false,
      exhausted: false,
      puzzle,
      stepsRun: 0,
      elapsedMs: Math.max(0, performance.now() - startedAt),
      contradictionReason: initialContradictionReason,
      traceSteps: [],
    }
  }

  let trial = puzzle
  const traceSteps: TrialTraceStep[] = []
  for (let stepNumber = 1; stepNumber <= maxTrialSteps; stepNumber += 1) {
    if (Date.now() > deadlineMs) {
      return {
        contradiction: false,
        timedOut: true,
        exhausted: false,
        puzzle: trial,
        stepsRun: stepNumber - 1,
        elapsedMs: Math.max(0, performance.now() - startedAt),
        traceSteps,
      }
    }
    const { nextPuzzle, step } = runNextRule(
      trial,
      deterministicRules,
      completedSteps + stepNumber,
    )
    if (!step) {
      return {
        contradiction: false,
        timedOut: false,
        exhausted: false,
        puzzle: trial,
        stepsRun: stepNumber - 1,
        elapsedMs: Math.max(0, performance.now() - startedAt),
        traceSteps,
      }
    }
    trial = nextPuzzle
    traceSteps.push({
      ruleId: step.ruleId,
      ruleName: step.ruleName,
      message: step.message,
      diffs: step.diffs,
      affectedCells: step.affectedCells,
      affectedEdges: step.affectedEdges,
      affectedLines: step.affectedLines,
      affectedTiles: step.affectedTiles,
      affectedSectors: step.affectedSectors,
    })
    // The previous state passed all checks. Tile-only steps cannot
    // change degrees, pearl viability or the known line components.
    const contradictionReason = step.diffs.every(diff => diff.kind === 'tile')
      ? detectTileColorContradiction(trial)
      : findMasyuHardContradictionReason(trial)
    if (contradictionReason) {
      return {
        contradiction: true,
        timedOut: false,
        exhausted: false,
        puzzle: trial,
        stepsRun: stepNumber,
        elapsedMs: Math.max(0, performance.now() - startedAt),
        contradictionReason,
        traceSteps,
      }
    }
  }

  return {
    contradiction: false,
    timedOut: false,
    exhausted: true,
    puzzle: trial,
    stepsRun: maxTrialSteps,
    elapsedMs: Math.max(0, performance.now() - startedAt),
    traceSteps,
  }
}
