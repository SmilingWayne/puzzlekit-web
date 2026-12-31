import { describe, expect, it } from 'vitest'
import { puzzleRegistry } from '../../domain/plugins/registry'
import {
  getRuleDocEntry,
  getRuleDocPath,
  ruleDocEntries,
} from './ruleDocRegistry'

describe('ruleDocRegistry', () => {
  it('registers every production rule exactly once', () => {
    const productionRules = puzzleRegistry
      .all()
      .flatMap((plugin) =>
        plugin.getRules().map((rule) => `${plugin.id}:${rule.id}`),
      )
    const documentedRules = ruleDocEntries.map(
      (entry) => `${entry.puzzleId}:${entry.ruleId}`,
    )

    expect(new Set(documentedRules).size).toBe(documentedRules.length)
    expect(documentedRules.sort()).toEqual(productionRules.sort())
  })

  it('resolves stable rule paths by puzzle id and rule id', () => {
    expect(getRuleDocPath('masyu', 'white-pearl-rule')).toBe(
      '/docs/masyu/rules/white-pearl-rule',
    )
    expect(getRuleDocEntry('masyu', 'white-pearl-rule')?.status).toBe(
      'documented',
    )
  })

  it('registers both cell-count-completion example cases', () => {
    expect(
      getRuleDocEntry(
        'slitherlink',
        'cell-count-completion',
      )?.example?.cases.map(({ id, title }) => ({ id, title })),
    ).toEqual([
      { id: 'satisfied-clue', title: 'Satisfied clue' },
      { id: 'all-edges-required', title: 'All remaining edges required' },
    ])
  })
})
it('maps three Masyu probes to one article and leaves missing techniques unlinked', () => {
  const article = getRuleDocEntry('masyu', 'masyu-black-pearl-strong-inference')
  expect(article?.title).toBe('Reasoning by contradiction')
  expect(getRuleDocEntry('masyu', 'masyu-white-pearl-strong-inference')).toBe(
    article,
  )
  expect(
    getRuleDocEntry('masyu', 'masyu-line-component-endpoint-strong-inference'),
  ).toBe(article)
  expect(getRuleDocEntry('masyu', 'masyu-cut-parity')).toBeUndefined()
})
