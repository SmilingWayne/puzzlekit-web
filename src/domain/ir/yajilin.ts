import { createCenterLines } from './centerLines'
import { defaultPuzzleIR, type PuzzleIR } from './types'

export const createYajilinPuzzle = (rows: number, cols: number): PuzzleIR => ({
  ...defaultPuzzleIR(),
  puzzleType: 'yajilin',
  title: 'yajilin',
  rows,
  cols,
  lines: createCenterLines(rows, cols),
})
