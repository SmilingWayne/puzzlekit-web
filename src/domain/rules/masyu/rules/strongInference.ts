import { clonePuzzle } from '../../../ir/normalize'
import type { LineMark, PuzzleIR } from '../../../ir/types'
import { notifyStrongInferenceCompleted } from '../../engine'
import type {
  InferenceDetails,
  Rule,
  RuleApplication,
  RuleRuntimeContext,
  StrongInferenceOutcome,
} from '../../types'
import { applyMasyuLineAssumption, runMasyuTrialUntilFixpoint, type MasyuTrialResult } from './trial'
import { formatMasyuLineLabel } from './shared'

export type MasyuStrongInferenceOptions = {
  maxCandidates?: number
  maxTrialSteps?: number
  maxMs?: number
}

export type MasyuStrongBranch = {
  puzzle: PuzzleIR
  setupOk: boolean
  setupDescription: string
  assumptionDiffs: RuleApplication['diffs']
}

export type MasyuLineAssumption = [lineKey: string, mark: LineMark]

export type MasyuStrongInferenceTracker = {
  recordProbe: (result: MasyuTrialResult) => void
  complete: (
    outcome: StrongInferenceOutcome,
    producedDiffCount?: number,
  ) => void
}

export const STRONG_MAX_CANDIDATES = 300
export const STRONG_MAX_TRIAL_STEPS = 100
export const STRONG_MAX_MS = 30000

const NOOP_STRONG_INFERENCE_TRACKER: MasyuStrongInferenceTracker = {
  recordProbe: () => {},
  complete: () => {},
}

export const createMasyuStrongInferenceTracker = (
  runtimeContext: RuleRuntimeContext | undefined,
  ruleId: string,
  ruleName: string,
  candidateCount: number,
): MasyuStrongInferenceTracker => {
  if (!runtimeContext?.observer?.onStrongInferenceCompleted) {
    return NOOP_STRONG_INFERENCE_TRACKER
  }

  let probeCount = 0
  let trialStepCount = 0
  let probeDurationMs = 0
  let completed = false

  return {
    recordProbe: (result) => {
      probeCount += 1
      trialStepCount += result.stepsRun
      probeDurationMs += result.elapsedMs
    },
    complete: (outcome, producedDiffCount = 0) => {
      if (completed) {
        return
      }
      completed = true
      notifyStrongInferenceCompleted(runtimeContext, {
        ruleId,
        ruleName,
        candidateCount,
        probeCount,
        trialStepCount,
        probeDurationMs,
        outcome,
        producedDiffCount,
      })
    },
  }
}

export const deriveMasyuStrongProbeBudgets = (
  maxTrialSteps: number,
): number[] => {
  const cappedMax = Math.max(1, maxTrialSteps)
  return [12, 36, cappedMax]
    .map((budget) => Math.min(budget, cappedMax))
    .filter((budget, index, arr) => arr.indexOf(budget) === index)
}

export const buildMasyuStrongBranch = (
  puzzle: PuzzleIR,
  assumptions: MasyuLineAssumption[],
): MasyuStrongBranch => {
  // Assumptions replace line entries. Subsequent engine diffs copy each changed bucket.
  const branch = { ...puzzle, lines: { ...puzzle.lines } }
  let setupOk = true
  for (const [lineKeyValue, mark] of assumptions) {
    setupOk = applyMasyuLineAssumption(branch, lineKeyValue, mark) && setupOk
  }

  const setupDescription = assumptions
    .map(
      ([lineKeyValue, mark]) => `${formatMasyuLineLabel(lineKeyValue)} ${mark}`,
    )
    .join(', ')

  return {
    puzzle: branch,
    setupOk,
    setupDescription,
    assumptionDiffs: assumptions.map(([lineKeyValue, mark]) => ({
      kind: 'line',
      lineKey: lineKeyValue,
      from: puzzle.lines[lineKeyValue]?.mark ?? 'unknown',
      to: mark,
    })),
  }
}

export const immediateMasyuStrongContradictionResult = (
  puzzle: PuzzleIR,
): MasyuTrialResult => ({
  contradiction: true,
  timedOut: false,
  exhausted: false,
  puzzle,
  stepsRun: 0,
  elapsedMs: 0,
  contradictionReason: {
    kind: 'line-assumption',
    message:
      'line-assumption contradiction: this assumption conflicts with an already decided Masyu line',
    lines: [],
  },
  traceSteps: [],
})

