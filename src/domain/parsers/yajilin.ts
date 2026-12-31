import { cellKey } from '../ir/keys'
import type { PuzzleIR } from '../ir/types'
import { createYajilinPuzzle } from '../ir/yajilin'
import { parsePuzzlinkPath } from './puzzlink/path'

export class MissingYajilinArrowError extends Error {}

// Long strips have the same cell budget as the other families' 100 × 100 grids.
export const validYajilinSize = (cols: number, rows: number): boolean =>
  [cols, rows].every((n) => Number.isInteger(n) && n >= 2 && n <= 1000) &&
  cols * rows <= 10000

const directions = ['none', 'up', 'down', 'left', 'right']

export const parseYajilin = (input: string): PuzzleIR => {
  // "b" only changes how clues are drawn. "o" (outside) changes the rules.
  const path = parsePuzzlinkPath(input)
  const match =
    /^(?:yajilin|yajirin)\/(?:v:\/)?(b\/)?([1-9]\d*)\/([1-9]\d*)\/([0-9a-z.-]+)\/?$/.exec(
      path,
    )
  if (!match) throw new Error('Expected a standard puzz.link Yajilin puzzle.')
  const [, display, width, height, body] = match
  const cols = Number(width)
  const rows = Number(height)
  if (!validYajilinSize(cols, rows)) {
    throw new Error(
      'Yajilin requires sides of 2 to 1000 and at most 10,000 cells.',
    )
  }

  const puzzle = createYajilinPuzzle(rows, cols)
  puzzle.source = 'puzz.link'
  puzzle.metadata.originalUrl = input
  if (display) puzzle.metadata.yajilinDisplay = 'b'

  let index = 0
  for (let cursor = 0; cursor < body.length; ) {
    if (index >= rows * cols) throw new Error('Excess Yajilin puzzle data.')
    const extended = body[cursor] === '-'
    if (extended) cursor++
    const code = Number.parseInt(body[cursor++], 36)
    if (extended && !(code >= 1 && code <= 4))
      throw new Error('Invalid Yajilin arrow direction.')
    if (code >= 10) {
      index += code - 9
      continue
    }
    // ArrowNumber16 uses direction + 5 for two hex digits, or '-' and
    // the original direction for three digits on long strips.
    const length = extended ? 3 : code < 5 ? 1 : 2
    const digits = body.slice(cursor, cursor + length)
    cursor += length
    const unknown = length === 1 && digits === '.'
    if (
      !Number.isInteger(code) ||
      digits.length !== length ||
      (!unknown && !/^[0-9a-f]+$/.test(digits))
    ) {
      throw new Error('Malformed Yajilin arrow clue.')
    }
    const direction = directions[code % 5]
    if (direction === 'none' && !unknown) {
      throw new MissingYajilinArrowError(
        'Numbered Yajilin clues require an arrow.',
      )
    }
    const key = cellKey(Math.floor(index / cols), index % cols)
    puzzle.cells[key] = {
      clue: unknown
        ? { kind: 'arrow', direction }
        : { kind: 'arrow', direction, value: Number.parseInt(digits, 16) },
    }
    index++
  }
  if (index !== rows * cols)
    throw new Error('Yajilin data does not match the grid size.')
  return puzzle
}

export const encodeYajilin = (puzzle: PuzzleIR): string => {
  if (puzzle.puzzleType !== 'yajilin')
    throw new Error('Expected a Yajilin puzzle.')
  const { rows, cols } = puzzle
  let body = ''
  let skip = 0
  for (let i = 0; i < rows * cols; i++) {
    const clue = puzzle.cells[cellKey(Math.floor(i / cols), i % cols)]?.clue
    if (!clue) {
      skip++
      if (skip < 26 && i + 1 < rows * cols) continue
    }
    if (skip) body += (skip + 9).toString(36)
    skip = 0
    if (!clue) continue
    if (clue.kind !== 'arrow') throw new Error('Expected a Yajilin arrow clue.')
    const code = directions.indexOf(clue.direction)
    const value = clue.value
    if (
      code < 0 ||
      (value !== undefined &&
        (code === 0 || !Number.isInteger(value) || value < 0 || value > 4095))
    ) {
      throw new Error('Invalid Yajilin arrow clue.')
    }
    if (value === undefined) body += code + '.'
    else if (value >= 256) body += '-' + code + value.toString(16)
    else body += code + (value >= 16 ? 5 : 0) + value.toString(16)
  }
  const flag = puzzle.metadata.yajilinDisplay === 'b' ? 'b/' : ''
  // pzpr protects a final question-mark token against punctuation stripping.
  if (body.endsWith('.')) body += '/'
  return `https://puzz.link/p?yajilin/${flag}${cols}/${rows}/${body}`
}
