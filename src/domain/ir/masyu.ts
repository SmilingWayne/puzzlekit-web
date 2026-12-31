import { createCenterLines } from './centerLines'
import { tileKey } from './keys'
import { defaultPuzzleIR, type PuzzleIR } from './types'

export const createMasyuPuzzle = (rows: number, cols: number): PuzzleIR => {
  const puzzle = defaultPuzzleIR()
  puzzle.puzzleType = 'masyu'
  puzzle.title = 'masyu'
  puzzle.rows = rows
  puzzle.cols = cols
  puzzle.margins = [0, 0, 0, 0]

  puzzle.lines = createCenterLines(rows, cols)
  for (let r = 0; r <= rows; r += 1) {
    for (let c = 0; c <= cols; c += 1) {
      puzzle.tiles[tileKey(r, c)] = {}
    }
  }

  return puzzle
}
