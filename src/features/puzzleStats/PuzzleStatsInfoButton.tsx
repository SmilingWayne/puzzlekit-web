import { useMemo, useState } from 'react'
import type { PuzzleIR } from '../../domain/ir/types'
import { puzzleRegistry } from '../../domain/plugins/registry'

type Props = {
  pluginId: string
  puzzle: PuzzleIR
}

export const PuzzleStatsInfoButton = ({ pluginId, puzzle }: Props) => {
  const [mode, setMode] = useState<'closed' | 'preview' | 'open'>('closed')
  const isOpen = mode !== 'closed'
  const stats = useMemo(() => {
    const plugin = puzzleRegistry.get(pluginId)
    return plugin?.getStats?.(puzzle) ?? null
  }, [pluginId, puzzle])

  if (!stats) {
    return null
  }

  return (
    <span className="puzzle-stats-anchor">
      <button
        type="button"
        className="puzzle-stats-info-trigger"
        aria-label="Show puzzle stats"
        aria-describedby={`${pluginId}-puzzle-stats-panel`}
        aria-expanded={isOpen}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setMode('closed')
        }}
        onClick={(event) => {
          event.currentTarget.focus()
          setMode(mode === 'open' ? 'closed' : 'open')
        }}
        onBlur={() => setMode('closed')}
        onFocus={() => setMode('preview')}
        onMouseEnter={() => setMode('preview')}
        onMouseLeave={() => {
          if (mode === 'preview') setMode('closed')
        }}
      >
        info
      </button>
      <span
        id={`${pluginId}-puzzle-stats-panel`}
        className="puzzle-stats-panel"
        role="tooltip"
        hidden={!isOpen}
      >
        <strong>{stats.title}</strong>
        {stats.groups.map((group) => (
          <span className="puzzle-stats-group" key={group.title}>
            <span className="puzzle-stats-group-title">{group.title}</span>
            {group.items.map((item) => (
              <span className="puzzle-stats-row" key={item.label}>
                <span>{item.label}</span>
                <span>{item.value}</span>
                <small>{item.detail}</small>
              </span>
            ))}
          </span>
        ))}
      </span>
    </span>
  )
}
