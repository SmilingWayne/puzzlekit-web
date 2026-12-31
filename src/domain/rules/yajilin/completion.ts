import { cellKey, getCellLineKeys, parseLineKey } from '../../ir/keys'
import type { PuzzleIR } from '../../ir/types'
import type { CompletionReport } from '../completion'

// Validate the original full rays and walk the actual loop independently
// of the solver's shortened equations, parity and path data structures.
export function analyzeYajilinCompletion(puzzle: PuzzleIR): CompletionReport {
  const { rows, cols, cells, lines } = puzzle
  const reasons = new Set<string>()
  const paths = new Map<string, string[]>()
  let unknownCells = 0,
    blackCells = 0,
    lineUnits = 0,
    blankUnits = 0
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const key = cellKey(r, c)
      const cell = cells[key]
      const links = getCellLineKeys(r, c, rows, cols).filter(
        (k) => lines[k]?.mark === 'line',
      )
      const label = 'R' + (r + 1) + 'C' + (c + 1)
      if (cell?.clue?.kind === 'arrow') {
        if (links.length || cell.fill)
          reasons.add('A clue cell is occupied at ' + label + '.')
        const { direction, value } = cell.clue
        if (value === undefined) continue
        const directions: Record<string, number[]> = {
          up: [-1, 0],
          down: [1, 0],
          left: [0, -1],
          right: [0, 1],
        }
        const delta = directions[direction]
        if (!delta) {
          reasons.add('Missing direction at ' + label + '.')
          continue
        }
        const [dr, dc] = delta
        let count = 0,
          open = 0
        for (
          let y = r + dr, x = c + dc;
          y >= 0 && x >= 0 && y < rows && x < cols;
          y += dr, x += dc
        ) {
          const target = cells[cellKey(y, x)]
          if (target?.fill === 'black') count++
          else if (!target?.fill && !target?.clue) open++
        }
        if (count > value || count + open < value)
          reasons.add(
            'Arrow at ' +
              label +
              ' needs ' +
              value +
              ' black cells and currently sees ' +
              count +
              '.',
          )
      } else if (cell?.fill === 'black') {
        blackCells++
        if (links.length)
          reasons.add('A line touches a black cell at ' + label + '.')
        if (
          cells[cellKey(r - 1, c)]?.fill === 'black' ||
          cells[cellKey(r, c - 1)]?.fill === 'black'
        )
          reasons.add('Black cells touch at ' + label + '.')
      } else if (cell?.fill === 'white') {
        if (links.length !== 2)
          reasons.add('Each white cell must have exactly two lines.')
        paths.set(
          key,
          links.map(
            (k) =>
              parseLineKey(k)
                .map((pair) => cellKey(...pair))
                .find((other) => other !== key)!,
          ),
        )
      } else unknownCells++
    }
  for (const { mark } of Object.values(lines)) {
    if (mark === 'line') lineUnits++
    if (mark === 'blank') blankUnits++
  }
  const totalUnits = rows * (cols - 1) + cols * (rows - 1)
  const decidedUnits = lineUnits + blankUnits
  const unknownUnits = totalUnits - decidedUnits
  if (unknownCells) reasons.add(unknownCells + ' cells still need a color.')
  if (unknownUnits) reasons.add(unknownUnits + ' links are undecided.')
  const reached = new Set<string>()
  const stack = [...paths.keys()].slice(0, 1)
  while (stack.length) {
    const key = stack.pop()!
    if (reached.has(key)) continue
    reached.add(key)
    stack.push(...(paths.get(key) ?? []))
  }
  if (!paths.size || reached.size !== paths.size)
    reasons.add('The white cells must form one connected loop.')
  return {
    status: reasons.size ? 'stalled' : 'solved',
    reasons: [...reasons],
    stats: {
      unitLabel: 'Lines',
      totalUnits,
      lineUnits,
      blankUnits,
      unknownUnits,
      decidedUnits,
      decidedRatio: totalUnits ? decidedUnits / totalUnits : 0,
      blackCells,
      whiteCells: paths.size,
      unknownCells,
    },
  }
}
