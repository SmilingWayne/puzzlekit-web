import { decodeSlitherFromPuzzlink } from '../../../parsers/puzzlink'
import { runNextRule } from '../../engine'
import type { CellDiff, EdgeDiff, Rule, RuleStep } from '../../types'
import { cellKey } from '../../../ir/keys'
import type { PuzzleIR } from '../../../ir/types'
import { slitherRules } from '../rules'

export const setClue = (
  puzzle: PuzzleIR,
  row: number,
  col: number,
  value: number,
): void => {
  puzzle.cells[cellKey(row, col)] = {
    clue: { kind: 'number', value },
  }
}

export const getEdgeDiffKeys = (result: ReturnType<Rule['apply']>): string[] =>
  result?.diffs.flatMap((diff) =>
    diff.kind === 'edge' ? [diff.edgeKey] : [],
  ) ?? []

export function getSlitherRule(id: string) {
  const rule = slitherRules.find((rule) => rule.id === id)
  if (!rule) throw new Error(`Missing Slitherlink rule: ${id}`)
  return rule
}

export const edgeDiff = (edgeKey: string, to: 'line' | 'blank'): EdgeDiff => ({
  kind: 'edge',
  edgeKey,
  from: 'unknown',
  to,
})

export const cellDiff = (
  row: number,
  col: number,
  toFill: 'green' | 'yellow',
): CellDiff => ({
  kind: 'cell',
  cellKey: cellKey(row, col),
  fromFill: null,
  toFill,
})

export function solveUntil(
  url: string,
  limit: number,
  rules = slitherRules,
  matches?: (step: RuleStep) => boolean,
) {
  let puzzle = decodeSlitherFromPuzzlink(url)
  for (let n = 1; n <= limit; n++) {
    const { step, nextPuzzle } = runNextRule(puzzle, rules, n)
    if (!step) break
    puzzle = nextPuzzle
    if (matches?.(step)) return { puzzle, step, stepNumber: n }
  }
  return { puzzle, step: null, stepNumber: null }
}
