import { expect } from 'vitest'
import { cellKey, lineKey, tileKey } from '../../../ir/keys'
import type { LineMark, PuzzleIR } from '../../../ir/types'
import type { Rule, RuleDiff } from '../../types'

export const markLine = (
  puzzle: PuzzleIR,
  key: string,
  mark: LineMark,
): void => {
  puzzle.lines[key] = { ...puzzle.lines[key], mark }
}

export const addPearl = (
  puzzle: PuzzleIR,
  row: number,
  col: number,
  color: 'white' | 'black',
): void => {
  puzzle.cells[cellKey(row, col)] = { clue: { kind: 'pearl', color } }
}

export const fillAllTiles = (
  puzzle: PuzzleIR,
  fill: 'green' | 'yellow',
): void => {
  for (let row = 0; row <= puzzle.rows; row += 1) {
    for (let col = 0; col <= puzzle.cols; col += 1) {
      puzzle.tiles[tileKey(row, col)] = { fill }
    }
  }
}

export const getLineDegree = (
  puzzle: PuzzleIR,
  row: number,
  col: number,
): number =>
  [
    row > 0 ? lineKey([row - 1, col], [row, col]) : null,
    row < puzzle.rows - 1 ? lineKey([row, col], [row + 1, col]) : null,
    col > 0 ? lineKey([row, col - 1], [row, col]) : null,
    col < puzzle.cols - 1 ? lineKey([row, col], [row, col + 1]) : null,
  ].filter((key) => key !== null && puzzle.lines[key]?.mark === 'line').length

export const expectLineDiffs = (
  diffs: RuleDiff[] | undefined,
  expected: Record<string, LineMark>,
): void => {
  expect(
    Object.fromEntries(
      (diffs ?? []).map((diff) => [
        diff.kind === 'line' ? diff.lineKey : '',
        diff.kind === 'line' ? diff.to : '',
      ]),
    ),
  ).toEqual(expected)
}

export const forceTrialLines = (trigger: string, lines: string[]): Rule => ({
  id: 'test-force-lines',
  name: 'Force trial lines',
  apply(trial) {
    if (
      trial.lines[trigger].mark !== 'line' ||
      lines.some((key) => trial.lines[key].mark !== 'unknown')
    )
      return null
    return {
      message: 'Force trial lines',
      diffs: lines.map((lineKey) => ({
        kind: 'line',
        lineKey,
        from: 'unknown',
        to: 'line',
      })),
      affectedCells: [],
      affectedLines: lines,
    }
  },
})

export const markRectLoop = (
  puzzle: PuzzleIR,
  top: number,
  left: number,
  bottom: number,
  right: number,
): void => {
  for (let col = left; col < right; col += 1) {
    markLine(puzzle, lineKey([top, col], [top, col + 1]), 'line')
    markLine(puzzle, lineKey([bottom, col], [bottom, col + 1]), 'line')
  }
  for (let row = top; row < bottom; row += 1) {
    markLine(puzzle, lineKey([row, left], [row + 1, left]), 'line')
    markLine(puzzle, lineKey([row, right], [row + 1, right]), 'line')
  }
}
