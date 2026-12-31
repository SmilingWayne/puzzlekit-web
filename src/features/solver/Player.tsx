import { playback } from './execution'
import { useSolverStore } from './solverStore'
export type Transport = {
  pointer: number
  max: number
  playing: boolean
  locked: boolean
  finished: boolean
  seek: (p: number) => void
  next: () => void
  toggle: () => void
  back?: () => void
  parentStage?: number
}
function Icon({ name }: { name: string }) {
  const path: Record<string, string> = {
    First: 'M5 5h2v14H5z M19 5L9 12l10 7z',
    Previous: 'M16 5L6 12l10 7z',
    Play: 'M6 4v16l13-8z',
    Pause: 'M5 4h5v16H5z M14 4h5v16h-5z',
    Next: 'M8 5l10 7-10 7z',
    Latest: 'M17 5h2v14h-2z M5 5l10 7-10 7z',
    Solve: 'M14 1L3 14h7l-1 9 12-14h-8z',
    Stop: 'M5 5h14v14H5z',
  }
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={path[name]} />
    </svg>
  )
}
export function Player({
  pointer: p,
  max,
  playing,
  locked,
  finished,
  seek,
  next,
  toggle,
  back,
  parentStage,
}: Transport) {
  const s = useSolverStore()
  const solving = s.mode === 'solve'
  const status = back
    ? playing
      ? 'Playing'
      : 'Branch'
    : s.mode === 'step'
      ? 'Thinking'
      : solving
        ? 'Solving'
        : playing
          ? 'Playing'
          : finished
            ? s.terminalReport?.status
            : (s.result.reason ?? 'Paused')
  function button(name: string, action: () => void, disabled: boolean) {
    return (
      <button
        aria-label={name}
        title={name}
        className={action === toggle ? 'play' : ''}
        disabled={disabled}
        onClick={action}
      >
        <Icon name={name} />
      </button>
    )
  }
  return (
    <footer>
      <div className="timeline">
        <strong>
          {back ? 'Stage' : 'Step'} {p}
        </strong>
        <input
          type="range"
          aria-label="Timeline"
          disabled={!max || locked}
          min={0}
          max={max}
          value={p}
          onChange={(e) => seek(+e.target.value)}
          style={{
            background:
              'linear-gradient(to right,#08786c ' +
              (max ? (p / max) * 100 : 0) +
              '%,#dce4e7 0)',
          }}
        />
        <span>
          {back
            ? 'Last stage'
            : s.terminalReport
              ? 'Total steps'
              : 'Through step'}{' '}
          {max}
        </span>
      </div>
      <div className="transport">
        <div className="speed">
          <select
            aria-label="Playback speed"
            value={s.speed}
            onChange={(e) => s.setSpeed(+e.target.value)}
          >
            {playback.speeds.map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
          <span role="status">{status}</span>
        </div>
        <div className="keys">
          {button('First', () => seek(0), locked || !p)}
          {button('Previous', () => seek(p - 1), locked || !p)}
          {button(
            playing ? 'Pause' : 'Play',
            toggle,
            locked || (!max && finished),
          )}
          {button('Next', next, locked || finished)}
          {button('Latest', () => seek(max), locked || p === max)}
        </div>
        {back ? (
          <button className="back" onClick={back}>
            {parentStage === undefined
              ? `Back to step ${s.pointer}`
              : `Back to stage ${parentStage}`}
          </button>
        ) : (
          <button
            className={'primary solve ' + (solving ? 'stop' : '')}
            disabled={!!s.terminalReport || s.mode === 'play'}
            onClick={() => (s.mode ? s.stop() : void s.solveAll())}
          >
            <Icon name={s.mode && s.mode !== 'play' ? 'Stop' : 'Solve'} />
            {s.mode && s.mode !== 'play' ? 'Stop' : 'Solve'}
          </button>
        )}
      </div>
    </footer>
  )
}
