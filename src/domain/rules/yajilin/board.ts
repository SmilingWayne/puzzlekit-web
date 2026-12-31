import { cellKey, lineKey } from '../../ir/keys'
import type { PuzzleIR } from '../../ir/types'
import type { RuleDiff } from '../types'

// One dense vector. Cell slots come first, followed by centre-to-centre
// links. A trial copies only this vector and shares the immutable geometry.
export const WHITE = 1,
  BLACK = 2,
  CLUE = 3
export const LINE = 1,
  BLANK = 2
export type Link = {
  id: number
  a: number
  b: number
  left: number
  right: number
}
export type Ray = {
  origin: number
  end?: number
  cells: number[]
  count: number
}
export type Board = ReturnType<typeof readBoard>

function geometry(rows: number, cols: number) {
  const size = rows * cols
  const keys: string[] = []
  const labels: string[] = []
  const incident = Array.from({ length: size }, (): Link[] => [])
  const links: Link[] = []
  const face = (r: number, c: number) =>
    r < 0 || c < 0 || r >= rows - 1 || c >= cols - 1
      ? 0
      : 1 + r * (cols - 1) + c
  function add(idA: number, idB: number, left: number, right: number) {
    const id = size + links.length
    const key = lineKey(
      [Math.floor(idA / cols), idA % cols],
      [Math.floor(idB / cols), idB % cols],
    )
    keys[id] = key
    const link = { id, a: idA, b: idB, left, right }
    incident[idA].push(link)
    incident[idB].push(link)
    links.push(link)
  }
  for (let i = 0; i < size; i++) {
    const r = Math.floor(i / cols),
      c = i % cols
    keys[i] = cellKey(r, c)
    labels[i] = 'R' + (r + 1) + 'C' + (c + 1)
    if (c + 1 < cols) add(i, i + 1, face(r - 1, c), face(r, c))
    if (r + 1 < rows) add(i, i + cols, face(r, c - 1), face(r, c))
  }
  return {
    rows,
    cols,
    size,
    keys,
    labels,
    incident,
    links,
    faceCount: 1 + (rows - 1) * (cols - 1),
  }
}

// Keep just the last grid topology. Neither clues nor player decisions
// are retained across calls, even when two puzzles share dimensions.
let lastGrid: ReturnType<typeof geometry> | undefined
export function readBoard(puzzle: PuzzleIR) {
  const { rows, cols } = puzzle
  if (lastGrid?.rows !== rows || lastGrid.cols !== cols)
    lastGrid = geometry(rows, cols)
  const { size, keys, links } = lastGrid
  const values = new Uint8Array(3 * size - rows - cols)
  const rays: Ray[] = []
  const directions: Record<string, number[]> = {
    up: [-1, 0],
    down: [1, 0],
    left: [0, -1],
    right: [0, 1],
  }
  for (const { id } of links) {
    const mark = puzzle.lines[keys[id]]?.mark
    values[id] = mark === 'line' ? LINE : mark === 'blank' ? BLANK : 0
  }
  // Subtract the next co-directed clue. The shortened equations are
  // equivalent to the full rays, including when a different clue intervenes.
  for (let i = 0; i < size; i++) {
    const cell = puzzle.cells[keys[i]]
    const clue = cell?.clue
    if (clue?.kind === 'arrow') {
      values[i] = CLUE
    } else
      values[i] =
        cell?.fill === 'black' ? BLACK : cell?.fill === 'white' ? WHITE : 0
    if (clue?.kind !== 'arrow' || clue.value === undefined) continue
    const [dr, dc] = directions[clue.direction] ?? [0, 0]
    if (!dr && !dc) continue
    const ray: Ray = { origin: i, cells: [], count: clue.value }
    let r = Math.floor(i / cols) + dr,
      c = (i % cols) + dc
    for (; r >= 0 && r < rows && c >= 0 && c < cols; r += dr, c += dc) {
      const j = r * cols + c
      const next = puzzle.cells[keys[j]]?.clue
      if (
        next?.kind === 'arrow' &&
        next.direction === clue.direction &&
        next.value !== undefined
      ) {
        ray.count -= next.value
        ray.end = j
        break
      }
      ray.cells.push(j)
    }
    rays.push(ray)
  }
  return { ...lastGrid, rays, values }
}

export function asDiff(board: Board, id: number, v: number): RuleDiff {
  if (id < board.size)
    return {
      kind: 'cell',
      cellKey: board.keys[id],
      fromFill: null,
      toFill: v === WHITE ? 'white' : 'black',
    }
  return {
    kind: 'line',
    lineKey: board.keys[id],
    from: 'unknown',
    to: v === LINE ? 'line' : 'blank',
  }
}

export type Change = [slot: number, value: number]
export type Deduction = {
  changes: Change[]
  focus: number[]
  message: string
  conflict?: string
}
export function contradiction(
  kind: string,
  focus: number[],
  message: string,
): Deduction {
  return { conflict: kind, focus, message, changes: [] }
}
