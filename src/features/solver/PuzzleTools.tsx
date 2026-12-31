import { useEffect, useRef, useState, type ReactNode } from 'react'
import { exporters, exportPuzzle } from '../../domain/exporters'
import type { ExportFormat } from '../../domain/exporters/types'
import { detectPuzzle } from '../../domain/parsers/detect'
import { StatsPanel } from '../stats/StatsPanel'
import {
  DEFAULT_MASYU_SAMPLE_URL,
  DEFAULT_SLITHERLINK_SAMPLE_URL,
  DEFAULT_YAJILIN_SAMPLE_URL,
  useSolverStore,
} from './solverStore'

function Dialog({
  close,
  children,
  title,
}: {
  close: () => void
  children: ReactNode
  title: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal?.()
    return () => el.close?.()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      open={typeof HTMLDialogElement.prototype.showModal !== 'function'}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  )
}
function OpenPuzzle({ close }: { close: () => void }) {
  const [url, setUrl] = useState('')
  const [choices, setChoices] = useState<ReturnType<typeof detectPuzzle>>()
  const load = useSolverStore((s) => s.loadPuzzle)
  function open(sourceUrl: string, id?: string) {
    const matches = detectPuzzle(sourceUrl)
    const choice = id
      ? matches.find((m) => m.pluginId === id)
      : matches.length === 1
        ? matches[0]
        : undefined
    if (!choice) return setChoices(matches)
    load(choice.puzzle, { sourceUrl, pluginId: choice.pluginId })
    close()
  }
  return (
    <Dialog close={close} title="Open Puzzle">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          open(url.trim())
        }}
      >
        <label>
          Puzzle URL
          <input
            required
            placeholder="Paste puzz.link, Penpa+ or compatible URL"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setChoices(undefined)
            }}
          />
        </label>
        {choices?.length === 0 && (
          <p role="alert">
            Import failed. Check the URL and try a Slitherlink, Masyu or Yajilin
            puzzle.
          </p>
        )}
        {choices && choices.length > 1 && (
          <>
            Choose the puzzle type{' '}
            {choices.map((c) => (
              <button
                type="button"
                key={c.pluginId}
                onClick={() => open(url.trim(), c.pluginId)}
              >
                {c.label}
              </button>
            ))}
          </>
        )}
        <button type="button" onClick={close}>
          Cancel
        </button>{' '}
        <button className="primary">Open</button>
      </form>
      <h3>Try a sample</h3>
      <button onClick={() => open(DEFAULT_SLITHERLINK_SAMPLE_URL)}>
        Slitherlink
      </button>{' '}
      <button onClick={() => open(DEFAULT_MASYU_SAMPLE_URL)}>Masyu</button>{' '}
      <button onClick={() => open(DEFAULT_YAJILIN_SAMPLE_URL)}>Yajilin</button>
      <h3>Create on puzz.link</h3>
      <a href="https://puzz.link/p?slither" target="_blank" rel="noreferrer">
        Slitherlink editor ↗
      </a>{' '}
      ·{' '}
      <a href="https://puzz.link/p?mashu" target="_blank" rel="noreferrer">
        Masyu editor ↗
      </a>{' '}
      ·{' '}
      <a href="https://puzz.link/p?yajilin" target="_blank" rel="noreferrer">
        Yajilin editor ↗
      </a>
    </Dialog>
  )
}
function ExportPuzzle() {
  const { pluginId, currentPuzzle: puzzle } = useSolverStore()
  const [format, setFormat] = useState<ExportFormat>('puzzlink')
  const [feedback, setFeedback] = useState('')
  let value = ''
  try {
    value = exportPuzzle({ pluginId, puzzle }, format)
  } catch {
    value = ''
  }
  return (
    <>
      <select
        aria-label="Export format"
        value={format}
        onChange={(e) => {
          setFeedback('')
          setFormat(e.target.value as ExportFormat)
        }}
      >
        {exporters
          .filter((e) => e.format !== 'penpa')
          .map((e) => (
            <option key={e.format} value={e.format}>
              {e.label}
            </option>
          ))}
      </select>
      {!value ? (
        <p role="alert">This board cannot be exported in that format.</p>
      ) : (
        <>
          <textarea
            readOnly
            aria-label="Exported puzzle"
            value={value}
            onFocus={(e) => e.target.select()}
          />
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(value)
                setFeedback('Copied')
              } catch {
                setFeedback('Select the text to copy it manually.')
              }
            }}
          >
            Copy
          </button>{' '}
          {feedback}
        </>
      )}
    </>
  )
}
export function PuzzleTools({
  charts,
  toggle,
}: {
  charts: boolean
  toggle: () => void
}) {
  const store = useSolverStore()
  const [panel, setPanel] = useState('')
  const close = () => setPanel('')
  return (
    <div className="tools">
      <button aria-pressed={charts} onClick={toggle}>
        Charts
      </button>
      <button
        className="primary"
        onClick={() => {
          store.stop()
          setPanel('Open Puzzle')
        }}
      >
        Open Puzzle
      </button>
      <button
        aria-label="More"
        onClick={() => {
          store.stop()
          setPanel('More')
        }}
      >
        •••
      </button>
      {panel === 'Open Puzzle' ? (
        <OpenPuzzle close={close} />
      ) : (
        panel && (
          <Dialog close={close} title={panel}>
            {panel === 'More' ? (
              <div className="menu">
                <button onClick={() => setPanel('Rule Usage')}>
                  Rule Usage
                </button>
                <button onClick={() => setPanel('Export')}>Export</button>
                {/^https?:\/\//i.test(store.sourceUrl) && (
                  <a href={store.sourceUrl} target="_blank" rel="noreferrer">
                    Original puzzle ↗
                  </a>
                )}
                <a href="https://smilingwayne.github.io/puzzlekit-web/puzzlekit.user.js">
                  Install Launcher ↗
                </a>
                <a
                  href="https://github.com/SmilingWayne/puzzlekit-web"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub ↗
                </a>
              </div>
            ) : panel === 'Export' ? (
              <ExportPuzzle />
            ) : (
              <StatsPanel usage {...store} />
            )}
          </Dialog>
        )
      )}
    </div>
  )
}
