import { useEffect, useMemo, useState } from 'react'
import { applyRuleDiffs } from '../../domain/rules/engine'
import type {
  InferenceBranch,
  InferenceDetails,
} from '../../domain/rules/types'
import type { DisplaySettings } from '../solver/solverStore'
import { playback } from '../solver/execution'
import type { Transport } from '../solver/Player'
import { changes } from './changes'
export const buildBranchPuzzle = (
  details: InferenceDetails,
  branch: InferenceBranch,
  pointer: number,
) => {
  let puzzle = details.basePuzzle
  if (pointer >= 1) {
    puzzle = applyRuleDiffs(puzzle, branch.initialDiffs)
  }
  for (let index = 0; index < pointer - 1; index += 1) {
    puzzle = applyRuleDiffs(puzzle, branch.traceSteps[index].diffs)
  }
  return puzzle
}

type View = {
  details: InferenceDetails
  id: string
  p: number
  playing: boolean
  settings: DisplaySettings
}
export function useBranch(speed: number) {
  const [view, set] = useState<View>()
  const branch =
    view?.details.branches.find((b) => b.id === view.id) ??
    view?.details.branches[0]
  const p = view?.p ?? 0
  const max = (branch?.traceSteps.length ?? 0) + 1
  const puzzle = useMemo(
    () =>
      view && branch ? buildBranchPuzzle(view.details, branch, p) : undefined,
    [branch, p, view],
  )
  useEffect(() => {
    if (!view) return
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role=dialog]'))
        set(undefined)
    }
    window.addEventListener('keydown', escape)
    const timer = view.playing
      ? setTimeout(
          () => set({ ...view, p: p + 1, playing: p + 1 < max }),
          playback.intervalMs / speed,
        )
      : undefined
    return () => {
      window.removeEventListener('keydown', escape)
      clearTimeout(timer)
    }
  }, [view, p, max, speed])
  const enter = (details: InferenceDetails, settings: DisplaySettings) =>
    set({
      details,
      id: details.defaultBranchId,
      p: 0,
      playing: false,
      settings,
    })
  if (!view || !branch || !puzzle) return { enter }
  const forced = branch.role === 'forced-conclusion'
  const rows = [
    {
      ruleId: '',
      ruleName: forced ? 'Forced conclusion' : 'Assumption',
      message: forced
        ? 'The contradiction forces this alternative.'
        : branch.label,
      diffs: branch.initialDiffs,
      affectedCells: [],
      affectedEdges: [],
      affectedSectors: [],
    },
    ...branch.traceSteps,
  ]
  const trial = branch.traceSteps[p - 2]
  const seek = (target: number) =>
    set({ ...view, p: Math.min(max, Math.max(0, target)), playing: false })
  const transport: Transport = {
    pointer: p,
    max,
    playing: view.playing,
    locked: false,
    finished: p === max,
    seek,
    next: () => seek(p + 1),
    toggle: () =>
      set({ ...view, p: p === max ? 0 : p, playing: !view.playing }),
    back: () => set(undefined),
  }
  const contradiction = p === max ? branch.contradiction : undefined
  const board = {
    puzzle,
    displaySettings: view.settings,
    onSetDisplayOption: (key: string, value: boolean) =>
      set({ ...view, settings: { ...view.settings, [key]: value } }),
    highlightedCells: trial?.affectedCells ?? [],
    highlightedColorCells:
      trial?.diffs.flatMap((d) => (d.kind === 'cell' ? [d.cellKey] : [])) ?? [],
    highlightedEdges: trial?.affectedEdges ?? [],
    highlightedLines: trial?.affectedLines ?? [],
    highlightedColorTiles: trial?.affectedTiles ?? [],
    trialDiffs: trial?.diffs,
    inferenceDiffs: p ? branch.initialDiffs : [],
    inferenceDiffRole: forced
      ? ('conclusion' as const)
      : ('assumption' as const),
    contradictionFocus: contradiction,
  }
  const explanation = (
    <>
      <select
        aria-label="Inference branch"
        value={branch.id}
        onChange={(e) =>
          set({ ...view, id: e.target.value, p: 0, playing: false })
        }
      >
        {view.details.branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label} · {b.status}
          </option>
        ))}
      </select>
      {contradiction && (
        <div role="alert">
          <strong>Contradiction</strong> · {contradiction.message}
        </div>
      )}
      {p === max && ['unresolved', 'exhausted'].includes(branch.status) && (
        <p>No conclusion within the trial budget.</p>
      )}
      {p === 0 && (
        <p>
          {view.details.conclusion === 'shared-consequence'
            ? 'Both branches imply the same consequence.'
            : 'A contradiction rules out one branch and forces the alternative.'}
        </p>
      )}
      {p > 1 && (
        <small>
          {forced ? 'Forced conclusion' : 'Assumption'} ·{' '}
          {changes(branch.initialDiffs)}
        </small>
      )}
    </>
  )
  return { enter, active: { transport, board, rows, explanation } }
}