export const buildMasyuInferenceDetails = (
  puzzle: PuzzleIR,
  branchLabel: string,
  branch: MasyuStrongBranch,
  result: MasyuTrialResult,
  conclusionDiffs: RuleApplication['diffs'],
): InferenceDetails => {
  const contradiction =
    result.contradictionReason?.kind === 'line-assumption'
      ? {
          ...result.contradictionReason,
          lines: branch.assumptionDiffs.flatMap((diff) =>
            diff.kind === 'line' ? [diff.lineKey] : [],
          ),
        }
      : result.contradictionReason
  return {
    kind: 'masyu-strong',
    conclusion: 'opposite-branch',
    basePuzzle: clonePuzzle(puzzle),
    defaultBranchId: 'assumption',
    branches: [
      {
        id: 'assumption',
        label: branchLabel,
        role: 'trial',
        initialDiffs: branch.assumptionDiffs,
        status: result.contradiction
          ? 'contradiction'
          : result.exhausted
            ? 'exhausted'
            : 'unresolved',
        traceSteps: result.traceSteps,
        contradiction,
      },
      {
        id: 'conclusion',
        label: 'Forced conclusion',
        role: 'forced-conclusion',
        initialDiffs: conclusionDiffs,
        status: 'forced',
        traceSteps: [],
      },
    ],
  }
}

export const describeMasyuStrongTrialResult = (
  result: MasyuTrialResult,
): string => {
  if (result.contradiction) {
    return `${result.contradictionReason?.message ?? 'a contradiction'} after ${result.stepsRun} ${
      result.stepsRun === 1 ? 'step' : 'steps'
    }`
  }
  if (result.exhausted) {
    return `no contradiction within ${result.stepsRun} trial steps`
  }
  return `no contradiction after ${result.stepsRun} ${result.stepsRun === 1 ? 'step' : 'steps'}`
}

type ProbePlan<T> = {
  candidates: T[]
  // White pearls have two branches per candidate in the summary.
  candidateCount?: number
  assumptions: (candidate: T) => MasyuLineAssumption[]
  conclude: (
    candidate: T,
    branch: MasyuStrongBranch,
    result: MasyuTrialResult,
  ) => RuleApplication | null
}

type Checkpoint = {
  branch: MasyuStrongBranch
  stepsRun: number
  traceSteps: MasyuTrialResult['traceSteps']
}

// Checkpoints live only for this rule call. No result from an earlier board
// can suppress a probe, and only budget-limited branches survive a round.
export const runMasyuProbes = <T>(
  puzzle: PuzzleIR,
  rules: Rule[],
  context: RuleRuntimeContext | undefined,
  id: string,
  name: string,
  options: MasyuStrongInferenceOptions,
  plan: ProbePlan<T>,
): RuleApplication | null => {
  const tracker = createMasyuStrongInferenceTracker(
    context, id, name, plan.candidateCount ?? plan.candidates.length,
  )
  const deadline = Date.now() + (options.maxMs ?? STRONG_MAX_MS)
  const budgets = deriveMasyuStrongProbeBudgets(options.maxTrialSteps ?? STRONG_MAX_TRIAL_STEPS)
  let pending = new Map<number, Checkpoint | undefined>()
  plan.candidates.forEach((_, index) => pending.set(index, undefined))

  for (const budget of budgets) {
    const next = new Map<number, Checkpoint>()
    for (const [index, prior] of pending) {
      if (Date.now() > deadline) {
        tracker.complete('timeout')
        return null
      }
      const candidate = plan.candidates[index]
      const assumptions = plan.assumptions(candidate)
      if (!assumptions.length) continue
      const branch = prior?.branch ?? buildMasyuStrongBranch(puzzle, assumptions)
      const resumedSteps = prior?.stepsRun ?? 0
      const segment = !branch.setupOk
        ? immediateMasyuStrongContradictionResult(branch.puzzle)
        : runMasyuTrialUntilFixpoint(
            branch.puzzle, rules, budget - resumedSteps, deadline, resumedSteps,
          )
      tracker.recordProbe(segment)
      if (context?.observer?.onMasyuProbe) {
        try {
          context.observer.onMasyuProbe({
            solverStepNumber: context.solverStepNumber,
            ruleId: id,
            candidateIndex: index,
            assumptions: assumptions.map(([key, mark]) => [key, mark]),
            budget,
            resumedSteps,
            executedSteps: segment.stepsRun,
            elapsedMs: segment.elapsedMs,
            outcome: segment.timedOut ? 'timeout' : segment.contradiction ? 'contradiction'
              : segment.exhausted ? 'exhausted' : 'fixed',
          })
        } catch {
          // Diagnostic observers cannot change the search.
        }
      }
      if (segment.timedOut) {
        tracker.complete('timeout')
        return null
      }
      if (!segment.contradiction && !segment.exhausted) continue
      const stepsRun = resumedSteps + segment.stepsRun
      const traceSteps = prior ? prior.traceSteps.concat(segment.traceSteps) : segment.traceSteps
      if (segment.exhausted) {
        if (budget < budgets[budgets.length - 1]) {
          next.set(index, { branch: { ...branch, puzzle: segment.puzzle }, stepsRun, traceSteps })
        }
        continue
      }
      const conclusion = plan.conclude(
        candidate,
        branch,
        { ...segment, stepsRun, traceSteps },
      )
      if (conclusion) {
        tracker.complete('hit', conclusion.diffs.length)
        return conclusion
      }
    }
    if (!next.size) break
    pending = next
  }
  tracker.complete('miss')
  return null
}
