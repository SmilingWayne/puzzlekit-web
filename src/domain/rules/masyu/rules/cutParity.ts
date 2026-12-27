import { lineKey, parseTileKey, tileKey } from '../../../ir/keys'
import type { PuzzleIR } from '../../../ir/types'
import type { Rule } from '../../types'
import { createMasyuLineDecisionCollector } from './decisionCollector'
import { getMasyuLineTileRelation, getStepTileParityGraph } from './tileParity'

// A path of decided tile adjacencies plus the unknown segment forms a cut.
// Recover a short witness only on a hit, so replay can show the actual count.
const traceCut = (puzzle: PuzzleIR, start: string, end: string) => {
  const queue = [start]
  const parent = new Map<string, string>([[start, start]])
  const crossings = new Map<string, string>()
  for (const key of queue) {
    if (key === end) break
    const [r, c] = parseTileKey(key)
    const neighbors = [
      [tileKey(r - 1, c), lineKey([r - 1, c - 1], [r - 1, c])],
      [tileKey(r + 1, c), lineKey([r, c - 1], [r, c])],
      [tileKey(r, c - 1), lineKey([r - 1, c - 1], [r, c - 1])],
      [tileKey(r, c + 1), lineKey([r - 1, c], [r, c])],
    ]
    for (const [next, segment] of neighbors) {
      if (parent.has(next)) continue
      const mark = puzzle.lines[segment]?.mark
      if (mark !== 'line' && mark !== 'blank') continue
      parent.set(next, key)
      if (mark === 'line') crossings.set(next, segment)
      queue.push(next)
    }
  }

  const tiles = [end]
  const lines: string[] = []
  for (let key = end; key !== start; ) {
    const previous = parent.get(key)
    if (!previous) return null
    const crossing = crossings.get(key)
    if (crossing) lines.push(crossing)
    tiles.push(previous)
    key = previous
  }
  return { tiles, lines }
}

export const createMasyuCutParityRule = (): Rule => ({
  id: 'masyu-cut-parity',
  name: 'Masyu Cut Parity',
  apply: (puzzle, context) => {
    const graph = getStepTileParityGraph(puzzle, context)
    const decisions = createMasyuLineDecisionCollector(puzzle, { guardLineDegree: true })
    for (const [key, state] of Object.entries(puzzle.lines)) {
      if (state.mark !== 'unknown') continue
      const relation = getMasyuLineTileRelation(puzzle, key)
      if (!relation) continue
      const { leftTile, rightTile } = relation
      const a = graph.find(leftTile)
      const b = graph.find(rightTile)
      // Anchored components already have a dedicated color-line rule.
      if (
        a.root !== b.root ||
        graph.inconsistentRoots.has(a.root) ||
        graph.anchorColors.has(a.root)
      ) {
        continue
      }
      const mark = a.parity === b.parity ? 'blank' : 'line'
      if (!decisions.add(key, mark)) continue
      const cut = traceCut(puzzle, leftTile, rightTile)
      if (!cut) return null
      const count = cut.lines.length
      const crossings = count === 1 ? '1 known crossing' : `${count} known crossings`
      const action = mark === 'line' ? 'draw' : 'cross out'
      return {
        message: `The loop must cross the highlighted boundary an even number of times. With ${crossings}, ${action} the last opening ${decisions.firstLineLabel()}.`,
        diffs: decisions.diffs(),
        affectedCells: [],
        affectedTiles: cut.tiles,
        affectedLines: [key, ...cut.lines],
      }
    }
    return null
  },
})
