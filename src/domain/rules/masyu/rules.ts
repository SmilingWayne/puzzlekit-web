import type { Rule } from '../types'
import { createBlackPearlStrongInferenceRule } from './rules/blackPearlStrongInference'
import { createMasyuCandidateBridgeLineRule } from './rules/bridges'
import {
  createAdjacentWhitePearlsLookaheadRule,
  createBlackPearlCandidatePruningRule,
  createWhitePearlCandidatePruningRule,
} from './rules/candidates'
import {
  createMasyuColorLinePropagationRule,
  createMasyuColorPearlPropagationRule,
  createMasyuTileColorPropagationRule,
} from './rules/color'
import { createMasyuTileConnectivityCutColoringRule } from './rules/connectivity'
import { createMasyuCutParityRule } from './rules/cutParity'
import { createCellExitCompletionRule } from './rules/completion'
import { createLineComponentEndpointStrongInferenceRule } from './rules/lineComponentEndpointStrongInference'
import {
  createMasyuEmptyCellPrematureLoopRule,
  createPreventPrematureLoopRule,
} from './rules/loop'
import {
  createBlackDiagonalWhitePinchRule,
  createBlackFacingConsecutiveWhitesRule,
  createConsecutiveWhitePearlsStraightRule,
  createDoubleBlackSqueezeRule,
  createWhiteCorridorRule,
} from './rules/patterns'
import { createBlackPearlRule, createWhitePearlRule } from './rules/pearls'
import { createWhitePearlStrongInferenceRule } from './rules/whitePearlStrongInference'

export const deterministicMasyuRules: Rule[] = [
  createWhitePearlRule(),
  createBlackPearlRule(),
  createBlackFacingConsecutiveWhitesRule(),
  createBlackDiagonalWhitePinchRule(),
  createConsecutiveWhitePearlsStraightRule(),
  createWhiteCorridorRule(),
  createDoubleBlackSqueezeRule(),
  createMasyuTileColorPropagationRule(),
  createMasyuColorPearlPropagationRule(),
  createMasyuColorLinePropagationRule(),
  createMasyuTileConnectivityCutColoringRule(),
  createMasyuCandidateBridgeLineRule(),
  createPreventPrematureLoopRule(),
  createMasyuEmptyCellPrematureLoopRule(),
  createBlackPearlCandidatePruningRule(),
  createWhitePearlCandidatePruningRule(),
  createAdjacentWhitePearlsLookaheadRule(),
  createCellExitCompletionRule(),
  createMasyuCutParityRule(),
]

export const masyuRules: Rule[] = [
  ...deterministicMasyuRules,
  createBlackPearlStrongInferenceRule(() => deterministicMasyuRules),
  createLineComponentEndpointStrongInferenceRule(() => deterministicMasyuRules),
  createWhitePearlStrongInferenceRule(() => deterministicMasyuRules),
]
