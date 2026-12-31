import {
  decodeSlitherFromPuzzlink,
  encodeSlitherToPuzzlink,
} from '../parsers/puzzlink'
import { decodeSlitherFromPenpa } from '../parsers/penpa'
import { slitherRules } from '../rules/slither/rules'
import type { PuzzleIR } from '../ir/types'
import type {
  PuzzleHelpContent,
  PuzzleLegendContent,
  PuzzlePlugin,
  PuzzleStatsContent,
} from './types'

const parseSlitherInput = (input: string) => {
  try {
    return decodeSlitherFromPuzzlink(input)
  } catch (puzzlinkError) {
    try {
      return decodeSlitherFromPenpa(input)
    } catch (penpaError) {
      const puzzlinkMessage =
        puzzlinkError instanceof Error
          ? puzzlinkError.message
          : String(puzzlinkError)
      const penpaMessage =
        penpaError instanceof Error ? penpaError.message : String(penpaError)
      throw new Error(
        `Unsupported Slitherlink URL. Paste a puzz.link, pzplus.tck.mn, pzprxs.vercel.app, pzv.jp, or Penpa+ Slitherlink URL. puzz.link-compatible: ${puzzlinkMessage} Penpa+: ${penpaMessage}`,
      )
    }
  }
}

const slitherHelp: PuzzleHelpContent = {
  title: 'Slitherlink Rules',
  summary: 'Draw lines along the edges of some cells to form a loop.',
  rules: [
    'The loop cannot branch off or cross itself.',
    'A number indicates the amount of edges surrounding the cell that are visited by the loop.',
  ],
  example: {
    title: 'Before and after',
    before: {
      label: 'Before',
      description: 'Only the given clues are known.',
      rows: 3,
      cols: 3,
      clues: [
        { row: 0, col: 1, value: 3 },
        { row: 1, col: 0, value: 3 },
        { row: 1, col: 1, value: 0 },
        { row: 2, col: 1, value: 3 },
      ],
      edges: [],
    },
    after: {
      label: 'After',
      description: 'One valid loop satisfies every clue.',
      rows: 3,
      cols: 3,
      clues: [
        { row: 0, col: 1, value: 3 },
        { row: 1, col: 0, value: 3 },
        { row: 1, col: 1, value: 0 },
        { row: 2, col: 1, value: 3 },
      ],
      edges: [
        {
          edge: [
            [0, 0],
            [0, 1],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [0, 1],
            [0, 2],
          ],
          mark: 'line',
        },
        {
          edge: [
            [0, 2],
            [0, 3],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [1, 0],
            [1, 1],
          ],
          mark: 'line',
        },
        {
          edge: [
            [1, 1],
            [1, 2],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [1, 2],
            [1, 3],
          ],
          mark: 'line',
        },
        {
          edge: [
            [2, 0],
            [2, 1],
          ],
          mark: 'line',
        },
        {
          edge: [
            [2, 1],
            [2, 2],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [2, 2],
            [2, 3],
          ],
          mark: 'line',
        },
        {
          edge: [
            [3, 0],
            [3, 1],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [3, 1],
            [3, 2],
          ],
          mark: 'line',
        },
        {
          edge: [
            [3, 2],
            [3, 3],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [0, 0],
            [1, 0],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [0, 1],
            [1, 1],
          ],
          mark: 'line',
        },
        {
          edge: [
            [0, 2],
            [1, 2],
          ],
          mark: 'line',
        },
        {
          edge: [
            [0, 3],
            [1, 3],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [1, 0],
            [2, 0],
          ],
          mark: 'line',
        },
        {
          edge: [
            [1, 1],
            [2, 1],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [1, 2],
            [2, 2],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [1, 3],
            [2, 3],
          ],
          mark: 'line',
        },
        {
          edge: [
            [2, 0],
            [3, 0],
          ],
          mark: 'blank',
        },
        {
          edge: [
            [2, 1],
            [3, 1],
          ],
          mark: 'line',
        },
        {
          edge: [
            [2, 2],
            [3, 2],
          ],
          mark: 'line',
        },
        {
          edge: [
            [2, 3],
            [3, 3],
          ],
          mark: 'blank',
        },
      ],
    },
  },
}

