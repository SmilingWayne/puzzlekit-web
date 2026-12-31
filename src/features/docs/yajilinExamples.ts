import { cellKey, getCellLineKeys, lineKey } from '../../domain/ir/keys'
import { createYajilinPuzzle } from '../../domain/ir/yajilin'
import type { CellCoord } from '../../domain/ir/types'
import type { RuleDiff } from '../../domain/rules/types'
import type { RuleExampleData } from './ruleExamples'

const fill = (
  row: number,
  col: number,
  toFill: 'white' | 'black',
): RuleDiff => ({
  kind: 'cell',
  cellKey: cellKey(row, col),
  fromFill: null,
  toFill,
})
const line = (a: CellCoord, b: CellCoord, to: 'line' | 'blank'): RuleDiff => ({
  kind: 'line',
  lineKey: lineKey(a, b),
  from: 'unknown',
  to,
})

function arrows(...clues: [col: number, value: number][]) {
  const puzzle = createYajilinPuzzle(5, 5)
  for (const [col, value] of clues) {
    puzzle.cells[cellKey(2, col)] = {
      clue: { kind: 'arrow', direction: 'right', value },
    }
  }
  return puzzle
}

const blocked = getCellLineKeys(1, 1, 3, 3).map(
  (key): RuleDiff => ({
    kind: 'line',
    lineKey: key,
    from: 'unknown',
    to: 'blank',
  }),
)
const centerClue = createYajilinPuzzle(3, 3)
centerClue.cells[cellKey(1, 1)] = {
  clue: { kind: 'arrow', direction: 'right', value: 0 },
}

export const yajilinExamples: Record<string, RuleExampleData> = {
  'yajilin:yajilin-blocked': {
    cases: [
      {
        id: 'clue-cell',
        title: 'Clue cell',
        puzzle: centerClue,
        after: blocked,
        explanation:
          'The loop must go around the arrow, even when its count is zero.',
      },
      {
        id: 'black-cell',
        title: 'Black cell',
        puzzle: createYajilinPuzzle(3, 3),
        before: [fill(1, 1, 'black')],
        after: blocked,
        explanation: 'Cross out all four connections to the black cell.',
      },
    ],
  },
  'yajilin:yajilin-adjacency': {
    cases: [
      {
        id: 'four-neighbors',
        puzzle: createYajilinPuzzle(3, 3),
        before: [fill(1, 1, 'black')],
        after: [
          fill(0, 1, 'white'),
          fill(1, 0, 'white'),
          fill(1, 2, 'white'),
          fill(2, 1, 'white'),
        ],
        explanation:
          'Mark the four side neighbors white. This rule leaves the diagonals open.',
      },
    ],
  },
  'yajilin:yajilin-arrow': {
    cases: [
      {
        id: 'zero',
        title: 'No black cells',
        puzzle: arrows([1, 0]),
        after: [fill(2, 2, 'white'), fill(2, 3, 'white'), fill(2, 4, 'white')],
        explanation: 'The zero makes all three cells to its right white.',
      },
      {
        id: 'alternating',
        title: 'Two in three',
        puzzle: arrows([1, 2]),
        after: [fill(2, 2, 'black'), fill(2, 3, 'white'), fill(2, 4, 'black')],
        explanation: 'Only the two ends can both be black without touching.',
      },
      {
        id: 'pair',
        title: 'One in two',
        puzzle: arrows([2, 1]),
        after: [line([2, 3], [2, 4], 'blank')],
        explanation:
          'One of the two cells must be black. No line can join them.',
      },
      {
        id: 'equal-arrows',
        title: 'Equal counts',
        puzzle: arrows([0, 1], [2, 1]),
        after: [fill(2, 1, 'white')],
        explanation:
          'Both arrows count the same black cell further right. The cell between them is white.',
      },
    ],
  },
  'yajilin:yajilin-degree': {
    cases: [
      {
        id: 'white-corner',
        title: 'Two available exits',
        puzzle: createYajilinPuzzle(3, 3),
        before: [fill(0, 0, 'white')],
        after: [line([0, 0], [0, 1], 'line'), line([0, 0], [1, 0], 'line')],
        explanation: 'The white corner needs both exits, so draw a turn.',
      },
      {
        id: 'dead-end',
        title: 'One available exit',
        puzzle: createYajilinPuzzle(3, 3),
        before: [line([0, 0], [0, 1], 'blank')],
        after: [fill(0, 0, 'black')],
        explanation:
          'There is no way to pass through the top left corner. Shade it black.',
      },
      {
        id: 'corner-neighbors',
        title: 'Undecided corners',
        puzzle: createYajilinPuzzle(3, 3),
        after: [
          fill(0, 1, 'white'),
          fill(1, 0, 'white'),
          fill(1, 2, 'white'),
          fill(2, 1, 'white'),
        ],
        explanation:
          'Each corner either turns or is black. Its two neighbors must be white in both cases.',
      },
      {
        id: 'two-lines',
        title: 'Two exits used',
        puzzle: createYajilinPuzzle(4, 4),
        before: [
          fill(1, 0, 'white'),
          fill(1, 1, 'white'),
          fill(1, 2, 'white'),
          line([1, 0], [1, 1], 'line'),
          line([1, 1], [1, 2], 'line'),
        ],
        after: [line([0, 1], [1, 1], 'blank'), line([1, 1], [2, 1], 'blank')],
        explanation:
          'The middle cell already has two lines. Cross out both vertical exits.',
      },
    ],
  },
  'yajilin:yajilin-loop': {
    cases: [
      {
        id: 'unfinished-path',
        puzzle: createYajilinPuzzle(3, 4),
        before: [
          fill(0, 0, 'white'),
          fill(0, 1, 'white'),
          fill(0, 3, 'white'),
          fill(1, 0, 'white'),
          fill(1, 1, 'white'),
          fill(1, 3, 'white'),
          line([0, 1], [0, 0], 'line'),
          line([0, 0], [1, 0], 'line'),
          line([1, 0], [1, 1], 'line'),
          line([0, 3], [1, 3], 'line'),
        ],
        after: [line([0, 1], [1, 1], 'blank')],
        explanation:
          'Closing the square on the left would strand the line on the right.',
      },
    ],
  },
  'yajilin:yajilin-parity': {
    cases: [
      {
        id: 'odd-crossings',
        title: 'One crossing so far',
        puzzle: createYajilinPuzzle(4, 4),
        before: [
          line([1, 0], [2, 0], 'line'),
          line([1, 1], [2, 1], 'blank'),
          line([1, 2], [2, 2], 'blank'),
        ],
        after: [line([1, 3], [2, 3], 'line')],
        explanation: 'Draw the second crossing between the middle rows.',
      },
      {
        id: 'even-crossings',
        title: 'Two crossings so far',
        puzzle: createYajilinPuzzle(4, 4),
        before: [
          line([1, 0], [2, 0], 'line'),
          line([1, 1], [2, 1], 'blank'),
          line([1, 3], [2, 3], 'line'),
        ],
        after: [line([1, 2], [2, 2], 'blank')],
        explanation: 'Cross out the last gap to keep the total even.',
      },
    ],
  },
}
