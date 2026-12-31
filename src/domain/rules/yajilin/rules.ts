import { makeScout } from './scout'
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
  type Ray,
  type Change,
  type Deduction,
} from './board'
import { deductions } from './deductions'
import { jointPlacements, placements } from './placements'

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
  steps: {
    rule: Pick<Rule, 'id' | 'name'>
    result: Deduction
    evidence?: TrialTraceStep['evidence']
  }[]
  conflict?: Deduction
  exhausted?: boolean
}

// A probe only runs direct deductions. We can resume an outer trial with a
// proven local conclusion. Its evidence is a leaf: it cannot start more probes.
const OUTER_STEPS = 100
const LOCAL_STEPS = 48
const MAX_CANDIDATES = 300
const MAX_STRONG_MS = 30_000
const MAX_LOCAL_PROOFS = 24

function probe(board: Board, assumptions: Change[], budget: number): Trial {
  const trial: Trial = { values: board.values.slice(), steps: [] }
  for (const [id, mark] of assumptions) trial.values[id] = mark
  settle(board, trial, budget)
  return trial
}

function settle(board: Board, trial: Trial, budget: number) {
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
        ({ rule, result, evidence }): TrialTraceStep => ({
          evidence,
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

type Choice = { id: number; first: Trial; second: Trial }
type Count = { probeCount: number; trialStepCount: number }
function impact(trial: Trial) {
  let n = 0
  for (const step of trial.steps) n += step.result.changes.length
  return n
}
function binary(board: Board, choice: Choice, inner = false) {
  const { id, first, second } = choice
  const positive = id < board.size ? BLACK : LINE
  const negative = id < board.size ? WHITE : BLANK
  if (first.conflict || second.conflict) {
    // Inside a trial we can exhibit one impossible option, apply its
    // complement, then show its contradiction by direct propagation.
    if (!inner && first.conflict && second.conflict) return null
    const failed = first.conflict ? first : second
    const bad = first.conflict ? positive : negative
    const good = first.conflict ? negative : positive
    const message =
      'Assume ' +
      describe(board, id, bad) +
      '. ' +
      failed.conflict!.message +
      ' Therefore ' +
      describe(board, id, good) +
      '.'
    const result: Deduction = { changes: [[id, good]], focus: [id], message }
    return {
      result,
      evidence: {
        branches: [
          branch(board, 1, [[id, bad]], failed),
          branch(board, 2, [[id, good]]),
        ],
        conclusion: 'opposite-branch' as const,
      },
    }
  }
  const changes = common(board, [first, second])
  if (!changes.length) return null
  const branches = [
    branch(board, 1, [[id, positive]], first),
    branch(board, 2, [[id, negative]], second),
  ]
  const message =
    'Whether ' +
    describe(board, id, positive) +
    ' or ' +
    describe(board, id, negative) +
    ', both trials show that ' +
    describe(board, ...changes[0]) +
    (changes.length > 1
      ? '. Both branches agree on ' + changes.length + ' decisions in total.'
      : '.')
  return {
    result: { changes, message, focus: [id] },
    evidence: { branches, conclusion: 'shared-consequence' as const },
  }
}

function arrowProof(
  board: Board,
  ray: Ray,
  options: Change[][],
  trials: Trial[],
  other?: Ray,
) {
  const changes = common(board, trials)
  if (!changes.length) return null
  const branches = trials.map((trial, i) =>
    branch(board, i + 1, options[i], trial),
  )
  const survivors = trials.filter((t) => !t.conflict).length
  const rays = other ? [ray, other] : [ray]
  const clues = rays.map((r) =>
    r.end === undefined ? [r.origin] : [r.origin, r.end],
  )
  const focus = clues.flat()
  const message =
    'Test all ' +
    options.length +
    (other ? ' compatible placements for ' : ' placements for ') +
    clues
      .map((ids) => ids.map((i) => board.labels[i]).join(' minus '))
      .join(' and ') +
    (survivors === 1
      ? '. Only one avoids contradiction, so '
      : '. In all ' + survivors + ' surviving cases, ') +
    describe(board, ...changes[0]) +
    '.'
  return {
    result: { changes, message, focus },
    evidence: { branches, conclusion: 'shared-consequence' as const },
  }
}
// Resume a non-refuted trial. Only an explicit proof can change its board.
// A candidate suggested by the scout is always rechecked by the direct rules.
function deepen(
  board: Board,
  trial: Trial,
  order: number[],
  count: Count,
  limit: number,
  scout: ReturnType<typeof makeScout>,
  deadline: number,
) {
  const local = { ...board, values: trial.values }
  const before = trial.steps.length
  let tested = 0
  function nextProof() {
    if (performance.now() >= deadline) return null
    const skip = new Set<number>()
    for (const id of order) {
      if (skip.has(id)) continue
      if (local.values[id]) continue
      if (!scout.binary(local, id)) continue
      if (tested++ >= limit) break
      const first = probe(
        local,
        [[id, id < board.size ? BLACK : LINE]],
        LOCAL_STEPS,
      )
      const second = probe(
        local,
        [[id, id < board.size ? WHITE : BLANK]],
        LOCAL_STEPS,
      )
      count.probeCount += 2
      count.trialStepCount += first.steps.length + second.steps.length
      const deduction = binary(local, { id, first, second }, true)
      if (!deduction) {
        for (const step of first.steps)
          for (const [slot, v] of step.result.changes)
            if (second.values[slot] && second.values[slot] !== v) skip.add(slot)
        continue
      }
      return deduction
    }
    if (tested < limit) {
      for (const ray of board.rays) {
        const options = placements(local, ray)
        if (options.length < 3 || !scout.group(local, options)) continue
        if (tested++ >= limit) break
        const trials = options.map((changes) =>
          probe(local, changes, LOCAL_STEPS),
        )
        count.probeCount += trials.length
        for (const t of trials) count.trialStepCount += t.steps.length
        const proof = arrowProof(local, ray, options, trials)
        if (proof) return proof
      }
    }
    return null
  }
  for (
    let round = 0;
    round < MAX_LOCAL_PROOFS && trial.steps.length < OUTER_STEPS;
    round++
  ) {
    const proof = nextProof()
    if (!proof) break
    trial.steps.push({ rule: strong, ...proof })
    for (const [slot, v] of proof.result.changes) trial.values[slot] = v
    settle(board, trial, OUTER_STEPS)
    if (trial.conflict) break
  }
  count.trialStepCount += trial.steps.length - before
}

type Group = { ray: Ray; options: Change[][]; trials: Trial[] }

// Prefer pairs with far-reaching consequences or a tight intersection.
// Caps select entire questions to ask. They never truncate the answers.
function pairedArrows(board: Board, groups: Group[]) {
  const shortlist = groups
    .map(({ ray, options, trials }) => ({
      ray,
      options,
      score: trials.reduce((sum, t) => sum + impact(t), 0) / trials.length,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 24)
  const pairs = []
  for (const [i, a] of shortlist.entries()) {
    for (const b of shortlist.slice(i + 1)) {
      const total = a.options.length * b.options.length
      if (total > 24) continue
      const options = jointPlacements(board, a.options, b.options)
      if (options.length < 2 || options.length > 16) continue
      const score = (a.score + b.score) * (2 - options.length / total)
      pairs.push({ first: a.ray, second: b.ray, options, score })
    }
  }
  return pairs.sort((a, b) => b.score - a.score).slice(0, 20)
}

const strong: Rule = {
  id: 'yajilin-strong',
  name: 'Yajilin Strong Inference',
  apply(puzzle, ctx) {
    if (ctx?.cache.has('yajilin-conflict')) return null
    const board = getBoard(puzzle, ctx)
    const slots = candidates(board)
    if (!slots.length) return null
    const start = performance.now()
    const deadline = start + MAX_STRONG_MS
    let candidateCount = slots.length
    const count: Count = { probeCount: 0, trialStepCount: 0 }
    const finish = (proof: ReturnType<typeof binary>) => {
      const result: RuleApplication | null = proof
        ? {
            ...application(board, proof.result),
            inferenceDetails: {
              kind: 'yajilin-strong',
              basePuzzle: puzzle,
              ...proof.evidence,
              defaultBranchId: (proof.evidence.conclusion === 'opposite-branch'
                ? proof.evidence.branches[0]
                : proof.evidence.branches.find((b) => !b.contradiction)!
              ).id,
            },
          }
        : null
      notifyStrongInferenceCompleted(ctx, {
        ruleId: strong.id,
        ruleName: strong.name,
        candidateCount,
        ...count,
        probeDurationMs: performance.now() - start,
        outcome: result
          ? 'hit'
          : performance.now() >= deadline
            ? 'timeout'
            : 'miss',
        producedDiffCount: result?.diffs.length ?? 0,
      })
      return result
    }
    const test = (assumptions: Change[]) => {
      const trial = probe(board, assumptions, OUTER_STEPS)
      count.probeCount++
      count.trialStepCount += trial.steps.length
      return trial
    }
    const ranked: (Choice & { score: number })[] = []
    const cap = Math.min(160, Math.max(8, Math.floor(32000 / board.size)))
    function compare(id: number) {
      const first = test([[id, id < board.size ? BLACK : LINE]])
      const second = test([[id, id < board.size ? WHITE : BLANK]])
      if (first.conflict && second.conflict) return false
      const choice = { id, first, second }
      const proof = binary(board, choice)
      if (proof) return proof
      // Give priority to splits whose consequences reach far on both sides.
      const a = impact(first),
        b = impact(second)
      ranked.push({ ...choice, score: a + b + Math.min(a, b) })
      return null
    }
    // Preserve the cheap first pass before trying longer case splits.
    for (const id of slots.slice(0, cap)) {
      const proof = compare(id)
      if (proof === false || performance.now() >= deadline) return finish(null)
      if (proof) return finish(proof)
    }
    const groups: Group[] = []
    for (const ray of board.rays.slice(0, cap)) {
      if (performance.now() >= deadline) return finish(null)
      const options = placements(board, ray)
      if (options.length < 2) continue
      candidateCount++
      const trials = options.map(test)
      const proof = arrowProof(board, ray, options, trials)
      if (proof) return finish(proof)
      groups.push({ ray, options, trials })
    }
    for (const id of slots.slice(cap, MAX_CANDIDATES)) {
      const proof = compare(id)
      if (proof === false || performance.now() >= deadline) return finish(null)
      if (proof) return finish(proof)
    }
    // Once single probes are exhausted, reuse their consequences as hints
    // for a second level. The two values of a cell/link occupy adjacent slots.
    ranked.sort((a, b) => b.score - a.score)
    const order = ranked.map((c) => c.id)
    const implications: Change[][] = []
    for (const { id, first, second } of ranked) {
      const n = 2 * id + (id < board.size ? BLACK : LINE) - 1
      implications[n] = first.steps.flatMap((step) => step.result.changes)
      implications[n ^ 1] = second.steps.flatMap((step) => step.result.changes)
    }
    const scout = makeScout(board, implications)
    for (const { ray, options, trials } of groups
      .filter((g) => g.options.length > 2)
      .slice(0, 15)) {
      if (performance.now() >= deadline) return finish(null)
      for (const trial of trials)
        if (!trial.conflict)
          deepen(board, trial, order, count, 40, scout, deadline)
      const proof = arrowProof(board, ray, options, trials)
      if (proof) return finish(proof)
    }
    const seen = new Set<number>()
    let remaining = Math.min(90, Math.max(10, Math.round(15000 / board.size)))
    for (const choice of ranked) {
      if (performance.now() >= deadline) return finish(null)
      if (seen.has(choice.id)) continue
      // A fact reversed by both alternatives gives an equivalent split.
      const { first, second } = choice
      for (const id of order)
        if (
          first.values[id] &&
          second.values[id] &&
          first.values[id] !== second.values[id]
        )
          seen.add(id)
      const lim = 24
      const left = impact(first) > impact(second) ? first : second
      const right = left === first ? second : first
      deepen(board, left, order, count, lim, scout, deadline)
      if (!left.conflict)
        deepen(board, right, order, count, lim, scout, deadline)
      const proof = binary(board, choice)
      if (proof) return finish(proof)
      if (--remaining === 0) break
    }
    // Compare wider stretches or a pair of short stretches only as a last
    // resort. Neither can start a third level of inference.
    function comparePlacements(first: Ray, options: Change[][], second?: Ray) {
      candidateCount++
      const trials = options.map(test)
      for (const trial of trials)
        if (!trial.conflict)
          deepen(board, trial, order, count, 24, scout, deadline)
      return arrowProof(board, first, options, trials, second)
    }
    for (const ray of board.rays.slice(0, cap)) {
      if (performance.now() >= deadline) return finish(null)
      const options = placements(board, ray, 16)
      if (options.length <= 8) continue
      const proof = comparePlacements(ray, options)
      if (proof) return finish(proof)
    }
    for (const { first, second, options } of pairedArrows(board, groups)) {
      if (performance.now() >= deadline) break
      const proof = comparePlacements(first, options, second)
      if (proof) return finish(proof)
    }
    return finish(null)
  },
}
export const getYajilinRules = (): Rule[] => [...direct, strong]
