import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import MasyuOverview from '../../../docs/content/masyu/overview.mdx'
import SlitherlinkOverview from '../../../docs/content/slitherlink/overview.mdx'
import YajilinOverview from '../../../docs/content/yajilin/overview.mdx'
import { puzzleRegistry } from '../../domain/plugins/registry'
import { getRuleDocPath, techniques } from './ruleDocRegistry'

const families: Record<string, { Overview: ComponentType; summary: string }> = {
  masyu: {
    Overview: MasyuOverview,
    summary: 'Follow turns and straight sections through the pearls.',
  },
  slitherlink: {
    Overview: SlitherlinkOverview,
    summary: 'Combine clue counts, vertex degrees and loop connectivity.',
  },
  yajilin: {
    Overview: YajilinOverview,
    summary:
      'Count black cells along arrows and route the loop through the rest.',
  },
}

export const DocsIndex = ({ puzzleId }: { puzzleId?: string }) => {
  const Overview = puzzleId && families[puzzleId]?.Overview
  const plugins = puzzleRegistry
    .all()
    .filter((plugin) => plugin.getRules().length > 0)
    .filter((plugin) => !puzzleId || plugin.id === puzzleId)

  return (
    <div className="docs-index">
      <section className="docs-intro panel-card">
        <h1>
          {puzzleId
            ? `${puzzleRegistry.get(puzzleId)?.displayName ?? puzzleId} Techniques`
            : 'Techniques'}
        </h1>
        <p>
          Choose a technique to see when it applies and which moves it forces.
        </p>
        {Overview ? (
          <div className="docs-prose docs-family-overview">
            <Overview />
          </div>
        ) : null}
      </section>
      {plugins.map((plugin) => {
        const entries = techniques.filter(
          (entry) => entry.puzzleId === plugin.id,
        )
        const categories = Array.from(
          new Set(entries.map((entry) => entry.category)),
        )
        return (
          <section className="panel-card docs-family" key={plugin.id}>
            <header>
              <div>
                <h2>{plugin.displayName}</h2>
                <p>
                  {entries.length} techniques · {families[plugin.id]?.summary}
                </p>
              </div>
              {!puzzleId ? (
                <Link to={`/docs/${plugin.id}`}>Puzzle rules</Link>
              ) : null}
            </header>
            {categories.map((category) => (
              <div className="docs-rule-group" key={category}>
                <h3>{category}</h3>
                <div className="docs-rule-list">
                  {entries
                    .filter((entry) => entry.category === category)
                    .map((entry) => (
                      <Link
                        key={entry.ruleId}
                        to={getRuleDocPath(entry.puzzleId, entry.ruleId)}
                      >
                        <span>{entry.title}</span>
                        <small>{entry.summary}</small>
                      </Link>
                    ))}
                </div>
              </div>
            ))}
          </section>
        )
      })}
    </div>
  )
}
