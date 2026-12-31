import type { Rule } from '../types'
import { clueParityRule } from './rules/clueParity'
import { loopBlocksRule } from './rules/loopBlocks'
import {
  createColorCluePropagationRule,
  createColorConnectivityCutColoringRule,
  createColorEdgePropagationRule,
  createInsideReachabilityColoringRule,
  createColorOrthogonalConsensusPropagationRule,
  createColorOutsideSeedingRule,
  createColorSectorMaskPropagationRule,
  createOutsideReachabilityColoringRule,
} from './rules/color'
import { createColorAssumptionInferenceRule } from './rules/colorAssumptionInference'
import { createCellCountRule, createPreventPrematureLoopRule, createVertexDegreeRule } from './rules/core'
import {
  createAdjacentTwoThreeOppositeCrossRule,
  createContiguousThreeRunBoundariesRule,
  createDiagonalAdjacentThreeOuterCornersRule,
} from './rules/patterns'
import { createSectorParityInferenceRule } from './rules/sectorParityInference'
import { createApplySectorsInference } from './rules/sectorInference'
import {
  createClueVertexCandidateCombinationPruningRule,
  createSectorClueOneThreeIntraCellPropagationRule,
  createSectorConstraintEdgePropagationRule,
  createSectorDiagonalSharedVertexPropagationRule,
  createSectorNotOneClueTwoPropagationRule,
  createVertexCandidateEdgePruningRule,
  createVertexOnlyOneNonSectorBalanceRule,
} from './rules/sectorPropagation'
import { createStrongInferenceRule } from './rules/strongInference'

export const deterministicSlitherRules: Rule[] = [
  createContiguousThreeRunBoundariesRule(),
  createDiagonalAdjacentThreeOuterCornersRule(),
  createAdjacentTwoThreeOppositeCrossRule(),
  createCellCountRule(),
  createVertexDegreeRule(),
  createSectorConstraintEdgePropagationRule(),
  createColorOutsideSeedingRule(),
  createColorEdgePropagationRule(),
  createColorCluePropagationRule(),
  createColorSectorMaskPropagationRule(),
  createColorOrthogonalConsensusPropagationRule(),
  createInsideReachabilityColoringRule(),
  createOutsideReachabilityColoringRule(),
  createColorConnectivityCutColoringRule(),
  createPreventPrematureLoopRule(),
  createApplySectorsInference(),
  createSectorDiagonalSharedVertexPropagationRule(),
  createVertexCandidateEdgePruningRule(),
  createClueVertexCandidateCombinationPruningRule(),
  createSectorClueOneThreeIntraCellPropagationRule(),
  // createSectorConstraintEdgePropagationRule(),
  createVertexOnlyOneNonSectorBalanceRule(),
  createSectorNotOneClueTwoPropagationRule(),
  clueParityRule,
  loopBlocksRule,
]

export const slitherRules: Rule[] = [
  ...deterministicSlitherRules,
  createColorAssumptionInferenceRule(() => deterministicSlitherRules),
  createSectorParityInferenceRule(() => deterministicSlitherRules),
  createStrongInferenceRule(() => deterministicSlitherRules),
]
