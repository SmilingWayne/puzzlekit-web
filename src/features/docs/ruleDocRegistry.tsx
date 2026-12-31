import Contradiction from '../../../docs/content/masyu/rules/contradiction.mdx'
import type { ComponentType } from 'react'
import BlackPearlRuleDoc from '../../../docs/content/masyu/rules/black-pearl-rule.mdx'
import WhitePearlRuleDoc from '../../../docs/content/masyu/rules/white-pearl-rule.mdx'
import AdjacentThreesRuleDoc from '../../../docs/content/slitherlink/rules/adjacent-threes.mdx'
import AdjacentTwoThreeOppositeCrossRuleDoc from '../../../docs/content/slitherlink/rules/adjacent-two-three-opposite-cross.mdx'
import CellClueCompletionRuleDoc from '../../../docs/content/slitherlink/rules/cell-clue-completion.mdx'
import DiagonalThreesRuleDoc from '../../../docs/content/slitherlink/rules/diagonal-threes.mdx'
import ColorEdgePropagationRuleDoc from '../../../docs/content/slitherlink/rules/color-edge-propagation.mdx'
import ColorCluePropagationRuleDoc from '../../../docs/content/slitherlink/rules/color-clue-propagation.mdx'
import ColorOutsideSeedingRuleDoc from '../../../docs/content/slitherlink/rules/color-outside-seeding.mdx'
import ColorSectorMaskPropagationRuleDoc from '../../../docs/content/slitherlink/rules/color-sector-mask-propagation.mdx'
import ColorOrthogonalConsensusPropagationRuleDoc from '../../../docs/content/slitherlink/rules/color-orthogonal-consensus-propagation.mdx'
import ColorConnectivityCutColoringRuleDoc from '../../../docs/content/slitherlink/rules/color-connectivity-cut-coloring.mdx'
import InsideReachabilityColoringRuleDoc from '../../../docs/content/slitherlink/rules/inside-reachability-coloring.mdx'
import OutsideReachabilityColoringRuleDoc from '../../../docs/content/slitherlink/rules/outside-reachability-coloring.mdx'
import ClueParityRuleDoc from '../../../docs/content/slitherlink/rules/clue-parity.mdx'
import LoopBlocksRuleDoc from '../../../docs/content/slitherlink/rules/loop-blocks.mdx'
import PreventPrematureLoopRuleDoc from '../../../docs/content/slitherlink/rules/prevent-premature-loop.mdx'
import SectorConstraintEdgePropagationRuleDoc from '../../../docs/content/slitherlink/rules/sector-constraint-edge-propagation.mdx'
import SectorDiagonalSharedVertexPropagationRuleDoc from '../../../docs/content/slitherlink/rules/sector-diagonal-shared-vertex-propagation.mdx'
import ClueVertexCandidateCombinationPruningRuleDoc from '../../../docs/content/slitherlink/rules/clue-vertex-candidate-combination-pruning.mdx'
import SectorClueOneThreeIntraCellPropagationRuleDoc from '../../../docs/content/slitherlink/rules/sector-clue-one-three-intra-cell-propagation.mdx'
import SectorNotOneClueTwoPropagationRuleDoc from '../../../docs/content/slitherlink/rules/sector-not-one-clue-two-propagation.mdx'
import SectorInferenceRuleDoc from '../../../docs/content/slitherlink/rules/sector-inference.mdx'
import VertexOnlyOneNonSectorBalanceRuleDoc from '../../../docs/content/slitherlink/rules/vertex-onlyone-non-sector-balance.mdx'
import ColorAssumptionInferenceRuleDoc from '../../../docs/content/slitherlink/rules/color-assumption-inference.mdx'
import SectorParityInferenceRuleDoc from '../../../docs/content/slitherlink/rules/sector-parity-inference.mdx'
import StrongInferenceRuleDoc from '../../../docs/content/slitherlink/rules/strong-inference.mdx'
import VertexCandidateEdgePruningRuleDoc from '../../../docs/content/slitherlink/rules/vertex-candidate-edge-pruning.mdx'
import VertexDegreeRuleDoc from '../../../docs/content/slitherlink/rules/vertex-degree.mdx'
import YajilinBlocked from '../../../docs/content/yajilin/rules/blocked.mdx'
import YajilinAdjacency from '../../../docs/content/yajilin/rules/adjacency.mdx'
import YajilinArrow from '../../../docs/content/yajilin/rules/arrow.mdx'
import YajilinDegree from '../../../docs/content/yajilin/rules/degree.mdx'
import YajilinLoop from '../../../docs/content/yajilin/rules/loop.mdx'
import YajilinParity from '../../../docs/content/yajilin/rules/parity.mdx'
import YajilinStrong from '../../../docs/content/yajilin/rules/strong.mdx'
import { puzzleRegistry } from '../../domain/plugins/registry'
import type { Rule } from '../../domain/rules/types'
import { ruleExamples, type RuleExampleData } from './ruleExamples'

