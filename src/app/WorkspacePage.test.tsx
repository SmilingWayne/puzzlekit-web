import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { cellKey, lineKey, tileKey } from '../domain/ir/keys'
import { createMasyuPuzzle } from '../domain/ir/masyu'
import { createSlitherPuzzle } from '../domain/ir/slither'
import { buildBranchPuzzle } from '../features/explanation/BranchInspector'
import { rebuildTraceStatsCache } from '../domain/difficulty/traceStats'
import {
  DEFAULT_MASYU_SAMPLE_URL,
  DEFAULT_SLITHERLINK_SAMPLE_URL,
  useSolverStore,
} from '../features/solver/solverStore'
import { WorkspacePage } from './WorkspacePage'
import type { RuleStep } from '../domain/rules/types'

const renderWorkspace = () =>
  render(
    <BrowserRouter>
      <WorkspacePage />
    </BrowserRouter>,
  )

const resetSlitherDisplayDefaults = (): void => {
  const store = useSolverStore.getState()
  store.setDisplayOption('showCoordinates', false)
  store.setDisplayOption('showCellColors', true)
  store.setDisplayOption('showEdgeCrosses', true)
  store.setDisplayOption('showSectorMarks', true)
  store.setDisplayOption('showVertices', true)
  store.setDisplayOption('showHighlights', true)
  store.setDisplayOption('showGridLabels', true)
}

const read = useSolverStore.getState
const click = (name: string | RegExp) =>
  fireEvent.click(screen.getByRole('button', { name }))
