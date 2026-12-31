import type { PuzzleIR } from '../../ir/types'
import { notifyStrongInferenceCompleted } from '../engine'
import type {
  InferenceBranch,
  Rule,
  RuleApplication,
  RuleRuntimeContext,
  TrialTraceStep,
} from '../types'
import {
  BLACK,
  BLANK,
  WHITE,
  LINE,
  asDiff,
  readBoard,
  type Board,
  type Change,
  type Deduction,
} from './board'
import { deductions } from './deductions'
import { placements } from './placements'

function highlights(board: Board, focus: number[]) {
  return {
    cells: focus.filter((i) => i < board.size).map((i) => board.keys[i]),
    lines: focus.filter((i) => i >= board.size).map((i) => board.keys[i]),
  }
}

function application(board: Board, result: Deduction) {
  const { changes, focus, message } = result
  const { cells, lines } = highlights(board, [
    ...new Set([...focus, ...changes.map(([i]) => i)]),
  ])
  return {
    message,
    affectedCells: cells,
    affectedLines: lines,
    diffs: changes.map(([id, v]) => asDiff(board, id, v)),
  }
}

function getBoard(puzzle: PuzzleIR, ctx?: RuleRuntimeContext): Board {
  const cached = ctx?.cache.get('yajilin') as Board | undefined
  if (cached) return cached
  const board = readBoard(puzzle)
  ctx?.cache.set('yajilin', board)
  return board
}

const direct: Rule[] = deductions.map(({ id, name, find }) => ({
  id,
  name,
  apply(puzzle, ctx) {
    if (ctx?.cache.has('yajilin-conflict')) return null
    const board = getBoard(puzzle, ctx)
    const result = find(board)
    if (result?.conflict) ctx?.cache.set('yajilin-conflict', true)
    return result?.changes.length ? application(board, result) : null
  },
}))

type Trial = {
  values: Board['values']
  steps: { rule: (typeof deductions)[number]; result: Deduction }[]
  conflict?: Deduction
  exhausted?: boolean
}

// Only deterministic rules run inside a branch. Hitting a budget is never
// evidence of impossibility. Keep numeric steps until a proof is selected.
function probe(board: Board, assumptions: Change[], budget: number): Trial {
  const trial: Trial = { values: board.values.slice(), steps: [] }
  for (const [id, mark] of assumptions) trial.values[id] = mark
  const fork = { ...board, values: trial.values }
  while (trial.steps.length < budget) {
    let advanced = false
    for (const rule of deductions) {
      const result = rule.find(fork)
      if (!result) continue
      if (result.conflict) {
        trial.conflict = result
        return trial
      }
      trial.steps.push({ rule, result })
      for (const [slot, v] of result.changes) trial.values[slot] = v
      advanced = true
      break
    }
    if (!advanced) return trial
  }
  trial.exhausted = true
  return trial
}

function describe(board: Board, id: number, mark: number) {
  if (id < board.size)
    return board.labels[id] + (mark === BLACK ? ' is black' : ' is white')
  const { a, b } = board.links[id - board.size]
  return (
    board.labels[a] +
    '–' +
    board.labels[b] +
    (mark === LINE ? ' is drawn' : ' is excluded')
  )
}

function branch(
  board: Board,
  index: number,
  assumptions: Change[],
  trial?: Trial,
): InferenceBranch {
  const conflict = trial?.conflict
  return {
    id: 'choice-' + index,
    label:
      assumptions.length === 1
        ? describe(board, ...assumptions[0])
        : 'Black at ' +
          assumptions
            .filter(([, v]) => v === BLACK)
            .map(([id]) => board.labels[id])
            .join(', '),
    role: trial ? 'trial' : 'forced-conclusion',
    initialDiffs: assumptions.map((c) => asDiff(board, ...c)),
    status: !trial
      ? 'forced'
      : conflict
        ? 'contradiction'
        : trial.exhausted
          ? 'exhausted'
          : 'unresolved',
    traceSteps:
      trial?.steps.map(
        ({ rule, result }): TrialTraceStep => ({
          ruleId: rule.id,
          ruleName: rule.name,
          ...application(board, result),
          affectedEdges: [],
          affectedSectors: [],
        }),
      ) ?? [],
    contradiction: conflict
      ? {
          kind: conflict.conflict!,
          message: conflict.message,
          ...highlights(board, conflict.focus),
        }
      : undefined,
  }
}

function candidates({ size, values, incident, rays, links }: Board) {
  const weights = new Int32Array(values.length)
  for (const ray of rays) for (const i of ray.cells) weights[i] += 4
  for (let i = 0; i < size; i++) {
    let open = 0
    for (const { id } of incident[i]) if (!values[id]) open++
    weights[i] += 2 * (4 - open)
    if (values[i] === WHITE && open === 2)
      for (const { id } of incident[i]) weights[id] += 3
  }
  const slots: number[] = []
  for (let i = 0; i < size; i++) if (!values[i]) slots.push(i)
  for (const { id } of links) if (!values[id]) slots.push(id)
  return slots.sort((a, b) => weights[b] - weights[a])
}