const slitherLegend: PuzzleLegendContent = {
  title: 'Slitherlink Legend',
  items: [
    {
      label: 'Exactly one',
      description: 'One of the two edges must carry a line.',
      example: {
        rows: 3,
        cols: 3,
        clues: [{ row: 1, col: 1, value: 3 }],
        edges: [
          {
            edge: [
              [2, 1],
              [2, 2],
            ],
            mark: 'line',
          },
          {
            edge: [
              [1, 2],
              [2, 2],
            ],
            mark: 'line',
          },
        ],
        sectors: [{ row: 1, col: 1, corner: 'nw', kind: 'onlyOne' }],
      },
    },
    {
      label: 'Zero or two',
      description: 'Both edges must have the same state.',
      example: {
        rows: 3,
        cols: 3,
        edges: [
          {
            edge: [
              [1, 1],
              [2, 1],
            ],
            mark: 'blank',
          },
          {
            edge: [
              [1, 1],
              [1, 2],
            ],
            mark: 'blank',
          },
        ],
        sectors: [{ row: 0, col: 0, corner: 'se', kind: 'notOne' }],
      },
    },
    {
      label: 'At least one',
      description: 'One or both edges must carry a line.',
      example: {
        rows: 3,
        cols: 3,
        clues: [{ row: 1, col: 1, value: 3 }],
        sectors: [
          { row: 1, col: 1, corner: 'nw', kind: 'notZero' },
          { row: 1, col: 1, corner: 'ne', kind: 'notZero' },
          { row: 1, col: 1, corner: 'sw', kind: 'notZero' },
          { row: 1, col: 1, corner: 'se', kind: 'notZero' },
        ],
      },
    },
    {
      label: 'At most one',
      description: 'At least one edge must be blank.',
      example: {
        rows: 3,
        cols: 3,
        edges: [
          {
            edge: [
              [1, 2],
              [2, 2],
            ],
            mark: 'blank',
          },
        ],
        sectors: [{ row: 1, col: 1, corner: 'se', kind: 'notTwo' }],
      },
    },
    {
      label: 'Outside',
      description: 'This YELLOW cell is outside the final loop.',
      example: {
        rows: 3,
        cols: 3,
        filledCells: [{ row: 0, col: 1, fill: 'yellow' }],
        edges: [
          {
            edge: [
              [0, 0],
              [0, 1],
            ],
            mark: 'line',
          },
          {
            edge: [
              [0, 1],
              [1, 1],
            ],
            mark: 'line',
          },
          {
            edge: [
              [1, 1],
              [1, 2],
            ],
            mark: 'line',
          },
          {
            edge: [
              [0, 2],
              [1, 2],
            ],
            mark: 'line',
          },
          {
            edge: [
              [0, 2],
              [0, 3],
            ],
            mark: 'line',
          },
        ],
      },
    },
    {
      label: 'Inside',
      description: 'These GREEN cells are inside the final loop.',
      example: {
        rows: 3,
        cols: 3,
        clues: [
          { row: 0, col: 1, value: 3 },
          { row: 1, col: 0, value: 3 },
          { row: 1, col: 1, value: 0 },
          { row: 2, col: 1, value: 3 },
        ],
        filledCells: [
          { row: 0, col: 1, fill: 'green' },
          { row: 1, col: 0, fill: 'green' },
          { row: 1, col: 1, fill: 'green' },
          { row: 1, col: 2, fill: 'green' },
          { row: 2, col: 1, fill: 'green' },
        ],
        edges: [
          {
            edge: [
              [0, 1],
              [0, 2],
            ],
            mark: 'line',
          },
          {
            edge: [
              [0, 1],
              [1, 1],
            ],
            mark: 'line',
          },
          {
            edge: [
              [0, 2],
              [1, 2],
            ],
            mark: 'line',
          },
          {
            edge: [
              [1, 0],
              [1, 1],
            ],
            mark: 'line',
          },
          {
            edge: [
              [1, 0],
              [2, 0],
            ],
            mark: 'line',
          },
          {
            edge: [
              [1, 2],
              [1, 3],
            ],
            mark: 'line',
          },
          {
            edge: [
              [1, 3],
              [2, 3],
            ],
            mark: 'line',
          },
          {
            edge: [
              [2, 0],
              [2, 1],
            ],
            mark: 'line',
          },
          {
            edge: [
              [2, 1],
              [3, 1],
            ],
            mark: 'line',
          },
          {
            edge: [
              [2, 2],
              [2, 3],
            ],
            mark: 'line',
          },
          {
            edge: [
              [2, 2],
              [3, 2],
            ],
            mark: 'line',
          },
          {
            edge: [
              [3, 1],
              [3, 2],
            ],
            mark: 'line',
          },
        ],
      },
    },
  ],
}

