import { expect, it } from 'vitest'
import { getCellEdgeKeys } from '../../../ir/keys'
import { createSlitherPuzzle } from '../../../ir/slither'
import { decodeSlitherFromPuzzlink } from '../../../parsers/puzzlink'
import { runNextRule } from '../../engine'
import { slitherRules } from '../rules'
import { clueParityRule } from '../rules/clueParity'
import { loopBlocksRule } from '../rules/loopBlocks'
import { getEdgeDiffKeys, setClue } from './testUtils'

it('cancels the shared edge of two border clues to determine its extension', () => {
  const puzzle = createSlitherPuzzle(4, 3)
  setClue(puzzle, 1, 0, 1)
  setClue(puzzle, 2, 0, 1)
  puzzle.edges['1,0-1,1'].mark = 'blank'
  puzzle.edges['3,0-3,1'].mark = 'blank'
  expect(clueParityRule.apply(puzzle)?.diffs).toEqual([
    { kind: 'edge', edgeKey: '2,1-2,2', from: 'unknown', to: 'blank' },
  ])
})

it('explains the shared neighbors and reuses their color relation in one step', () => {
  let puzzle = decodeSlitherFromPuzzlink(
    'https://puzz.link/p?slither/5/5/g77272ca27277c',
  )
  for (let n = 1; n <= 10; n++)
    puzzle = runNextRule(puzzle, slitherRules, n).nextPuzzle
  const result = clueParityRule.apply(puzzle)!
  expect(result.diffs).toHaveLength(5)
  expect(result.message).toContain('R4C1 and R5C2 share three neighbors')
  expect(result.message).toContain('Use R3C1 = R3C2 from above')
})

it('keeps both cycles at a cut vertex until a line selects one', () => {
  const puzzle = createSlitherPuzzle(2, 2)
  for (const key of ['0,1-0,2', '0,2-1,2', '1,0-2,0', '2,0-2,1']) {
    puzzle.edges[key].mark = 'blank'
  }
  expect(loopBlocksRule.apply(puzzle)).toBeNull()
  puzzle.edges['0,0-0,1'].mark = 'line'
  expect(getEdgeDiffKeys(loopBlocksRule.apply(puzzle))).toEqual(
    getCellEdgeKeys(1, 1),
  )
})
