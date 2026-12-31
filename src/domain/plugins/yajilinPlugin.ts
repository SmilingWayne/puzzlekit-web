import { encodeYajilin, parseYajilin } from '../parsers/yajilin'
import { getYajilinRules } from '../rules/yajilin/rules'
import type { PuzzleIR } from '../ir/types'
import type { PuzzlePlugin, PuzzleStatsContent } from './types'

function getYajilinStats(puzzle: PuzzleIR): PuzzleStatsContent {
  let clues = 0
  let black = 0
  let white = 0
  for (const cell of Object.values(puzzle.cells)) {
    if (cell.clue) clues++
    else if (cell.fill === 'black') black++
    else if (cell.fill === 'white') white++
  }
  const playable = puzzle.rows * puzzle.cols - clues
  return {
    title: 'Puzzle Stats',
    summary: `${black + white} of ${playable} open cells decided`,
    groups: [
      {
        title: 'Board',
        items: [
          { label: 'Grid', value: `${puzzle.rows} × ${puzzle.cols}` },
          { label: 'Clue cells', value: String(clues) },
        ],
      },
      {
        title: 'Cell decisions',
        items: [
          { label: 'Black', value: String(black) },
          { label: 'On loop', value: String(white) },
          { label: 'Undecided', value: String(playable - black - white) },
        ],
      },
    ],
  }
}

export const yajilinPlugin: PuzzlePlugin = {
  id: 'yajilin',
  displayName: 'Yajilin',
  parse: parseYajilin,
  encode: encodeYajilin,
  getRules: getYajilinRules,
  getStats: getYajilinStats,
  strongTelemetry: {
    rules: [
      {
        ruleId: 'yajilin-strong',
        ruleName: 'Yajilin Strong Inference',
        supported: true,
      },
    ],
  },
  liveStats: {
    coverageTitle: 'Inference Coverage',
    coverageDescription: 'Cell decisions exclude the gray clue cells.',
    coverageSeries: [
      { source: 'cell', label: 'Cell Decisions', color: '#16a34a' },
      { source: 'line', label: 'Line Decisions', color: '#2563eb' },
    ],
  },
  help: {
    title: 'Yajilin Rules',
    summary:
      'Shade some cells black and draw one loop through the remaining open cells.',
    rules: [
      'Each arrow counts the black cells in its direction all the way to the grid boundary. Count past other clues.',
      'Black cells may touch diagonally but cannot share a side.',
      'Keep the loop and all shading off gray clue cells. A question mark gives no count.',
      'Connect the centers of neighboring cells horizontally or vertically. Visit each unshaded, non-clue cell exactly once. The loop cannot branch or cross itself.',
    ],
    notes: [
      'A blue dot means the loop must visit that cell, even if its route is still unknown.',
      'Select a step marked with a branch icon and choose Inspect branches to replay the trial.',
    ],
  },
  legend: {
    title: 'Yajilin Legend',
    items: [
      {
        label: 'Arrow count',
        description:
          'The arrow sees one black cell to its right. Gray cells never count as black.',
        example: {
          rows: 1,
          cols: 3,
          yajilinCells: [
            {
              row: 0,
              col: 0,
              clue: { kind: 'arrow', direction: 'right', value: 1 },
            },
            { row: 0, col: 1, fill: 'white' },
            { row: 0, col: 2, fill: 'black' },
          ],
        },
      },
      {
        label: 'Black cell and dots',
        description:
          'The loop avoids black cells. A blue dot marks a cell the loop must visit.',
        example: {
          rows: 3,
          cols: 3,
          yajilinCells: [
            { row: 1, col: 1, fill: 'black' },
            { row: 0, col: 1, fill: 'white' },
            { row: 1, col: 0, fill: 'white' },
            { row: 1, col: 2, fill: 'white' },
            { row: 2, col: 1, fill: 'white' },
          ],
        },
      },
      {
        label: 'Line and cross',
        description:
          'A blue line joins two cells. A cross rules out a connection.',
        example: {
          rows: 3,
          cols: 3,
          lines: [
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
                [1, 0],
                [1, 1],
              ],
              mark: 'blank',
            },
            {
              edge: [
                [1, 1],
                [2, 1],
              ],
              mark: 'blank',
            },
          ],
        },
      },
    ],
  },
  displayOptions: [
    { id: 'showLoopDots', label: 'Show Loop Dots', enabledByDefault: true },
    {
      id: 'showLineCrosses',
      label: 'Show Line Crosses',
      enabledByDefault: true,
    },
    { id: 'showHighlights', label: 'Show Highlights', enabledByDefault: true },
    { id: 'showGridLabels', label: 'Show Grid Labels', enabledByDefault: true },
    { id: 'showGrid', label: 'Show Grid', enabledByDefault: true },
  ],
}
