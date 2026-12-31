import { describe, expect, it } from 'vitest'
import dataset from '../../../../dataset/public/yajilin.json'
import { createYajilinPuzzle } from '../../ir/yajilin'
import { parseYajilin } from '../../parsers/yajilin'
import {
  applyRuleDiffs,
  buildPuzzleFromSteps,
  revertRuleDiffs,
  runNextRule,
} from '../engine'
import type { PuzzleIR } from '../../ir/types'
import type { RuleDiff, RuleStep, TrialTraceStep } from '../types'
import { deductions } from './deductions'
import { asDiff, readBoard, BLACK, WHITE } from './board'
import { analyzeYajilinCompletion } from './completion'
import { jointPlacements, placements } from './placements'
import { getYajilinRules } from './rules'

const rules = getYajilinRules()
const find = (name: string) => rules.find((r) => r.id === 'yajilin-' + name)!
describe('Yajilin direct deductions', () => {
  it('subtracts co-directed arrows and counts past other blocked clues', () => {
    const p = parseYajilin('yajilin/8/2/42a0.a41c40g')
    const step = find('arrow').apply(p)
    // One of the separated positions may be black, but neither is forced.
    expect(
      step?.diffs.every((d) => d.kind === 'cell' && d.cellKey.startsWith('1,')),
    ).toBe(true)
    p.cells['0,0'].clue = { kind: 'arrow', direction: 'right', value: 3 }
    expect(find('arrow').apply(p)?.affectedCells).toEqual(
      expect.arrayContaining(['0,0', '0,4']),
    )
    const deduced = applyRuleDiffs(p, find('arrow').apply(p)!.diffs)
    expect(deduced.cells['0,1'].fill).toBe('black')
    expect(deduced.cells['0,3'].fill).toBe('black')
    expect(deduced.cells['0,2'].fill).toBeUndefined()
    expect(deduced.cells['0,5']).toBeUndefined()
  })
  it('alternates odd runs and excludes each mandatory pair in even runs', () => {
    const p = parseYajilin('yajilin/9/2/44c0.di')
    const step = find('arrow').apply(p)!
    const after = applyRuleDiffs(p, step.diffs)
    expect([1, 2, 3].map((c) => after.cells['0,' + c].fill)).toEqual([
      'black',
      'white',
      'black',
    ])
    expect(after.lines['0,5-0,6'].mark).toBe('blank')
    expect(after.lines['0,7-0,8'].mark).toBe('blank')
    expect(after.lines['0,6-0,7'].mark).toBe('unknown')
    expect(revertRuleDiffs(after, step.diffs)).toEqual(p)
  })
  it('protects both neighbors of a two-exit corner even before deciding the corner', () => {
    const p = createYajilinPuzzle(4, 4)
    const after = applyRuleDiffs(p, find('degree').apply(p)!.diffs)
    expect(after.cells['0,0']).toBeUndefined()
    expect(after.cells['0,1'].fill).toBe('white')
    expect(after.cells['1,0'].fill).toBe('white')
  })
  it('uses the exterior face to close a cut with even crossing parity', () => {
    const p = createYajilinPuzzle(3, 4)
    p.lines['0,1-0,2'].mark = 'line'
    p.lines['1,1-1,2'].mark = 'blank'
    const step = find('parity').apply(p)!
    expect(step.diffs).toEqual([
      { kind: 'line', lineKey: '2,1-2,2', from: 'unknown', to: 'line' },
    ])
    expect(step.affectedLines).toHaveLength(3)
  })
  it('does not forbid a path from closing until another white cell is required', () => {
    const p = createYajilinPuzzle(3, 3)
    for (const k of ['0,0', '0,1', '1,0', '1,1']) p.cells[k] = { fill: 'white' }
    for (const k of ['0,0-0,1', '0,0-1,0', '1,0-1,1']) p.lines[k].mark = 'line'
    expect(find('loop').apply(p)).toBeNull()
    p.cells['2,2'] = { fill: 'white' }
    expect(find('loop').apply(p)?.diffs).toEqual([
      { kind: 'line', lineKey: '0,1-1,1', from: 'unknown', to: 'blank' },
    ])
  })
  it('drops the entire placement set when more than eight would be needed', () => {
    const b = readBoard(parseYajilin('yajilin/10/2/41s'))
    expect(placements(b, b.rays[0])).toEqual([])
    expect(placements(b, b.rays[0], 16)).toHaveLength(9)
    const many = readBoard(parseYajilin('yajilin/10/2/42s'))
    expect(placements(many, many.rays[0], 16)).toEqual([])
    const small = readBoard(parseYajilin('yajilin/5/2/42i'))
    expect(placements(small, small.rays[0])).toHaveLength(3)
  })
  it('retains all compatible assignments across parallel and crossing stretches', () => {
    const b = readBoard(createYajilinPuzzle(4, 4))
    const pair = (cells: number[]) =>
      placements(b, { origin: 15, count: 1, cells })
    expect(jointPlacements(b, pair([0, 1]), pair([4, 5]))).toEqual([
      [
        [0, BLACK],
        [1, WHITE],
        [4, WHITE],
        [5, BLACK],
      ],
      [
        [0, WHITE],
        [1, BLACK],
        [4, BLACK],
        [5, WHITE],
      ],
    ])
    expect(jointPlacements(b, pair([0, 1]), pair([1, 5]))).toEqual([
      [
        [0, BLACK],
        [1, WHITE],
        [5, BLACK],
      ],
      [
        [0, WHITE],
        [1, BLACK],
        [5, WHITE],
      ],
    ])
  })
})

