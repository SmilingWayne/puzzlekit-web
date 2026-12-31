import { expect, it } from 'vitest'
import { changes } from './changes'

it('counts all six kinds of decisions independently of their supporting regions', () => {
  expect(
    changes([
      { kind: 'edge', edgeKey: '0,0-0,1', from: 'unknown', to: 'line' },
      { kind: 'line', lineKey: '0,0-0,1', from: 'unknown', to: 'blank' },
      { kind: 'cell', cellKey: '0,0', fromFill: null, toFill: 'green' },
      { kind: 'tile', tileKey: '0,0', fromFill: null, toFill: 'yellow' },
      { kind: 'sector', sectorKey: '0,0:nw', fromMask: 7, toMask: 5 },
      {
        kind: 'vertex',
        vertexKey: '0,0',
        fromCandidates: [[]],
        toCandidates: [],
      },
    ]),
  ).toBe('1 edge · 1 line cross · 1 cell · 1 tile · 1 sector · 1 vertex')
})
