import type { PuzzleIR } from '../../../ir/types'
import type { Rule, RuleApplication, RuleRuntimeContext } from '../../types'
import { getMasyuBlackPearlKeys } from './pearlSelectors'
import {
  formatMasyuCellKeyLabel,
  formatMasyuLineLabel,
  getMasyuDirectionalLine,
  getMasyuIncidentDirectionalLines,
  getMasyuTwoStepLine,
  MASYU_DIRECTIONS,
  oppositeMasyuDirection,
  type MasyuDirection,
} from './shared'
import {
  buildMasyuInferenceDetails,
  runMasyuProbes,
  describeMasyuStrongTrialResult,
  STRONG_MAX_CANDIDATES,
  type MasyuLineAssumption,
  type MasyuStrongInferenceOptions,
} from './strongInference'

type BlackPearlExitCandidate = {
  pearlKey: string
  direction: MasyuDirection
  firstLine: string
  secondLine: string
  oppositeLine: string | null
}

const isUndecidedBlackPearl = (puzzle: PuzzleIR, pearlKey: string): boolean =>
  Object.values(getMasyuIncidentDirectionalLines(puzzle, pearlKey)).some(
    (line) => line?.mark === 'unknown',
  )

const collectBlackPearlExitCandidates = (
  puzzle: PuzzleIR,
  maxCandidates: number,
): BlackPearlExitCandidate[] => {
  const candidates: BlackPearlExitCandidate[] = []
  for (const pearlKey of getMasyuBlackPearlKeys(puzzle)) {
    if (!isUndecidedBlackPearl(puzzle, pearlKey)) {
      continue
    }
    for (const direction of MASYU_DIRECTIONS) {
      const { first, second } = getMasyuTwoStepLine(puzzle, pearlKey, direction)
      if (!first || !second || first.mark !== 'unknown') {
        continue
      }
      const opposite = getMasyuDirectionalLine(
        puzzle,
        pearlKey,
        oppositeMasyuDirection(direction),
      )
      candidates.push({
        pearlKey,
        direction,
        firstLine: first.lineKey,
        secondLine: second.lineKey,
        oppositeLine: opposite?.lineKey ?? null,
      })
      if (candidates.length >= maxCandidates) {
        return candidates
      }
    }
  }
  return candidates
}

const buildCandidateAssumptions = (
  candidate: BlackPearlExitCandidate,
): MasyuLineAssumption[] => {
  const assumptions: MasyuLineAssumption[] = [
    [candidate.firstLine, 'line'],
    [candidate.secondLine, 'line'],
  ]
  if (candidate.oppositeLine) {
    assumptions.push([candidate.oppositeLine, 'blank'])
  }
  return assumptions
}

export const createBlackPearlStrongInferenceRule = (
  getDeterministicRules: () => Rule[],
  options: MasyuStrongInferenceOptions = {},
): Rule => {
  const id = 'masyu-black-pearl-strong-inference'
  const name = 'Black Pearl Strong Inference'
  return {
    id,
    name,
    apply: (
      puzzle: PuzzleIR,
      runtimeContext?: RuleRuntimeContext,
    ): RuleApplication | null => {
      const candidates = collectBlackPearlExitCandidates(
        puzzle,
        options.maxCandidates ?? STRONG_MAX_CANDIDATES,
      )
      return runMasyuProbes(puzzle, getDeterministicRules(), runtimeContext, id, name, options, {
        candidates,
        assumptions: buildCandidateAssumptions,
        conclude: (candidate, branch, result) => {
          const diffs: RuleApplication['diffs'] = [
            {
              kind: 'line',
              lineKey: candidate.firstLine,
              from: 'unknown',
              to: 'blank',
            },
          ]
          return {
            message:
              `Black Pearl Strong Inference: assuming ${formatMasyuCellKeyLabel(candidate.pearlKey)} exits ${candidate.direction} ` +
              `(${branch.setupDescription}) leads to ${describeMasyuStrongTrialResult(result)}, so ${formatMasyuLineLabel(
                candidate.firstLine,
              )} is crossed out.`,
            diffs,
            affectedCells: [candidate.pearlKey],
            affectedLines: [candidate.firstLine],
            inferenceDetails: buildMasyuInferenceDetails(
              puzzle,
              `Assume ${formatMasyuCellKeyLabel(candidate.pearlKey)} exits ${candidate.direction}`,
              branch,
              result,
              diffs,
            ),
          }
        },
      })
    },
  }
}