describe('Workspace', () => {
  beforeEach(() => {
    read().loadDefaultPuzzle()
    resetSlitherDisplayDefaults()
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })
  it('keeps the active session on cancel and invalid input, then loads Masyu atomically', () => {
    for (let i = 0; i < 20; i++) read().nextStep()
    const before = read()
    renderWorkspace()
    click('Open Puzzle')
    click('Cancel')
    click('Open Puzzle')
    fireEvent.change(screen.getByLabelText('Puzzle URL'), {
      target: { value: 'https://puzz.link/p?slither/10/10/dsew?' },
    })
    click('Open')
    expect(screen.getByRole('alert')).toHaveTextContent('Import failed')
    expect(read()).toBe(before)
    expect(read().pointer).toBe(20)
    click('Masyu')
    expect(read().sourceUrl).toBe(DEFAULT_MASYU_SAMPLE_URL)
    expect(read().pointer).toBe(0)
    expect(read().steps).toHaveLength(0)
    click('Open Puzzle')
    click('Slitherlink')
    expect(read().sourceUrl).toBe(DEFAULT_SLITHERLINK_SAMPLE_URL)
  })
  it('keeps tools secondary and history synchronized with the full chart', () => {
    renderWorkspace()
    expect(screen.getAllByRole('slider')).toHaveLength(1)
    expect(screen.queryByText('Live Stats')).toBeNull()
    click('Next')
    click('Next')
    click('Previous')
    expect(screen.getByRole('slider')).toHaveValue('1')
    expect(screen.getByText('Through step 2')).toBeVisible()
    click('Charts')
    for (const label of [
      'Edge Decisions',
      'Cell Colors',
      'Vertex Candidates',
      'Sector Constraints',
      'Full Step',
      'Matched Rule',
    ])
      expect(screen.getByText(new RegExp(label))).toBeVisible()
    click('More')
    click('Rule Usage')
    expect(screen.getByText('Steps 1–1')).toBeVisible()
    expect(screen.getAllByRole('row')).toHaveLength(2)
    click('Close')
    click('More')
    click('Export')
    expect(screen.getByLabelText('Exported puzzle')).toHaveValue(
      DEFAULT_SLITHERLINK_SAMPLE_URL,
    )
    expect(
      screen
        .getAllByRole('option')
        .some((o) => o.textContent?.includes('Penpa')),
    ).toBe(false)
  })
  it('keeps help and legend exclusive and shows matching sector labels', () => {
    renderWorkspace()
    click(/Show Slitherlink rules/i)
    expect(screen.getByRole('dialog')).toBeVisible()
    click(/Show Slitherlink legend/i)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    for (const label of [
      'Exactly one',
      'Zero or two',
      'At least one',
      'At most one',
      'Inside',
      'Outside',
    ])
      expect(screen.getByText(label)).toBeVisible()
    click(/Close Slitherlink legend/i)
    expect(screen.queryByText('Inside')).toBeNull()
  })
  it('shows Slitherlink display options in the board display popover', () => {
    renderWorkspace()

    expect(
      screen.queryByLabelText(/show vertex numbering overlay/i),
    ).not.toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: /show slitherlink display options/i }),
    )
    const displayDialog = screen.getByRole('dialog', { name: /display/i })

    const coordinatesToggle =
      within(displayDialog).getByLabelText(/show coordinates/i)
    expect(coordinatesToggle).not.toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show cell colors/i),
    ).toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show edge crosses/i),
    ).toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show sector marks/i),
    ).toBeChecked()
    expect(within(displayDialog).getByLabelText(/show vertices/i)).toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show highlights/i),
    ).toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show grid labels/i),
    ).toBeChecked()
    expect(
      within(displayDialog).queryByLabelText(/show tiles/i),
    ).not.toBeInTheDocument()
    expect(
      within(displayDialog).queryByLabelText(/show line crosses/i),
    ).not.toBeInTheDocument()

    fireEvent.click(coordinatesToggle)

    expect(coordinatesToggle).toBeChecked()
    expect(useSolverStore.getState().displaySettings.showCoordinates).toBe(true)
    expect(
      screen.queryByRole('button', { name: /custom grid/i }),
    ).not.toBeInTheDocument()
  })

  it('shows Masyu display options without Slitherlink-only controls', async () => {
    renderWorkspace()

    click('Open Puzzle')
    click('Masyu')

    await waitFor(() =>
      expect(useSolverStore.getState().pluginId).toBe('masyu'),
    )
    fireEvent.click(
      screen.getByRole('button', { name: /show masyu display options/i }),
    )
    const displayDialog = screen.getByRole('dialog', { name: /display/i })

    const tilesToggle = within(displayDialog).getByLabelText(/show tiles/i)
    expect(tilesToggle).toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show line crosses/i),
    ).toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show highlights/i),
    ).toBeChecked()
    expect(
      within(displayDialog).getByLabelText(/show grid labels/i),
    ).toBeChecked()
    expect(within(displayDialog).getByLabelText(/^show grid$/i)).toBeChecked()
    expect(
      within(displayDialog).queryByLabelText(/show cell colors/i),
    ).not.toBeInTheDocument()
    expect(
      within(displayDialog).queryByLabelText(/show edge crosses/i),
    ).not.toBeInTheDocument()
    expect(
      within(displayDialog).queryByLabelText(/show sector marks/i),
    ).not.toBeInTheDocument()
    expect(
      within(displayDialog).queryByLabelText(/show vertices/i),
    ).not.toBeInTheDocument()

    fireEvent.click(tilesToggle)

    expect(tilesToggle).not.toBeChecked()
    expect(useSolverStore.getState().displaySettings.showTiles).toBe(false)
  })

  it('applies plugin defaults while preserving shared display choices across puzzle types', async () => {
    renderWorkspace()

    fireEvent.click(
      screen.getByRole('button', { name: /show slitherlink display options/i }),
    )
    fireEvent.click(screen.getByLabelText(/show highlights/i))
    expect(useSolverStore.getState().displaySettings.showHighlights).toBe(false)

    click('Open Puzzle')
    click('Masyu')

    await waitFor(() => {
      const state = useSolverStore.getState()
      expect(state.pluginId).toBe('masyu')
      expect(state.displaySettings.showTiles).toBe(true)
      expect(state.displaySettings.showLineCrosses).toBe(true)
      expect(state.displaySettings.showHighlights).toBe(false)
      expect(state.displaySettings.showCoordinates).toBeUndefined()
    })
  })

  it('does not expose clue editing on the solver board', () => {
    renderWorkspace()

    const before =
      useSolverStore.getState().initialPuzzle.cells[cellKey(0, 0)]?.clue
    fireEvent.keyDown(screen.getByLabelText('Slitherlink solver canvas'), {
      key: '3',
    })

    expect(
      screen.queryByText(/click without dragging selects a cell/i),
    ).not.toBeInTheDocument()
    expect(
      useSolverStore.getState().initialPuzzle.cells[cellKey(0, 0)]?.clue,
    ).toBe(before)
  })

  it('draws row and column labels around the solver grid', () => {
    const fillText = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: () => {},
      save: () => {},
      restore: () => {},
      scale: () => {},
      fillRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      strokeRect: () => {},
      fillText,
      arc: () => {},
      fill: () => {},
      setLineDash: () => {},
    } as unknown as CanvasRenderingContext2D)
    const puzzle = createSlitherPuzzle(2, 4)
    useSolverStore.setState((state) => ({
      ...state,
      pluginId: 'slitherlink',
      initialPuzzle: puzzle,
      currentPuzzle: puzzle,
      steps: [],
      pointer: 0,
      highlightedEdges: [],
      highlightedCells: [],
      highlightedColorCells: [],
      terminalReport: null,
    }))

    renderWorkspace()

    const labels = fillText.mock.calls.map(([text]) => text)
    expect(labels).toContain('R1')
    expect(labels).toContain('R2')
    expect(labels).toContain('C1')
    expect(labels).toContain('C4')
  })

  it('draws Masyu tile colors on the solver board', () => {
    const fillRect = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: () => {},
      save: () => {},
      restore: () => {},
      scale: () => {},
      fillRect,
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      stroke: () => {},
      strokeRect: () => {},
      fillText: () => {},
      arc: () => {},
      fill: () => {},
      setLineDash: () => {},
    } as unknown as CanvasRenderingContext2D)
    const puzzle = createMasyuPuzzle(2, 2)
    puzzle.tiles[tileKey(1, 1)] = { fill: 'green' }
    useSolverStore.setState((state) => ({
      ...state,
      pluginId: 'masyu',
      initialPuzzle: puzzle,
      currentPuzzle: puzzle,
      steps: [],
      pointer: 0,
      highlightedEdges: [],
      highlightedCells: [],
      highlightedColorCells: [],
      highlightedColorTiles: [],
      terminalReport: null,
    }))

    renderWorkspace()
    // Tile (1, 1) is centered on the middle vertex of this 2 × 2 board.
    const [, , width, height] = fillRect.mock.calls[0]
    expect(fillRect).toHaveBeenCalledWith(
      width / 2 - 26,
      height / 2 - 26,
      52,
      52,
    )
  })
  it('opens and navigates a Masyu strong inference branch inspector', () => {
    const puzzle = createMasyuPuzzle(3, 3)
    const assumed = lineKey([1, 0], [1, 1])
    const downstream = lineKey([1, 1], [1, 2])
    const forced = lineKey([0, 1], [1, 1])
    const steps: RuleStep[] = [
      {
        id: 'step-1',
        ruleId: 'masyu-line-component-endpoint-strong-inference',
        ruleName: 'Masyu Line Component Endpoint Strong Inference',
        message:
          'The assumption contradicts the puzzle, so the alternative is forced.',
        diffs: [{ kind: 'line', lineKey: forced, from: 'unknown', to: 'line' }],
        affectedCells: [cellKey(1, 1)],
        affectedEdges: [],
        affectedLines: [forced],
        affectedSectors: [],
        timestamp: Date.now(),
        durationMs: 1,
        inferenceDetails: {
          kind: 'masyu-strong',
          conclusion: 'opposite-branch',
          basePuzzle: puzzle,
          defaultBranchId: 'assumption',
          branches: [
            {
              id: 'assumption',
              label: 'Assume the east continuation',
              role: 'trial',
              initialDiffs: [
                { kind: 'line', lineKey: assumed, from: 'unknown', to: 'line' },
              ],
              status: 'contradiction',
              traceSteps: [
                {
                  ruleId: 'test-downstream',
                  ruleName: 'Test Downstream',
                  message: 'Extend the trial line.',
                  diffs: [
                    {
                      kind: 'line',
                      lineKey: downstream,
                      from: 'unknown',
                      to: 'line',
                    },
                  ],
                  affectedCells: [cellKey(1, 1)],
                  affectedEdges: [],
                  affectedLines: [downstream],
                  affectedSectors: [],
                },
              ],
              contradiction: {
                kind: 'cell-degree',
                message: 'cell-degree contradiction at C(2, 2)',
                cells: [cellKey(1, 1)],
              },
            },
            {
              id: 'conclusion',
              label: 'Forced conclusion',
              role: 'forced-conclusion',
              initialDiffs: [
                { kind: 'line', lineKey: forced, from: 'unknown', to: 'line' },
              ],
              status: 'forced',
              traceSteps: [],
            },
          ],
        },
      },
    ]
    useSolverStore.setState((state) => ({
      ...state,
      pluginId: 'masyu',
      initialPuzzle: puzzle,
      currentPuzzle: puzzle,
      steps,
      traceStatsCache: rebuildTraceStatsCache(puzzle, steps),
      pointer: 1,
      terminalReport: null,
    }))

    const before = read()
    renderWorkspace()
    click('Inspect branches')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelectorAll('canvas')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Base board' })).toBeVisible()
    const details = steps[0].inferenceDetails!
    const board = (p: number) =>
      buildBranchPuzzle(details, details.branches[0], p)
    expect(board(0)).toBe(puzzle)
    expect(board(1).lines[assumed].mark).toBe('line')
    expect(board(1).lines[downstream].mark).toBe('unknown')
    expect(board(2).lines[downstream].mark).toBe('line')
    expect(board(2).lines[forced].mark).toBe('unknown')
    click('Next')
    click('Next')
    expect(screen.getByRole('alert')).toHaveTextContent(
      'cell-degree contradiction at C(2, 2)',
    )
    fireEvent.change(screen.getByLabelText('Inference branch'), {
      target: { value: 'conclusion' },
    })
    expect(screen.getByRole('slider')).toHaveValue('0')
    click('Latest')
    expect(
      screen.getByRole('heading', { name: 'Forced conclusion' }),
    ).toBeVisible()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    click('Back to step 1')
    expect(read()).toBe(before)
    act(() =>
      useSolverStore.setState({
        steps: [
          {
            ...steps[0],
            ruleId: 'unpublished-comparison',
            ruleName: 'Comparison',
            message: 'Both alternatives extend the same line.',
            diffs: details.branches[0].traceSteps[0].diffs,
            inferenceDetails: {
              ...details,
              conclusion: 'shared-consequence',
              branches: [
                {
                  ...details.branches[0],
                  status: 'exhausted',
                  contradiction: undefined,
                },
                {
                  ...details.branches[0],
                  id: 'alternative',
                  label: 'Assume the other exit',
                  initialDiffs: details.branches[1].initialDiffs,
                  status: 'unresolved',
                  contradiction: undefined,
                },
              ],
            },
          },
        ],
      }),
    )
    expect(screen.queryByText(/Learn this technique/)).toBeNull()
    click('Inspect branches')
    expect(screen.getByText(/both branches imply/i)).toBeVisible()
    click('Latest')
    expect(screen.getByText(/no conclusion within/i)).toBeVisible()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(read().pointer).toBe(1)
  })
})

it('shows a stalled board inline with a reason and no fabricated record', async () => {
  read().loadPuzzle(createSlitherPuzzle(1, 1))
  await read().solveAll()
  const view = renderWorkspace()
  expect(read().terminalReport?.status).toBe('stalled')
  expect(view.container.querySelector('.report')).toHaveTextContent(
    read().terminalReport!.reasons[0],
  )
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(read().steps.length).toBe(read().terminalReport?.stepCount)
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  cleanup()
})
