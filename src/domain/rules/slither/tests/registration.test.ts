import { expect, it } from 'vitest'
import { deterministicSlitherRules, slitherRules } from '../rules'

it('runs vertex and sector constraints before coloring, loop prevention and sector inference', () => {
  const ids = deterministicSlitherRules.map((rule) => rule.id)
  const start = ids.indexOf('vertex-degree')
  expect(start).toBeGreaterThanOrEqual(0)
  const ordered = [
    'vertex-degree',
    'sector-constraint-edge-propagation',
    'color-outside-seeding',
    'color-edge-propagation',
    'color-clue-propagation',
    'color-sector-mask-propagation',
    'color-orthogonal-consensus-propagation',
    'inside-reachability-coloring',
    'outside-reachability-coloring',
    'color-connectivity-cut-coloring',
    'prevent-premature-loop',
  ]
  expect(ids.slice(start, start + ordered.length)).toEqual(ordered)
  expect(ids.indexOf('sector-inference')).toBeGreaterThan(start + 1)
})

it('runs bounded inference after deterministic Slitherlink rules', () => {
  expect(slitherRules.map((rule) => rule.id)).toEqual([
    ...deterministicSlitherRules.map((rule) => rule.id),
    'color-assumption-inference',
    'sector-parity-inference',
    'strong-inference',
  ])
})
