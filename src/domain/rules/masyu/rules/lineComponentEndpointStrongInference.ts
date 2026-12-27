import { parseCellKey } from '../../../ir/keys'
import type { PuzzleIR } from '../../../ir/types'
import type { Rule, RuleApplication, RuleRuntimeContext } from '../../types'
import { getMasyuOpenLineComponents } from './lineGraph'
import {
  formatMasyuCellKeyLabel,
  formatMasyuLineLabel,
  getMasyuIncidentDirectionalLines,
  MASYU_DIRECTIONS,
  type MasyuDirectionalLine,
} from './shared'
import {
  buildMasyuInferenceDetails,
  runMasyuProbes,
  describeMasyuStrongTrialResult,
  STRONG_MAX_CANDIDATES,
  STRONG_MAX_MS,
  type MasyuLineAssumption,
  type MasyuStrongInferenceOptions,
} from './strongInference'

const ENDPOINT_STRONG_MAX_CANDIDATES = 60
const ENDPOINT_STRONG_MAX_MS = 3000

type LineComponentEndpointCandidate = {
  endpointKey: string
  endpointOrder: number
  componentEdgeCount: number
  unknowns: MasyuDirectionalLine[]
  assumed: MasyuDirectionalLine
}

const collectLineComponentEndpointCandidates = (
  puzzle: PuzzleIR,
  maxCandidates: number,
): LineComponentEndpointCandidate[] =>
  getMasyuOpenLineComponents(puzzle)
    .flatMap((component) =>
      component.endpointKeys.flatMap((endpointKey) => {
        const [row, col] = parseCellKey(endpointKey)
        const incident = getMasyuIncidentDirectionalLines(puzzle, endpointKey)
        const unknowns = MASYU_DIRECTIONS.flatMap((direction) => {
          const line = incident[direction]
          return line?.mark === 'unknown' ? [line] : []
        })
        if (unknowns.length < 2) {
          return []
        }
        return unknowns.map((assumed) => ({
          endpointKey,
          endpointOrder: row * puzzle.cols + col,
          componentEdgeCount: component.edgeCount,
          unknowns,
          assumed,
        }))
      }),
    )
    .sort(
      (left, right) =>
        left.unknowns.length - right.unknowns.length ||
        right.componentEdgeCount - left.componentEdgeCount ||
        left.endpointOrder - right.endpointOrder ||
        MASYU_DIRECTIONS.indexOf(left.assumed.direction) -
          MASYU_DIRECTIONS.indexOf(right.assumed.direction),
    )
    .slice(0, maxCandidates)

const buildCandidateAssumptions = (
  candidate: LineComponentEndpointCandidate,
): MasyuLineAssumption[] => [
  [candidate.assumed.lineKey, 'line'],
  ...candidate.unknowns
    .filter((line) => line.lineKey !== candidate.assumed.lineKey)
    .map((line): MasyuLineAssumption => [line.lineKey, 'blank']),
]

export const createLineComponentEndpointStrongInferenceRule = (
  getDeterministicRules: () => Rule[],
  options: MasyuStrongInferenceOptions = {},
): Rule => {
  const id = 'masyu-line-component-endpoint-strong-inference'
  const name = 'Masyu Line Component Endpoint Strong Inference'
  return {
    id,
    name,
    apply: (
      puzzle: PuzzleIR,
      runtimeContext?: RuleRuntimeContext,
    ): RuleApplication | null => {
      const candidates = collectLineComponentEndpointCandidates(
        puzzle,
        options.maxCandidates ??
          Math.min(ENDPOINT_STRONG_MAX_CANDIDATES, STRONG_MAX_CANDIDATES),
      )
      const limits = {
        ...options,
        maxMs: options.maxMs ?? Math.min(ENDPOINT_STRONG_MAX_MS, STRONG_MAX_MS),
      }
      return runMasyuProbes(puzzle, getDeterministicRules(), runtimeContext, id, name, limits, {
        candidates,
        assumptions: buildCandidateAssumptions,
        conclude: (candidate, branch, result) => {
          const diffs: RuleApplication['diffs'] = [
            {
              kind: 'line',
              lineKey: candidate.assumed.lineKey,
              from: 'unknown',
              to: 'blank',
            },
          ]
          return {
            message: `Masyu Line Component Endpoint Strong Inference: assuming the ${candidate.componentEdgeCount}-segment component at ${formatMasyuCellKeyLabel(
              candidate.endpointKey,
            )} continues ${candidate.assumed.direction} among ${candidate.unknowns.length} candidate directions (${branch.setupDescription}) leads to ${describeMasyuStrongTrialResult(
              result,
            )}, so ${formatMasyuLineLabel(candidate.assumed.lineKey)} is crossed out.`,
            diffs,
            affectedCells: [candidate.endpointKey],
            affectedLines: [candidate.assumed.lineKey],
            inferenceDetails: buildMasyuInferenceDetails(
              puzzle,
              `Assume the ${candidate.componentEdgeCount}-segment component at ${formatMasyuCellKeyLabel(
                candidate.endpointKey,
              )} continues ${candidate.assumed.direction}`,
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
