import { Link } from 'react-router-dom'
import MasyuOverview from '../../../docs/content/masyu/overview.mdx'
import SlitherlinkOverview from '../../../docs/content/slitherlink/overview.mdx'
import { puzzleRegistry } from '../../domain/plugins/registry'
import { getRuleDocPath, techniques } from './ruleDocRegistry'

const familyOverviews = {
  masyu: MasyuOverview,
  slitherlink: SlitherlinkOverview,
}

export const DocsIndex = ({ puzzleId }: { puzzleId?: string }) => {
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
        {puzzleId && puzzleId in familyOverviews ? (
          <div className="docs-prose docs-family-overview">
            {(() => {
              const Overview =
                familyOverviews[puzzleId as keyof typeof familyOverviews]
              return <Overview />
            })()}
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
                  {entries.length} techniques ·{' '}
                  {plugin.id === 'masyu'
                    ? 'Follow turns and straight sections through the pearls.'
                    : 'Combine clue counts, vertex degrees and loop connectivity.'}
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
