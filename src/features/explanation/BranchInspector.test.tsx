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
