import { lineKey } from './keys'
import type { PuzzleIR } from './types'

export const createCenterLines = (
  rows: number,
  cols: number,
): PuzzleIR['lines'] => {
  const lines: PuzzleIR['lines'] = {}
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      lines[lineKey([r, c], [r, c + 1])] = { mark: 'unknown' }
    }
  }
  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      lines[lineKey([r, c], [r + 1, c])] = { mark: 'unknown' }
    }
  }
  return lines
}
