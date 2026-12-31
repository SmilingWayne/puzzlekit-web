import { cellKey, parseCellKey } from '../../../ir/keys'
import type { EdgeDiff, Rule } from '../../types'
import { getEdgeAdjacentCellKeys } from './shared'

// One bit per face, bit zero for the constant. Outside has color zero.
// Keep the source clues alongside each equation so a deduction can be replayed.
type Row = { bits: bigint; sources: bigint }
const pivot = (bits: bigint) => bits & -bits

export const clueParityRule: Rule = {
  id: 'clue-parity',
  name: 'Clue Parity',
  apply(puzzle) {
    const { rows, cols } = puzzle
    const faces = new Map<string, bigint>()
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        faces.set(cellKey(r, c), 2n << BigInt(r * cols + c))
      }
    }
    const edgeBits = (key: string) => {
      const [a, b] = getEdgeAdjacentCellKeys(puzzle, key)
      return faces.get(a)! ^ (faces.get(b) ?? 0n)
    }
    const basis = new Map<bigint, Row>()
    function reduce(bits: bigint, sources = 0n): Row {
      while (bits > 1n) {
        const row = basis.get(pivot(bits & ~1n))
        if (!row) break
        bits ^= row.bits
        sources ^= row.sources
      }
      return { bits, sources }
    }
    function insert(bits: bigint, sources = 0n) {
      const row = reduce(bits, sources)
      if (row.bits > 1n) basis.set(pivot(row.bits & ~1n), row)
      return row.bits !== 1n
    }

    for (const key in puzzle.edges) {
      const mark = puzzle.edges[key].mark
      if (
        mark !== 'unknown' &&
        !insert(edgeBits(key) ^ (mark === 'line' ? 1n : 0n))
      )
        return null
    }
    // The center color occurs four times and cancels in the clue's XOR.
    const clues: string[] = []
    const face = (r: number, c: number) => faces.get(cellKey(r, c)) ?? 0n
    for (const key in puzzle.cells) {
      const clue = puzzle.cells[key].clue
      if (clue?.kind !== 'number' || clue.value === '?') continue
      const [r, c] = parseCellKey(key)
      const bits =
        face(r - 1, c) ^ face(r + 1, c) ^ face(r, c - 1) ^ face(r, c + 1)
      if (!insert(bits ^ BigInt(clue.value % 2), 1n << BigInt(clues.length)))
        return null
      clues.push(key)
    }
    const diffs: EdgeDiff[] = []
    let used = 0n
    for (const key in puzzle.edges) {
      if (puzzle.edges[key].mark !== 'unknown') continue
      const { bits, sources } = reduce(edgeBits(key))
      if (bits > 1n) continue
      used |= sources
      diffs.push({
        kind: 'edge',
        edgeKey: key,
        from: 'unknown',
        to: bits ? 'line' : 'blank',
      })
    }
    if (!diffs.length) return null
    return {
      message:
        'Combine the highlighted clue parities with known edges. Repeated colors cancel. An odd difference forces a line and an even difference forces a cross.',
      affectedCells: clues.filter((_, i) => (used & (1n << BigInt(i))) !== 0n),
      diffs,
    }
  },
}
