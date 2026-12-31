import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { createYajilinPuzzle } from '../../domain/ir/yajilin'
import type {
  CellDiff,
  LineDiff,
  InferenceBranch,
} from '../../domain/rules/types'
import { useBranch } from './BranchInspector'

afterEach(cleanup)

it('locates shared Yajilin decisions in the opening and subsequent trial stages, excluding failed placements', () => {
  const white: CellDiff = {
    kind: 'cell',
    cellKey: '0,1',
    fromFill: null,
    toFill: 'white',
  }
  const link: LineDiff = {
    kind: 'line',
    lineKey: '0,1-1,1',
    from: 'unknown',
    to: 'line',
  }
  const decisions = [white, link]
  const valid: InferenceBranch = {
    id: 'one',
    label: 'First placement',
    initialDiffs: [white],
    status: 'unresolved',
    traceSteps: [
      {
        ruleId: 'yajilin-degree',
        ruleName: 'Loop Degree',
        message: 'Draw the last two links.',
        diffs: [link],
        affectedCells: ['0,1'],
        affectedEdges: [],
        affectedSectors: [],
      },
    ],
  }
  const { result } = renderHook(() => useBranch(1, decisions))
  act(() =>
    result.current.enter(
      {
        kind: 'yajilin-strong',
        conclusion: 'shared-consequence',
        basePuzzle: createYajilinPuzzle(3, 3),
        defaultBranchId: valid.id,
        branches: [
          valid,
          {
            ...valid,
            id: 'two',
            label: 'Second placement',
            status: 'exhausted',
          },
          {
            ...valid,
            id: 'three',
            label: 'Third placement',
            status: 'contradiction',
            contradiction: { kind: 'degree', message: 'Too many exits.' },
          },
        ],
      },
      {},
    ),
  )
  const view = render(result.current.active!.explanation)
  const jumps = screen.getByLabelText('Shared decisions')
  expect(jumps).toHaveTextContent('R1C2 is white · Stage 1')
  expect(jumps).toHaveTextContent('R1C2 – R2C2 · line · Stage 2')
  fireEvent.change(jumps, { target: { value: '0' } })
  expect(result.current.active!.board.trialDiffs).toEqual([white])
  expect(result.current.active!.board.puzzle.cells['0,1'].fill).toBe('white')
  expect(result.current.active!.board.puzzle.lines['0,1-1,1'].mark).toBe(
    'unknown',
  )
  fireEvent.change(jumps, { target: { value: '1' } })
  expect(result.current.active!.board.puzzle.lines['0,1-1,1'].mark).toBe('line')
  fireEvent.change(screen.getByLabelText('Inference branch'), {
    target: { value: 'three' },
  })
  view.rerender(result.current.active!.explanation)
  expect(screen.queryByLabelText('Shared decisions')).toBeNull()
  act(() => result.current.active!.transport.seek(2))
  view.rerender(result.current.active!.explanation)
  expect(screen.getByRole('alert')).toHaveTextContent('Too many exits.')
})

it('reconstructs evidence from the prior stage and returns to the paused parent on Back or Escape', () => {
  const opening: CellDiff = {
    kind: 'cell',
    cellKey: '0,0',
    fromFill: null,
    toFill: 'white',
  }
  const link: LineDiff = {
    kind: 'line',
    lineKey: '0,0-0,1',
    from: 'unknown',
    to: 'line',
  }
  const conclusion: CellDiff = { ...opening, cellKey: '1,0' }
  const proof: InferenceBranch = {
    id: 'case',
    label: 'White',
    initialDiffs: [conclusion],
    status: 'unresolved',
    traceSteps: [],
  }
  const failed: InferenceBranch = {
    ...proof,
    id: 'failed',
    label: 'Black',
    initialDiffs: [{ ...conclusion, toFill: 'black' }],
    status: 'contradiction',
    contradiction: { kind: 'degree', message: 'Too few exits.' },
  }
  const step = {
    ruleId: 'yajilin-degree',
    ruleName: 'Loop Degree',
    message: 'Draw this link.',
    diffs: [link],
    affectedCells: [],
    affectedEdges: [],
    affectedSectors: [],
  }
  const trial: InferenceBranch = {
    ...proof,
    id: 'parent',
    initialDiffs: [opening],
    traceSteps: [
      step,
      {
        ...step,
        diffs: [conclusion],
        evidence: {
          conclusion: 'shared-consequence',
          branches: [failed, proof],
        },
      },
    ],
  }
  const { result } = renderHook(() => useBranch(1, [conclusion]))
  const active = () => result.current.active!
  act(() =>
    result.current.enter(
      {
        kind: 'yajilin-strong',
        conclusion: 'shared-consequence',
        basePuzzle: createYajilinPuzzle(3, 3),
        defaultBranchId: trial.id,
        branches: [trial],
      },
      { showGrid: true },
    ),
  )
  const view = render(active().explanation)
  fireEvent.change(screen.getByLabelText('Shared decisions'), {
    target: { value: '0' },
  })
  expect(active().transport.pointer).toBe(3)
  const parent = active().board
  act(() => active().inspect!())
  expect(active().transport.parentStage).toBe(3)
  expect(active().transport.pointer).toBe(0)
  expect(active().board.puzzle.cells).toEqual({ '0,0': { fill: 'white' } })
  expect(active().board.puzzle.lines['0,0-0,1'].mark).toBe('line')
  expect(active().inspect).toBeUndefined()
  view.rerender(active().explanation)
  expect(screen.getByLabelText('Shared decisions')).toHaveTextContent(
    'R2C1 is white · Stage 1',
  )
  fireEvent.change(screen.getByLabelText('Shared decisions'), {
    target: { value: '0' },
  })
  expect(active().board.puzzle.cells['1,0'].fill).toBe('white')
  act(() => active().board.onSetDisplayOption('showGrid', false))
  act(() => active().transport.back!())
  expect(active().transport.pointer).toBe(3)
  expect(active().board.puzzle).toEqual(parent.puzzle)
  expect(active().board.trialDiffs).toEqual(parent.trialDiffs)
  expect(active().board.displaySettings.showGrid).toBe(true)
  act(() => active().inspect!())
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(active().transport.pointer).toBe(3)
  expect(active().transport.playing).toBe(false)
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(result.current.active).toBeUndefined()
})
