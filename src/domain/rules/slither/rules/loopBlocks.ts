import { getCellEdgeKeys, parseCellKey, parseEdgeKey } from '../../../ir/keys'
import type { EdgeDiff, Rule } from '../../types'

type Arc = { to: number; key: string }

// Iterative Tarjan traversal. A child with no back edge above its parent
// finishes a vertex-biconnected block, including the edge to its parent.
function* blocks(graph: Arc[][]) {
  const order = new Int32Array(graph.length)
  const low = new Int32Array(graph.length)
  const edges: string[] = []
  let time = 0
  for (let root = 0; root < graph.length; root++) {
    if (order[root] || !graph[root].length) continue
    order[root] = low[root] = ++time
    const stack = [{ vertex: root, next: 0, start: 0 }]
    while (stack.length) {
      const frame = stack[stack.length - 1]
      const v = frame.vertex
      const parent = stack[stack.length - 2]?.vertex
      const arc = graph[v][frame.next++]
      if (!arc) {
        stack.pop()
        if (!stack.length) continue
        low[parent] = Math.min(low[parent], low[v])
        if (low[v] >= order[parent]) {
          const block = edges.splice(frame.start)
          if (block.length >= 4) yield new Set(block)
        }
      } else if (!order[arc.to]) {
        order[arc.to] = low[arc.to] = ++time
        stack.push({ vertex: arc.to, next: 0, start: edges.length })
        edges.push(arc.key)
      } else if (arc.to !== parent && order[arc.to] < order[v]) {
        low[v] = Math.min(low[v], order[arc.to])
        edges.push(arc.key)
      }
    }
  }
}

export const loopBlocksRule: Rule = {
  id: 'loop-blocks',
  name: 'Single Loop Blocks',
  apply(puzzle) {
    const stride = puzzle.cols + 1
    const graph: Arc[][] = Array.from(
      { length: stride * (puzzle.rows + 1) },
      () => [],
    )
    const lines: string[] = []
    const unknown: string[] = []
    for (const key in puzzle.edges) {
      const mark = puzzle.edges[key].mark
      if (mark === 'blank') continue
      const [[r, c], [y, x]] = parseEdgeKey(key)
      const u = r * stride + c,
        v = y * stride + x
      graph[u].push({ to: v, key })
      graph[v].push({ to: u, key })
      if (mark === 'line') lines.push(key)
      else unknown.push(key)
    }
    const possible = new Set<string>()
    const witnesses = new Set<string>()
    for (const block of blocks(graph)) {
      if (!lines.every((key) => block.has(key))) continue
      let fits = true
      for (const key in puzzle.cells) {
        const clue = puzzle.cells[key].clue
        if (clue?.kind !== 'number' || clue.value === '?' || !clue.value)
          continue
        const available = getCellEdgeKeys(...parseCellKey(key)).filter((edge) =>
          block.has(edge),
        )
        if (available.length < clue.value) {
          witnesses.add(key)
          fits = false
          break
        }
      }
      if (fits) for (const key of block) possible.add(key)
    }
    if (!possible.size) return null
    const diffs: EdgeDiff[] = unknown
      .filter((key) => !possible.has(key))
      .map((edgeKey) => ({
        kind: 'edge',
        edgeKey,
        from: 'unknown',
        to: 'blank',
      }))
    if (!diffs.length) return null
    return {
      message:
        'A loop cannot pass through a cut vertex twice. Cross out edges outside every block that can hold all drawn lines and supply every clue.',
      affectedCells: [...witnesses],
      diffs,
    }
  },
}