export type RuleDocStatus = 'documented' | 'draft' | 'missing'

export type RuleDocEntry = {
  puzzleId: string
  ruleId: string
  title: string
  summary: string
  category: string
  content: ComponentType
  status: RuleDocStatus
  example?: RuleExampleData
}

const documentedContent: Record<
  string,
  { content: ComponentType; summary: string }
> = {
  'yajilin:yajilin-blocked': {
    content: YajilinBlocked,
    summary: 'Cross out every connection to a clue or black cell.',
  },
  'yajilin:yajilin-adjacency': {
    content: YajilinAdjacency,
    summary: 'Mark the cells beside a black cell white.',
  },
  'yajilin:yajilin-arrow': {
    content: YajilinArrow,
    summary:
      'Use arrow counts and spacing to place black cells and exclude lines.',
  },
  'yajilin:yajilin-degree': {
    content: YajilinDegree,
    summary:
      'Find cells with too few exits and complete the two lines through each white cell.',
  },
  'yajilin:yajilin-loop': {
    content: YajilinLoop,
    summary:
      'Avoid closing a path while another white cell still needs a visit.',
  },
  'yajilin:yajilin-parity': {
    content: YajilinParity,
    summary:
      'Use an even number of crossings to decide the last gap in a boundary.',
  },
  'yajilin:yajilin-strong': {
    content: YajilinStrong,
    summary: 'Compare choices to find a contradiction or a shared deduction.',
  },
  'masyu:masyu-black-pearl-strong-inference': {
    content: Contradiction,
    summary:
      'Test a continuation and rule it out when it leads to a contradiction.',
  },
  'masyu:white-pearl-rule': {
    content: WhitePearlRuleDoc,
    summary:
      'Keeps a white pearl straight while preserving its required adjacent turn.',
  },
  'masyu:black-pearl-rule': {
    content: BlackPearlRuleDoc,
    summary:
      'Forces a turn on a black pearl and straight continuation after each exit.',
  },
  'slitherlink:vertex-degree': {
    content: VertexDegreeRuleDoc,
    summary:
      'Forces or crosses out the remaining incident edges at a vertex once its loop degree is determined.',
  },
  'slitherlink:sector-constraint-edge-propagation': {
    content: SectorConstraintEdgePropagationRuleDoc,
    summary:
      'Completes the two edges of a corner sector once sector reasoning has fixed its allowed line count.',
  },
  'slitherlink:sector-inference': {
    content: SectorInferenceRuleDoc,
    summary:
      'Narrows corner-sector line counts from vertex flow, decided edges, and clue bookkeeping.',
  },
  'slitherlink:sector-diagonal-shared-vertex-propagation': {
    content: SectorDiagonalSharedVertexPropagationRuleDoc,
    summary:
      'Copies a narrowed sector line-count constraint to the diagonally opposite sector at the same vertex.',
  },
  'slitherlink:contiguous-three-run-boundaries': {
    content: AdjacentThreesRuleDoc,
    summary: 'Draws the forced repeating line pattern around adjacent 3 clues.',
  },
  'slitherlink:diagonal-adjacent-three-outer-corners': {
    content: DiagonalThreesRuleDoc,
    summary:
      'Draws the four forced outer-corner edges of diagonally adjacent 3 clues.',
  },
  'slitherlink:cell-count-completion': {
    content: CellClueCompletionRuleDoc,
    summary:
      'Completes or blanks every remaining unknown edge around a numbered clue when the clue count is already determined.',
  },
  'slitherlink:adjacent-two-three-opposite-cross': {
    content: AdjacentTwoThreeOppositeCrossRuleDoc,
    summary:
      "When a 2's far-side edge is crossed out beside a 3, forces the 3's opposite line and blanks the shared-side extensions.",
  },
  'slitherlink:color-edge-propagation': {
    content: ColorEdgePropagationRuleDoc,
    summary:
      'Keeps inside/outside coloring and edge decisions consistent across shared and boundary edges.',
  },
  'slitherlink:color-outside-seeding': {
    content: ColorOutsideSeedingRuleDoc,
    summary:
      'Colors unknown cells in a parity component once a boundary edge or known cell anchors inside/outside.',
  },
  'slitherlink:color-clue-propagation': {
    content: ColorCluePropagationRuleDoc,
    summary:
      'Colors numbered clue cells or their neighbors once inside/outside neighbor counts fix the clue bookkeeping.',
  },
  'slitherlink:color-sector-mask-propagation': {
    content: ColorSectorMaskPropagationRuleDoc,
    summary:
      'Links corner-sector line counts with the inside/outside colors of the two cells outside each corner.',
  },
  'slitherlink:color-orthogonal-consensus-propagation': {
    content: ColorOrthogonalConsensusPropagationRuleDoc,
    summary:
      'Colors an unknown cell to match its orthogonal neighbors once they all agree on inside or outside.',
  },
  'slitherlink:inside-reachability-coloring': {
    content: InsideReachabilityColoringRuleDoc,
    summary:
      'Floods from known inside cells through non-line passages and colors unreachable unknown cells outside.',
  },
  'slitherlink:outside-reachability-coloring': {
    content: OutsideReachabilityColoringRuleDoc,
    summary:
      'Floods from the exterior and known outside cells through non-line passages and colors unreachable unknown cells inside.',
  },
  'slitherlink:color-connectivity-cut-coloring': {
    content: ColorConnectivityCutColoringRuleDoc,
    summary:
      'Colors connectivity bottlenecks and line-separated pockets to keep inside and outside each connected.',
  },
  'slitherlink:clue-parity': {
    content: ClueParityRuleDoc,
    summary:
      'Combines even and odd clue counts to determine lines and crosses.',
  },
  'slitherlink:loop-blocks': {
    content: LoopBlocksRuleDoc,
    summary:
      'Removes edges outside every block that could contain the whole loop.',
  },
  'slitherlink:prevent-premature-loop': {
    content: PreventPrematureLoopRuleDoc,
    summary:
      'Rules out closures that leave other lines disconnected or clues unsatisfied.',
  },
  'slitherlink:vertex-candidate-edge-pruning': {
    content: VertexCandidateEdgePruningRuleDoc,
    summary:
      'Internal bookkeeping: maintains vertex candidate sets and syncs them with known edges; visible conclusions usually match Vertex Degree.',
  },
  'slitherlink:clue-vertex-candidate-combination-pruning': {
    content: ClueVertexCandidateCombinationPruningRuleDoc,
    summary:
      'Internal bookkeeping: enumerates clue-compatible four-corner vertex states; sector effects overlap with Sector Inference.',
  },
  'slitherlink:sector-clue-one-three-intra-cell-propagation': {
    content: SectorClueOneThreeIntraCellPropagationRuleDoc,
    summary:
      'With clue 1 or 3 and an exactly-one corner sector, crosses out or draws the two opposite cell edges.',
  },
  'slitherlink:vertex-onlyone-non-sector-balance': {
    content: VertexOnlyOneNonSectorBalanceRuleDoc,
    summary:
      'Completes the non-sector edges at a vertex once an exactly-one corner sector fixes how many outside lines remain.',
  },
  'slitherlink:sector-not-one-clue-two-propagation': {
    content: SectorNotOneClueTwoPropagationRuleDoc,
    summary:
      'On clue 2, blanks a not-one corner sector when the opposite diagonal sector already has a line.',
  },
  'slitherlink:color-assumption-inference': {
    content: ColorAssumptionInferenceRuleDoc,
    summary:
      'Colors an unknown cell when assuming the opposite inside/outside color contradicts the puzzle after deterministic propagation.',
  },
  'slitherlink:sector-parity-inference': {
    content: SectorParityInferenceRuleDoc,
    summary:
      'Decides both edges of a not-one sector, or shared downstream edges, by comparing line and blank parity trial branches.',
  },
  'slitherlink:strong-inference': {
    content: StrongInferenceRuleDoc,
    summary:
      'Probes high-value edge candidates with bounded trial branches to force a surviving assignment or a shared downstream consequence.',
  },
}