function common(board: Board, trials: Trial[]) {
  const surviving = trials.filter((t) => !t.conflict)
  const changes: Change[] = []
  if (!surviving.length) return changes
  for (let i = 0; i < board.values.length; i++) {
    const v = surviving[0].values[i]
    if (!board.values[i] && v && surviving.every((t) => t.values[i] === v))
      changes.push([i, v])
  }
  return changes
}

const strong: Rule = {
  id: 'yajilin-strong',
  name: 'Yajilin Strong Inference',
  apply(puzzle, ctx) {
    if (ctx?.cache.has('yajilin-conflict')) return null
    const board = getBoard(puzzle, ctx)
    const slots = candidates(board)
    const start = performance.now()
    let candidateCount = slots.length
    let probeCount = 0,
      trialStepCount = 0
    const finish = (result: RuleApplication | null) => {
      notifyStrongInferenceCompleted(ctx, {
        ruleId: strong.id,
        ruleName: strong.name,
        candidateCount,
        probeCount,
        trialStepCount,
        probeDurationMs: performance.now() - start,
        outcome: result ? 'hit' : 'miss',
        producedDiffCount: result?.diffs.length ?? 0,
      })
      return result
    }
    const test = (assumptions: Change[]) => {
      const trial = probe(board, assumptions, 64)
      probeCount++
      trialStepCount += trial.steps.length
      return trial
    }
    const cap = Math.min(160, Math.max(8, Math.floor(32000 / board.size)))
    for (const id of slots.slice(0, cap)) {
      const positive = id < board.size ? BLACK : LINE
      const negative = id < board.size ? WHITE : BLANK
      const first = test([[id, positive]])
      const second = test([[id, negative]])
      if (first.conflict && second.conflict) return finish(null)
      let changes: Change[] = []
      let branches: InferenceBranch[]
      let message: string
      if (first.conflict || second.conflict) {
        const failed = first.conflict ? first : second
        const bad = first.conflict ? positive : negative
        const good = first.conflict ? negative : positive
        changes.push([id, good])
        branches = [
          branch(board, 1, [[id, bad]], failed),
          branch(board, 2, [[id, good]]),
        ]
        message =
          'Assume ' +
          describe(board, id, bad) +
          '. ' +
          failed.conflict!.message +
          ' Therefore ' +
          describe(board, id, good) +
          '.'
      } else {
        changes = common(board, [first, second])
        if (!changes.length) continue
        branches = [
          branch(board, 1, [[id, positive]], first),
          branch(board, 2, [[id, negative]], second),
        ]
        message =
          'Whether ' +
          describe(board, id, positive) +
          ' or ' +
          describe(board, id, negative) +
          ', both trials show that ' +
          describe(board, ...changes[0]) +
          (changes.length > 1
            ? '. Both branches agree on ' +
              changes.length +
              ' decisions in total.'
            : '.')
      }
      return finish({
        ...application(board, { changes, message, focus: [id] }),
        inferenceDetails: {
          kind: 'yajilin-strong',
          basePuzzle: puzzle,
          branches,
          defaultBranchId: branches[0].id,
          conclusion:
            first.conflict || second.conflict
              ? 'opposite-branch'
              : 'shared-consequence',
        },
      })
    }
    for (const ray of board.rays.slice(0, cap)) {
      const options = placements(board, ray)
      if (options.length < 2) continue
      candidateCount++
      const trials = options.map(test)
      const changes = common(board, trials)
      if (!changes.length) continue
      const branches = trials.map((trial, i) =>
        branch(board, i + 1, options[i], trial),
      )
      const survivors = trials.filter((t) => !t.conflict).length
      const focus = ray.end === undefined ? [ray.origin] : [ray.origin, ray.end]
      const message =
        'Test all ' +
        options.length +
        ' placements for ' +
        focus.map((i) => board.labels[i]).join(' minus ') +
        (survivors === 1
          ? '. Only one avoids contradiction, so '
          : '. In all ' + survivors + ' surviving cases, ') +
        describe(board, ...changes[0]) +
        '.'
      return finish({
        ...application(board, { changes, message, focus }),
        inferenceDetails: {
          kind: 'yajilin-strong',
          basePuzzle: puzzle,
          branches,
          defaultBranchId: branches.find((b) => !b.contradiction)!.id,
          conclusion: 'shared-consequence',
        },
      })
    }
    return finish(null)
  },
}

export const getYajilinRules = (): Rule[] => [...direct, strong]
