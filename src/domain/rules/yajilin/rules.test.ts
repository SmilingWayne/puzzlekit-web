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
import type { RuleStep } from '../types'
import { readBoard } from './board'
import { analyzeYajilinCompletion } from './completion'
import { placements } from './placements'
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
    const small = readBoard(parseYajilin('yajilin/5/2/42i'))
    expect(placements(small, small.rays[0])).toHaveLength(3)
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
          expect(proof.branches.some((b) => !b.contradiction)).toBe(true)
          for (const branch of proof.branches) {
            let state = applyRuleDiffs(proof.basePuzzle, branch.initialDiffs)
            for (const trial of branch.traceSteps) {
              const replay = rules
                .find((r) => r.id === trial.ruleId)!
                .apply(state)
              expect(replay?.diffs).toEqual(trial.diffs)
              state = applyRuleDiffs(state, trial.diffs)
            }
            if (branch.contradiction) {
              expect(branch.status).toBe('contradiction')
              expect(runNextRule(state, rules, 1).step).toBeNull()
            } else {
              // Every surviving branch must already contain the conclusion.
              expect(applyRuleDiffs(state, step.diffs)).toEqual(state)
            }
          }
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
})