const getCategory = (rule: Rule): string => {
  if (
    rule.id.includes('strong') ||
    rule.id.includes('assumption') ||
    rule.id.includes('parity-inference')
  ) {
    return 'Bounded Inference'
  }
  if (rule.id.includes('color') || rule.id.includes('tile')) {
    return 'Color and Region Reasoning'
  }
  if (rule.id.includes('pruning')) {
    return 'Internal Candidate Propagation'
  }
  if (rule.id.includes('sector') || rule.id.includes('vertex')) {
    return 'Sector and Vertex Reasoning'
  }
  if (
    rule.id.includes('pearl') ||
    rule.id.includes('white') ||
    rule.id.includes('black')
  ) {
    return 'Pearl Techniques'
  }
  if (
    rule.id === 'yajilin-parity' ||
    rule.id.includes('loop') ||
    rule.id.includes('bridge') ||
    rule.id.includes('connectivity')
  ) {
    return 'Loop and Connectivity'
  }
  return 'Core Techniques'
}

export const getRuleDocPath = (puzzleId: string, ruleId: string): string =>
  `/docs/${encodeURIComponent(puzzleId)}/rules/${encodeURIComponent(ruleId)}`

export const ruleDocEntries = puzzleRegistry.all().flatMap((plugin) =>
  plugin.getRules().map((rule) => {
    const key = `${plugin.id}:${rule.id}`
    const documented = documentedContent[key]
    return {
      puzzleId: plugin.id,
      ruleId: rule.id,
      title:
        documented?.content === Contradiction
          ? 'Reasoning by contradiction'
          : rule.name,
      summary: documented?.summary ?? '',
      category: getCategory(rule),
      content: documented?.content,
      status: documented ? ('documented' as const) : ('draft' as const),
      example: ruleExamples[key],
    }
  }),
)

// Production coverage remains independently auditable. Only published articles
// appear in navigation, and multiple production rules can share one destination.
export const techniques: RuleDocEntry[] = ruleDocEntries.filter(
  (entry) => entry.status === 'documented',
)
const aliases: Record<string, string> = {
  'masyu:masyu-white-pearl-strong-inference':
    'masyu-black-pearl-strong-inference',
  'masyu:masyu-line-component-endpoint-strong-inference':
    'masyu-black-pearl-strong-inference',
}
export function getRuleDocEntry(puzzleId: string, ruleId: string) {
  const target = aliases[puzzleId + ':' + ruleId] ?? ruleId
  return techniques.find(
    (entry) => entry.puzzleId === puzzleId && entry.ruleId === target,
  )
}
