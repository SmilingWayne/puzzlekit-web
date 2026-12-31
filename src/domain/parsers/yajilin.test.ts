import { describe, expect, it } from 'vitest'
import dataset from '../../../dataset/public/yajilin.json'
import { validateBenchmarkManifest } from '../benchmark/manifest'
import { exportPuzzle } from '../exporters'
import { createYajilinPuzzle } from '../ir/yajilin'
import { detectPuzzle } from './detect'
import { parsePuzzleFromUrl, encodePuzzleToUrl } from './index'
import { parseYajilin, encodeYajilin } from './yajilin'

describe('Yajilin URL adapter', () => {
  it('decodes row-major directions, zero, unknown counts, and non-square dimensions', () => {
    const puzzle = parseYajilin('yajilin/4/2/10213a4fa4.a0./')
    expect([puzzle.rows, puzzle.cols]).toEqual([2, 4])
    expect(puzzle.cells).toEqual({
      '0,0': { clue: { kind: 'arrow', direction: 'up', value: 0 } },
      '0,1': { clue: { kind: 'arrow', direction: 'down', value: 1 } },
      '0,2': { clue: { kind: 'arrow', direction: 'left', value: 10 } },
      '0,3': { clue: { kind: 'arrow', direction: 'right', value: 15 } },
      '1,1': { clue: { kind: 'arrow', direction: 'right' } },
      '1,3': { clue: { kind: 'arrow', direction: 'none' } },
    })
    expect(Object.keys(puzzle.lines)).toHaveLength(10)
    expect(puzzle.lines['0,3-1,3']).toEqual({ mark: 'unknown' })
    expect(puzzle.tiles).toEqual({})
  })

  it('packs skips of 26 and values over 15, ignoring solver marks', () => {
    const puzzle = createYajilinPuzzle(2, 40)
    puzzle.cells['0,0'] = {
      clue: { kind: 'arrow', direction: 'right', value: 16 },
    }
    puzzle.cells['0,1'] = { fill: 'black' }
    puzzle.lines['1,0-1,1'].mark = 'line'
    const url = encodeYajilin(puzzle)
    expect(url).toBe('https://puzz.link/p?yajilin/40/2/910zzza')
    expect(parseYajilin(url).cells).toEqual({ '0,0': puzzle.cells['0,0'] })
  })

  it.each([
    'p?yajirin/v:/b/4/5/22202020p',
    'https://puzz.link/p/yajilin/b/4/5/22202020p',
    'http://pzv.jp/p.html?yajilin/b/4/5/22202020p&extra=1',
    'https://pzprxs.vercel.app/p?yajilin%2Fb%2F4%2F5%2F22202020p',
  ])('normalizes %s while preserving display flags', (url) => {
    const puzzle = parsePuzzleFromUrl(url)
    expect(encodePuzzleToUrl(puzzle, 'puzzlink')).toBe(
      'https://puzz.link/p?yajilin/b/4/5/22202020p',
    )
    expect(exportPuzzle({ pluginId: 'yajilin', puzzle }, 'pzplus')).toBe(
      'https://pzplus.tck.mn/p.html?yajilin/b/4/5/22202020p',
    )
  })

  it.each([
    'yajilin-regions/3/3/i',
    'yajilin/o/3/3/i',
    'yajilin/ob/3/3/i',
    'yajilin/v:custom/3/3/i',
    'yajilin/101/3/i',
    'yajilin/0/3/i',
    'yajilin/3/3/h',
    'yajilin/3/3/j',
    'yajilin/3/3/i21',
    'yajilin/3/3/h00',
    'yajilin/3/3/h1',
    'yajilin/3/3/h2z',
    'yajilin/3/3/h7f',
    'yajilin/3/3/h.',
    'https://puzz.link.example/p?yajilin/3/3/i',
  ])('rejects invalid or unsupported input %s', (url) => {
    expect(() => parseYajilin(url)).toThrow()
    expect(detectPuzzle(url)).toEqual([])
  })

  it('detects and round-trips the public benchmark manifest', () => {
    const { items } = validateBenchmarkManifest(dataset)
    expect(items.length).toBeGreaterThan(0)
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length)
    for (const { sourceUrl, width, height } of items) {
      const results = detectPuzzle(sourceUrl)
      expect(results).toHaveLength(1)
      const [{ pluginId, puzzle }] = results
      expect(pluginId).toBe('yajilin')
      expect([puzzle.cols, puzzle.rows]).toEqual([width, height])
      expect(encodeYajilin(puzzle)).toBe(sourceUrl)
    }
  })
})
