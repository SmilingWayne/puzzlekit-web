import { useEffect, useMemo, useState } from 'react'
import { applyRuleDiffs } from '../../domain/rules/engine'
import type {
  InferenceBranch,
  InferenceDetails,
  RuleDiff,
} from '../../domain/rules/types'
import type { DisplaySettings } from '../solver/solverStore'
import { playback } from '../solver/execution'
import type { Transport } from '../solver/Player'
import { changes, describeChange, hasTrialEvidence } from './changes'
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

type Cursor = {
  details: InferenceDetails
  decisions?: RuleDiff[]
  id: string
  p: number
  playing: boolean
  settings: DisplaySettings
  jump?: number
}
type View = Cursor & { parent?: Cursor }

// Each Yajilin decision has one stage in each surviving branch. For
// placement trials it can already be part of the opening assumption.
function decisionStages(branch: InferenceBranch, decisions: RuleDiff[]) {
  const stages = new Map<string, number>()
  const key = (diff: RuleDiff) => {
    if (diff.kind === 'cell') return diff.cellKey + ':' + diff.toFill
    if (diff.kind === 'line') return diff.lineKey + ':' + diff.to
  }
  const record = (diffs: RuleDiff[], stage: number) => {
    for (const diff of diffs) {
      const id = key(diff)
      if (id) stages.set(id, stage)
    }
  }
  record(branch.initialDiffs, 1)
  branch.traceSteps.forEach((step, index) => record(step.diffs, index + 2))
  return decisions.flatMap((diff) => {
    const id = key(diff)
    const stage = id && stages.get(id)
    return stage ? [{ stage, label: describeChange(diff), diff }] : []
  })
}

export function useBranch(speed: number, mainDecisions?: RuleDiff[]) {
  const [view, set] = useState<View>()
  const branch =
    view?.details.branches.find((b) => b.id === view.id) ??
    view?.details.branches[0]
  const sharedYajilin =
    view?.details.basePuzzle.puzzleType === 'yajilin' &&
    view.details.conclusion === 'shared-consequence'
  const decisions = view?.decisions
  const jumps = useMemo(
    () =>
      sharedYajilin && branch && branch.status !== 'contradiction' && decisions
        ? decisionStages(branch, decisions)
        : [],
    [sharedYajilin, branch, decisions],
  )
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
        set(view.parent)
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
      decisions: mainDecisions,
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
  const evidence =
    !view.parent && view.details.kind === 'yajilin-strong'
      ? trial?.evidence
      : undefined
  const inspect = evidence?.branches.length
    ? () => {
        const first =
          evidence.conclusion === 'opposite-branch'
            ? evidence.branches.find((b) => b.status === 'contradiction')
            : evidence.branches.find((b) => b.status !== 'contradiction')
        const id = (first ?? evidence.branches[0]).id
        set({
          // Pause the parent and reconstruct the trial *before* this deduction.
          parent: { ...view, playing: false },
          details: {
            ...evidence,
            kind: view.details.kind,
            basePuzzle: buildBranchPuzzle(view.details, branch, p - 1),
            defaultBranchId: id,
          },
          decisions: trial.diffs,
          settings: view.settings,
          id,
          p: 0,
          playing: false,
        })
      }
    : undefined
  const selected = view.jump === undefined ? undefined : jumps[view.jump]
  const seek = (target: number, jump?: number) =>
    set({
      ...view,
      p: Math.min(max, Math.max(0, target)),
      playing: false,
      jump,
    })
  const transport: Transport = {
    pointer: p,
    max,
    playing: view.playing,
    locked: false,
    finished: p === max,
    seek,
    next: () => seek(p + 1),
    toggle: () =>
      set({
        ...view,
        p: p === max ? 0 : p,
        playing: !view.playing,
        jump: undefined,
      }),
    back: () => set(view.parent),
    parentStage: view.parent?.p,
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
    trialDiffs: selected ? [selected.diff] : trial?.diffs,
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
          set({
            ...view,
            id: e.target.value,
            p: 0,
            playing: false,
            jump: undefined,
          })
        }
      >
        {view.details.branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.label} · {b.status}
            {!view.parent && hasTrialEvidence(b) ? ' · ⑂+' : ''}
          </option>
        ))}
      </select>
      {jumps.length > 0 && (
        <select
          aria-label="Shared decisions"
          value={view.jump ?? ''}
          onChange={(e) => {
            const index = Number(e.target.value)
            seek(jumps[index].stage, index)
          }}
        >
          <option value="" disabled>
            Jump to a shared decision ({jumps.length})
          </option>
          {jumps.map(({ stage, label }, index) => (
            <option key={label} value={index}>
              {label} · Stage {stage}
            </option>
          ))}
        </select>
      )}
      {contradiction && (
        <div role="alert">
          <strong>Contradiction</strong> · {contradiction.message}
        </div>
      )}
      {p === max &&
        !sharedYajilin &&
        ['unresolved', 'exhausted'].includes(branch.status) && (
          <p>No conclusion within the trial budget.</p>
        )}
      {p === 0 && (
        <p>
          {sharedYajilin
            ? branch.status === 'contradiction'
              ? 'Follow this trial to see why it leads to a contradiction.'
              : 'All surviving branches imply the listed decisions. Select one to see where this branch establishes it.'
            : view.details.conclusion === 'shared-consequence'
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
  return { enter, active: { transport, board, rows, explanation, inspect } }
}
