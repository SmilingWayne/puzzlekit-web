import { useBranch } from '../features/explanation/BranchInspector'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { CanvasBoard } from '../features/board/CanvasBoard'
import { ExplanationPanel } from '../features/explanation/ExplanationPanel'
import { Player, type Transport } from '../features/solver/Player'
import { PuzzleTools } from '../features/solver/PuzzleTools'
import {
  REPLAY_CHECKPOINT_INTERVAL,
  useSolverStore,
} from '../features/solver/solverStore'
import { StatsPanel } from '../features/stats/StatsPanel'
import { WorkspaceHeader } from './WorkspaceHeader'
import './workspace.css'

export function WorkspacePage() {
  const session = useSolverStore((s) => s.session)
  return <Workspace key={session} />
}
// Thousands of short deductions can redraw an entire strip and its history
// more often than the screen can paint. Publish checkpoints during Solve,
// preserving every step in the store and immediate updates for Stop and replay.
function subscribeWorkspace(refresh: () => void) {
  return useSolverStore.subscribe((s, prev) => {
    if (
      s.isRunning &&
      s.pointer > prev.pointer &&
      s.pluginId === 'yajilin' &&
      Math.max(s.currentPuzzle.rows, s.currentPuzzle.cols) > 100 &&
      s.pointer % REPLAY_CHECKPOINT_INTERVAL !== 0
    )
      return
    refresh()
  })
}

function Workspace() {
  const s = useSyncExternalStore(subscribeWorkspace, useSolverStore.getState)
  const [charts, setCharts] = useState(false)
  useEffect(() => () => useSolverStore.getState().stop(), [])
  const step = s.steps[s.pointer - 1]
  const { active, enter } = useBranch(s.speed, step?.diffs)
  const inspect = step?.inferenceDetails
    ? () => {
        s.stop()
        enter(step.inferenceDetails!, s.displaySettings)
      }
    : undefined
  const transport: Transport = active?.transport ?? {
    pointer: s.pointer,
    max: s.steps.length,
    playing: s.mode === 'play',
    locked: s.isRunning || s.mode === 'step',
    finished: !!s.terminalReport && s.pointer === s.steps.length,
    seek: s.goToStep,
    next: s.nextStep,
    toggle: s.mode === 'play' ? s.stop : s.play,
  }
  return (
    <main className="solver">
      <WorkspaceHeader>
        {active ? (
          <strong className="branch-title">
            {transport.parentStage === undefined
              ? `Branch Inspector · Step ${s.pointer}`
              : `Evidence · Step ${s.pointer} · Stage ${transport.parentStage}`}
          </strong>
        ) : (
          <PuzzleTools charts={charts} toggle={() => setCharts(!charts)} />
        )}
      </WorkspaceHeader>
      {s.importError && (
        <div role="alert">
          {s.importError}{' '}
          <button
            onClick={() => useSolverStore.setState({ importError: undefined })}
          >
            Dismiss
          </button>
        </div>
      )}
      <div className="stage">
        <div className="visual">
          <CanvasBoard
            {...s}
            puzzle={s.currentPuzzle}
            onSetDisplayOption={s.setDisplayOption}
            inferenceDiffs={step?.diffs}
            inferenceDiffRole="conclusion"
            viewport={
              !active
                ? 'main'
                : transport.parentStage === undefined
                  ? 'trial'
                  : 'evidence'
            }
            {...active?.board}
          />
          {!active && charts && <StatsPanel {...s} />}
        </div>
        <ExplanationPanel
          transport={transport}
          rows={active?.rows ?? s.steps}
          intro={active ? 'Base board' : 'Starting board'}
          inspect={active ? active.inspect : inspect}
        >
          {active?.explanation}
        </ExplanationPanel>
      </div>
      <Player {...transport} />
    </main>
  )
}