describe('Yajilin terminal checks', () => {
  it('rejects disjoint loops despite full coverage and degree two', () => {
    const p = createYajilinPuzzle(2, 4)
    for (let i = 0; i < 8; i++)
      p.cells[Math.floor(i / 4) + ',' + (i % 4)] = { fill: 'white' }
    for (const [key, line] of Object.entries(p.lines))
      line.mark =
        key.endsWith(',1-0,2') || key.endsWith(',1-1,2') ? 'blank' : 'line'
    const report = analyzeYajilinCompletion(p)
    expect(report.stats.decidedRatio).toBe(1)
    expect(report.reasons).toEqual([
      'The white cells must form one connected loop.',
    ])
  })
  it('checks original arrow counts, adjacent shading and empty boards', () => {
    const p = parseYajilin('yajilin/4/2/410.f')
    p.cells['0,2'] = { fill: 'black' }
    p.cells['0,3'] = { fill: 'black' }
    const report = analyzeYajilinCompletion(p)
    expect(report.status).toBe('stalled')
    expect(report.reasons.join(' ')).toMatch(/sees 2.*touch/)
    expect(analyzeYajilinCompletion(createYajilinPuzzle(3, 3)).status).toBe(
      'stalled',
    )
  })
})

// Verify proofs from the recorded assumptions alone. No scout or second
// invocation of strong inference may be needed to justify a trial move.
function checkProof(
  base: PuzzleIR,
  proof: NonNullable<TrialTraceStep['evidence']>,
  conclusion: RuleDiff[],
  inner = false,
) {
  const b = readBoard(base)
  const options = proof.branches.map((branch) => branch.initialDiffs)
  const [first, second] = options
  if (first.length === 1) {
    expect(options).toHaveLength(2)
    const diff = first[0]
    const slot = b.keys.indexOf(
      diff.kind === 'cell'
        ? diff.cellKey
        : diff.kind === 'line'
          ? diff.lineKey
          : '',
    )
    expect(b.values[slot]).toBe(0)
    expect([first[0], second[0]]).toEqual(
      expect.arrayContaining([asDiff(b, slot, 1), asDiff(b, slot, 2)]),
    )
  } else {
    expect(options.length).toBeLessThanOrEqual(inner ? 8 : 16)
    const singles = b.rays
      .map((ray) => placements(b, ray, inner ? 8 : 16))
      .filter((group) => group.length)
    const short = singles.filter((g) => g.length <= 8)
    const pairs = inner
      ? []
      : short.flatMap((left) =>
          short
            .filter((right) => right !== left)
            .map((right) => jointPlacements(b, left, right)),
        )
    const possible = [...singles, ...pairs].map((group) =>
      group.map((option) => option.map((change) => asDiff(b, ...change))),
    )
    expect(possible).toContainEqual(options)
  }
  expect(proof.branches.some((branch) => !branch.contradiction)).toBe(true)
  let nested = 0
  for (const branch of proof.branches) {
    expect(branch.traceSteps.length).toBeLessThanOrEqual(inner ? 48 : 100)
    let state = applyRuleDiffs(base, branch.initialDiffs)
    for (const trial of branch.traceSteps) {
      if (trial.evidence) {
        expect(inner).toBe(false)
        expect(trial.ruleId).toBe('yajilin-strong')
        checkProof(state, trial.evidence, trial.diffs, true)
        nested++
      } else {
        const rule = rules.find((r) => r.id === trial.ruleId)!
        expect(rule.id).not.toBe('yajilin-strong')
        expect(rule.apply(state)?.diffs).toEqual(trial.diffs)
      }
      state = applyRuleDiffs(state, trial.diffs)
    }
    if (branch.contradiction) {
      expect(branch.status).toBe('contradiction')
      const board = readBoard(state)
      const conflict = deductions.map((rule) => rule.find(board)).find(Boolean)
      expect(conflict?.conflict).toBe(branch.contradiction.kind)
      expect(conflict?.message).toBe(branch.contradiction.message)
    } else {
      expect(applyRuleDiffs(state, conclusion)).toEqual(state)
    }
  }
  return nested
}

