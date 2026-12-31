import type { PuzzleIR } from '../../domain/ir/types'
import { puzzleRegistry } from '../../domain/plugins/registry'
import { runNextRule } from '../../domain/rules/engine'
import type { RuleStep } from '../../domain/rules/types'

export const playback = {
  timeoutMs: 120_000,
  intervalMs: 1700,
  speeds: [0.5, 1, 2, 4, 8],
}
export type Mode = 'play' | 'solve' | 'step'
export type RunResult = {
  reason?: 'Stopped' | 'Timeout' | 'Error'
  error?: string
}
type Position = {
  pointer: number
  steps: RuleStep[]
  currentPuzzle: PuzzleIR
  terminalReport: unknown
  speed: number
}
type Commands = {
  read: () => Position
  seek: (pointer: number) => void
  commit: (step: RuleStep | null) => void
  finish: (result: RunResult) => void
}

export function createRunner(
  { read, seek, commit, finish }: Commands,
  now = () => performance.now(),
) {
  let cancel: ((result: RunResult) => void) | undefined
  function run(mode: Mode) {
    return new Promise<void>((resolve) => {
      if (cancel) return resolve()
      const deadline = mode === 'solve' ? now() + playback.timeoutMs : Infinity
      let timer: ReturnType<typeof setTimeout>,
        alarm: ReturnType<typeof setTimeout>,
        worker: Worker | undefined
      function end(result: RunResult = {}) {
        if (cancel !== end) return
        cancel = undefined
        clearTimeout(timer)
        clearTimeout(alarm)
        worker?.terminate()
        finish(result)
        resolve()
      }
      cancel = end
      const timeout = () => end({ reason: 'Timeout' })
      const fail = (error: unknown) =>
        end({
          reason: 'Error',
          error: error instanceof Error ? error.message : String(error),
        })
      function schedule() {
        const { pointer, steps, terminalReport, speed } = read()
        if (mode === 'step' || (pointer === steps.length && terminalReport))
          return end()
        if (mode === 'play')
          timer = setTimeout(advance, playback.intervalMs / speed)
        else queueMicrotask(advance)
      }
      function advance() {
        if (cancel !== end) return
        try {
          if (now() >= deadline) return timeout()
          const { pointer, steps, currentPuzzle, terminalReport } = read()
          if (pointer < steps.length) {
            seek(pointer + 1)
            return schedule()
          }
          if (terminalReport) return end()
          const accept = (step: RuleStep | null) => {
            if (cancel !== end) return
            if (now() >= deadline) return timeout()
            if (read().steps !== steps || read().pointer !== pointer)
              return end()
            try {
              commit(step)
              if (step) schedule()
              else end()
            } catch (error) {
              fail(error)
            }
          }
          if (typeof Worker === 'undefined') {
            // Non-browser runtimes (store tests).
            const plugin = puzzleRegistry.get(currentPuzzle.puzzleType)!
            accept(
              runNextRule(currentPuzzle, plugin.getRules(), pointer + 1).step,
            )
            return
          }
          const initial = worker ? undefined : currentPuzzle
          worker ??= new Worker(
            new URL('./inference.worker.ts', import.meta.url),
            { type: 'module' },
          )
          worker.onerror = (e) => fail(e.message || 'Inference worker failed.')
          worker.onmessageerror = () => fail('Invalid inference response.')
          worker.onmessage = (e) => accept(e.data)
          worker.postMessage({ initial, index: pointer + 1 })
        } catch (error) {
          fail(error)
        }
      }
      if (mode === 'solve') {
        alarm = setTimeout(timeout, playback.timeoutMs)
        seek(read().steps.length)
        queueMicrotask(advance)
      } else advance()
    })
  }
  return { run, stop: (result: RunResult = {}) => cancel?.(result) }
}
