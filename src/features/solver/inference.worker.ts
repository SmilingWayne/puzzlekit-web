import { puzzleRegistry } from '../../domain/plugins/registry'
import { runNextRule } from '../../domain/rules/engine'
import type { PuzzleIR } from '../../domain/ir/types'

// One worker per run. Only the first request needs a full board.
let board: PuzzleIR
self.onmessage = ({
  data,
}: {
  data: { initial?: PuzzleIR; index: number }
}) => {
  if (data.initial) board = data.initial
  const plugin = puzzleRegistry.get(board.puzzleType)
  if (!plugin) throw new Error('Unsupported puzzle')
  const result = runNextRule(board, plugin.getRules(), data.index)
  board = result.nextPuzzle
  self.postMessage(result.step)
}