describe('Yajilin proof and replay', () => {
  it.each(['yajilin-10x10-7842', 'yajilin-16x6-9027'])(
    'can replay and reverse the full trace of %s',
    (id) => {
      const puzzle = parseYajilin(
        dataset.items.find((x) => x.id === id)!.sourceUrl,
      )
      const steps: RuleStep[] = []
      let current = puzzle
      let largest = 0
      const conclusions = new Set<string>()
      for (let n = 1; n <= 300; n++) {
        const { step, nextPuzzle } = runNextRule(current, rules, n)
        if (!step) break
        const proof = step.inferenceDetails
        if (proof) {
          largest = Math.max(largest, proof.branches.length)
          conclusions.add(proof.conclusion)
          expect(proof.basePuzzle).toEqual(current)
          checkProof(current, proof, step.diffs)
        }
        steps.push(step)
        current = nextPuzzle
      }
      expect(analyzeYajilinCompletion(current).status).toBe('solved')
      expect(conclusions).toContain('shared-consequence')
      if (id.endsWith('9027')) expect(largest).toBeGreaterThan(2)
      else expect(conclusions).toContain('opposite-branch')
      expect(buildPuzzleFromSteps(puzzle, steps, steps.length)).toEqual(current)
      for (const step of steps.reverse())
        current = revertRuleDiffs(current, step.diffs)
      expect(current).toEqual(puzzle)
    },
  )

  it('replays the inner proofs of a failed color and a shared arrow conclusion', () => {
    for (const url of [
      'yajilin/10/10/c2322d22a22t2211b11zf12p11m',
      'https://puzz.link/p?yajilin/10/10/c232222q31l41e41g20o11a11c11l41n',
    ]) {
      const initial = parseYajilin(url)
      let current = initial
      const steps: RuleStep[] = []
      let nested = 0
      for (let n = 1; n <= 100; n++) {
        const { step, nextPuzzle } = runNextRule(current, rules, n)
        if (!step) break
        if (step.inferenceDetails)
          nested += checkProof(current, step.inferenceDetails, step.diffs)
        steps.push(step)
        current = nextPuzzle
      }
      expect(nested).toBeGreaterThan(0)
      expect(analyzeYajilinCompletion(current).status).toBe('solved')
      expect(buildPuzzleFromSteps(initial, steps, steps.length)).toEqual(
        current,
      )
      for (const step of steps.reverse())
        current = revertRuleDiffs(current, step.diffs)
      expect(current).toEqual(initial)
    }
  })

  it('proves the final step of #7001 by combining both arrow counts', () => {
    let p = parseYajilin(
      'yajilin/b/10/10/x0.0.e1121d1121e0.0.e2121d2121e0.0.zb0.0.d',
    )
    for (let n = 1; n <= 42; n++) {
      const { step, nextPuzzle } = runNextRule(p, rules, n)
      expect(step).toBeTruthy()
      if (n === 42) {
        expect(step?.message).toContain(
          '6 compatible placements for R6C9 and R6C2',
        )
        const proof = step!.inferenceDetails!
        expect(proof.branches.filter((b) => b.contradiction)).toHaveLength(5)
        checkProof(p, proof, step!.diffs)
        expect(revertRuleDiffs(nextPuzzle, step!.diffs)).toEqual(p)
      }
      p = nextPuzzle
    }
    expect(analyzeYajilinCompletion(p).status).toBe('solved')
  })

  it('leaves a multiple-solution puzzle unresolved', () => {
    let p = parseYajilin('yajilin/7/5/20b0.b22w0.11c')
    for (let n = 1; n <= 100; n++) {
      const { step, nextPuzzle } = runNextRule(p, rules, n)
      if (!step) break
      p = nextPuzzle
    }
    expect(analyzeYajilinCompletion(p).status).toBe('stalled')
  })
})
