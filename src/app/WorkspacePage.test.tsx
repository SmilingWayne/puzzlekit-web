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
import { lineKey, tileKey } from '../domain/ir/keys'
import { createMasyuPuzzle } from '../domain/ir/masyu'
import { createSlitherPuzzle } from '../domain/ir/slither'
import { buildBranchPuzzle } from '../features/explanation/BranchInspector'
import { rebuildTraceStatsCache } from '../domain/difficulty/traceStats'
import {
  DEFAULT_MASYU_SAMPLE_URL,
  DEFAULT_SLITHERLINK_SAMPLE_URL,
  DEFAULT_YAJILIN_SAMPLE_URL,
  useSolverStore,
} from '../features/solver/solverStore'
import { WorkspacePage } from './WorkspacePage'
import { runNextRule } from '../domain/rules/engine'
import { createBlackPearlStrongInferenceRule } from '../domain/rules/masyu/rules/blackPearlStrongInference'
import {
  addPearl,
  forceTrialLines,
} from '../domain/rules/masyu/tests/testUtils'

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
  it('toggles puzzle-specific display options', () => {
    renderWorkspace()
    click(/show slitherlink display options/i)
    const slither = within(screen.getByRole('dialog', { name: /display/i }))
    expect(slither.getByLabelText(/show sector marks/i)).toBeChecked()
    expect(slither.queryByLabelText(/show tiles/i)).toBeNull()
    fireEvent.click(slither.getByLabelText(/show coordinates/i))
    expect(read().displaySettings.showCoordinates).toBe(true)

    click('Open Puzzle')
    click('Masyu')
    click(/show masyu display options/i)
    const masyu = within(screen.getByRole('dialog', { name: /display/i }))
    expect(masyu.queryByLabelText(/show sector marks/i)).toBeNull()
    const tiles = masyu.getByLabelText(/show tiles/i)
    expect(tiles).toBeChecked()
    fireEvent.click(tiles)
    expect(read().displaySettings.showTiles).toBe(false)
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

  it('shows Yajilin controls, live counts, legend examples and rules', () => {
    renderWorkspace()
    click('Open Puzzle')
    click('Yajilin')
    expect(read().sourceUrl).toBe(DEFAULT_YAJILIN_SAMPLE_URL)
    expect(screen.getByLabelText('Yajilin solver canvas')).toBeVisible()
    click('Show puzzle stats')
    expect(screen.getByRole('tooltip')).toHaveTextContent('Clue cells')
    expect(screen.getByRole('tooltip')).toHaveTextContent('Undecided')
    click('Show Yajilin rules')
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Count past other clues',
    )
    click('Show Yajilin legend')
    expect(screen.getByLabelText('Arrow count legend canvas')).toBeVisible()
    click('Show Yajilin display options')
    const dots = screen.getByLabelText('Show Loop Dots')
    expect(dots).toBeChecked()
    fireEvent.click(dots)
    expect(read().displaySettings.showLoopDots).toBe(false)
    expect(screen.queryByLabelText('Show Tiles')).toBeNull()
  })

  it('draws Masyu tile colors on the solver board', () => {
    const context = document.createElement('canvas').getContext('2d')!
    const fillRect = vi.spyOn(context, 'fillRect')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context)
    const puzzle = createMasyuPuzzle(2, 2)
    puzzle.tiles[tileKey(1, 1)] = { fill: 'green' }
    read().loadPuzzle(puzzle)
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
    const puzzle = createMasyuPuzzle(5, 5)
    addPearl(puzzle, 2, 2, 'black')
    const assumed = lineKey([1, 2], [2, 2])
    const downstream = lineKey([1, 1], [1, 2])
    const trial = forceTrialLines(assumed, [
      downstream,
      lineKey([1, 2], [1, 3]),
    ])
    const rule = createBlackPearlStrongInferenceRule(() => [trial])
    const { step, nextPuzzle } = runNextRule(puzzle, [rule], 1)
    if (!step?.inferenceDetails)
      throw new Error('Expected a strong inference step')
    const details = step.inferenceDetails
    read().loadPuzzle(puzzle)
    useSolverStore.setState({
      currentPuzzle: nextPuzzle,
      steps: [step],
      traceStatsCache: rebuildTraceStatsCache(puzzle, [step]),
      pointer: 1,
    })

    const before = read()
    renderWorkspace()
    click('Inspect branches')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelectorAll('canvas')).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Base board' })).toBeVisible()
    const board = (p: number) =>
      buildBranchPuzzle(details, details.branches[0], p)
    expect(board(0)).toBe(details.basePuzzle)
    expect(board(1).lines[assumed].mark).toBe('line')
    expect(board(1).lines[downstream].mark).toBe('unknown')
    expect(board(2).lines[downstream].mark).toBe('line')
    expect(nextPuzzle.lines[assumed].mark).toBe('blank')
    click('Next')
    click('Next')
    expect(screen.getByRole('alert')).toHaveTextContent(
      /cell-degree contradiction/i,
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
            ...step,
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
