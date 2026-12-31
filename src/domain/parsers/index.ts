import type { PuzzleIR } from '../ir/types'
import { penpaAdapter } from './penpa'
import { detectPuzzle } from './detect'
import { puzzleRegistry } from '../plugins/registry'

export type ParserFormat = 'puzzlink' | 'penpa'

export const parsePuzzleFromUrl = (input: string): PuzzleIR => {
  if (input.includes('penpa-edit')) {
    return penpaAdapter.decode(input)
  }
  const [result] = detectPuzzle(input)
  if (!result) throw new Error('Unsupported or invalid puzzle URL.')
  return result.puzzle
}

export const encodePuzzleToUrl = (
  puzzle: PuzzleIR,
  format: ParserFormat,
): string => {
  if (format === 'penpa') {
    return penpaAdapter.encode(puzzle)
  }
  const plugin = puzzleRegistry.get(puzzle.puzzleType)
  if (!plugin) throw new Error('Unsupported puzzle type.')
  return plugin.encode(puzzle)
}
