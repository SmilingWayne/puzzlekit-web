import { cellKey } from '../ir/keys'
import type { PuzzleIR } from '../ir/types'
import { createYajilinPuzzle } from '../ir/yajilin'
import { parsePuzzlinkPath, PUZZLINK_MAX_GRID_SIZE } from './puzzlink/path'

export class MissingYajilinArrowError extends Error {}

const directions = ['none', 'up', 'down', 'left', 'right']

export const parseYajilin = (input: string): PuzzleIR => {
  // "b" only changes how clues are drawn. "o" (outside) changes the rules.
  const path = parsePuzzlinkPath(input)
  const match =
    /^(?:yajilin|yajirin)\/(?:v:\/)?(b\/)?([1-9]\d*)\/([1-9]\d*)\/([0-9a-z.]+)\/?$/.exec(
      path,
    )
  if (!match) throw new Error('Expected a standard puzz.link Yajilin puzzle.')
  const [, display, width, height, body] = match
  const cols = Number(width)
  const rows = Number(height)
  if (Math.max(rows, cols) > PUZZLINK_MAX_GRID_SIZE) {
    throw new Error('Yajilin grid exceeds the supported size.')
  }

  const puzzle = createYajilinPuzzle(rows, cols)
  puzzle.source = 'puzz.link'
  puzzle.metadata.originalUrl = input
  if (display) puzzle.metadata.yajilinDisplay = 'b'

  let index = 0
  for (let cursor = 0; cursor < body.length; ) {
    if (index >= rows * cols) throw new Error('Excess Yajilin puzzle data.')
    const code = Number.parseInt(body[cursor++], 36)
    if (code >= 10) {
      index += code - 9
      continue
    }
    // ArrowNumber16 uses direction + 5 for two hexadecimal digits.
    const length = code < 5 ? 1 : 2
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
        (code === 0 || !Number.isInteger(value) || value < 0 || value > 255))
    ) {
      throw new Error('Invalid Yajilin arrow clue.')
    }
    body +=
      value === undefined
        ? code + '.'
        : code + (value >= 16 ? 5 : 0) + value.toString(16)
  }
  const flag = puzzle.metadata.yajilinDisplay === 'b' ? 'b/' : ''
  // pzpr protects a final question-mark token against punctuation stripping.
  if (body.endsWith('.')) body += '/'
  return `https://puzz.link/p?yajilin/${flag}${cols}/${rows}/${body}`
}