const formatPercent = (count: number, total: number): string => {
  if (total <= 0) {
    return '0.0%'
  }
  return `${((count / total) * 100).toFixed(1)}%`
}

export const getSlitherStats = (puzzle: PuzzleIR): PuzzleStatsContent => {
  const clueCounts = new Map<number, number>([
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ])
  let numberedCellCount = 0

  Object.values(puzzle.cells).forEach((cell) => {
    if (cell.clue?.kind !== 'number' || typeof cell.clue.value !== 'number') {
      return
    }
    numberedCellCount += 1
    if (clueCounts.has(cell.clue.value)) {
      clueCounts.set(
        cell.clue.value,
        (clueCounts.get(cell.clue.value) ?? 0) + 1,
      )
    }
  })

  const totalCells = puzzle.rows * puzzle.cols

  return {
    title: 'Puzzle Stats',
    summary: `Numbered cells ${numberedCellCount} / ${totalCells} (${formatPercent(numberedCellCount, totalCells)})`,
    groups: [
      {
        title: 'Numbered Cells',
        items: [
          {
            label: 'Total',
            value: `${numberedCellCount} / ${totalCells}`,
            detail: formatPercent(numberedCellCount, totalCells),
          },
        ],
      },
      {
        title: 'Clue Distribution',
        items: [0, 1, 2, 3].map((clue) => {
          const count = clueCounts.get(clue) ?? 0
          return {
            label: `Clue ${clue}`,
            value: String(count),
            detail: formatPercent(count, numberedCellCount),
          }
        }),
      },
    ],
  }
}

export const slitherPlugin: PuzzlePlugin = {
  id: 'slitherlink',
  displayName: 'Slitherlink',
  strongTelemetry: {
    rules: [
      {
        ruleId: 'color-assumption-inference',
        ruleName: 'Color Assumption Inference',
        supported: false,
      },
      {
        ruleId: 'sector-parity-inference',
        ruleName: 'Sector Parity Inference',
        supported: false,
      },
      {
        ruleId: 'strong-inference',
        ruleName: 'Strong Inference',
        supported: false,
      },
    ],
  },
  liveStats: {
    coverageTitle: 'Inference Coverage',
    coverageDescription: 'Decided or narrowed Slitherlink state',
    coverageSeries: [
      { source: 'edge', label: 'Edge Decisions', color: '#2563eb' },
      { source: 'cell', label: 'Cell Colors', color: '#16a34a' },
      { source: 'vertex', label: 'Vertex Candidates', color: '#d97706' },
      { source: 'sector', label: 'Sector Constraints', color: '#9333ea' },
    ],
  },
  help: slitherHelp,
  legend: slitherLegend,
  displayOptions: [
    {
      id: 'showCoordinates',
      label: 'Show Coordinates',
      enabledByDefault: false,
    },
    { id: 'showCellColors', label: 'Show Cell Colors', enabledByDefault: true },
    {
      id: 'showEdgeCrosses',
      label: 'Show Edge Crosses',
      enabledByDefault: true,
    },
    {
      id: 'showSectorMarks',
      label: 'Show Sector Marks',
      enabledByDefault: true,
    },
    { id: 'showVertices', label: 'Show Vertices', enabledByDefault: true },
    { id: 'showHighlights', label: 'Show Highlights', enabledByDefault: true },
    { id: 'showGridLabels', label: 'Show Grid Labels', enabledByDefault: true },
  ],
  getStats: getSlitherStats,
  parse: parseSlitherInput,
  encode: encodeSlitherToPuzzlink,
  getRules: () => slitherRules,
}
