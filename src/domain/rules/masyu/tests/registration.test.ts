import { describe, expect, it } from 'vitest'
import { deterministicMasyuRules } from '../rules'
import { runNextRule } from '../../engine'
import { masyuPlugin } from '../../../plugins/masyuPlugin'

describe('Masyu rule registration', () => {
  it('runs deterministic rules in pearl, pattern, color, loop and completion order', () => {
    expect(deterministicMasyuRules.map((rule) => rule.id)).toEqual([
      'white-pearl-rule',
      'black-pearl-rule',
      'masyu-black-facing-consecutive-whites',
      'masyu-black-diagonal-white-pinch',
      'masyu-consecutive-white-pearls-straight',
      'masyu-white-corridor',
      'masyu-double-black-squeeze',
      'masyu-tile-color-propagation',
      'masyu-color-pearl-propagation',
      'masyu-color-line-propagation',
      'masyu-tile-connectivity-cut-coloring',
      'masyu-candidate-bridge-line',
      'masyu-prevent-premature-loop',
      'masyu-empty-cell-premature-loop',
      'masyu-black-pearl-candidate-pruning',
      'masyu-white-pearl-candidate-pruning',
      'masyu-adjacent-white-pearls-lookahead',
      'cell-exit-completion',
      'masyu-cut-parity',
    ])
  })

  it('appends bounded inference in black-endpoint-white order', () => {
    expect(masyuPlugin.getRules().map((rule) => rule.id)).toEqual([
      ...deterministicMasyuRules.map((rule) => rule.id),
      'masyu-black-pearl-strong-inference',
      'masyu-line-component-endpoint-strong-inference',
      'masyu-white-pearl-strong-inference',
    ])
  })

  it('applies a line diff on the sample Masyu puzzle', () => {
    const puzzle = masyuPlugin.parse('https://puzz.link/p?mashu/5/5/001390360')
    const { step } = runNextRule(puzzle, masyuPlugin.getRules(), 1)

    expect(step?.ruleName).toBe('White Pearl Rule')
    expect(step?.diffs.some((diff) => diff.kind === 'line')).toBe(true)
  })
})
