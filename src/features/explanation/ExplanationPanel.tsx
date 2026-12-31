import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { TrialTraceStep, RuleStep } from '../../domain/rules/types'
import { getRuleDocEntry, getRuleDocPath } from '../docs/ruleDocRegistry'
import type { Transport } from '../solver/Player'
import { useSolverStore } from '../solver/solverStore'

import { changes, describeChange } from './changes'
type Props = {
  transport: Transport
  rows: (TrialTraceStep | RuleStep)[]
  intro: string
  children?: ReactNode
  inspect?: () => void
}
export function ExplanationPanel({
  transport,
  rows,
  intro,
  children,
  inspect,
}: Props) {
  const { pointer: p, max, seek, locked, back } = transport
  const { pluginId, terminalReport, result } = useSolverStore()
  const step = rows[p - 1]
  const article = step && getRuleDocEntry(pluginId, step.ruleId)
  const selected = useRef<HTMLButtonElement>(null)
  const current = useRef<HTMLDivElement>(null)
  useEffect(() => {
    selected.current?.scrollIntoView?.({ block: 'nearest' })
    if (current.current) current.current.scrollTop = 0
  }, [p, step, intro])
  return (
    <aside className="inspector">
      <div className="current" ref={current}>
        <div className="eyebrow">
          {back ? 'Stage' : 'Step'} {p}
        </div>
        {children}
        {!back && p === max && terminalReport && (
          <div className="report">
            <b>{terminalReport.status === 'solved' ? 'Solved' : 'Stalled'}</b> ·{' '}
            {terminalReport.stats.decidedUnits} of{' '}
            {terminalReport.stats.totalUnits}{' '}
            {terminalReport.stats.unitLabel.toLowerCase()} decided
            {terminalReport.reasons.map((reason) => (
              <p key={reason}>{reason}</p>
            ))}
          </div>
        )}
        {!back && result.reason === 'Timeout' && (
          <p role="alert">Solve timed out. Resume with Solve.</p>
        )}
        {!back && result.error && <p role="alert">{result.error}</p>}
        <h2>{step?.ruleName ?? intro}</h2>
        {inspect && (
          <button className="inspect" disabled={locked} onClick={inspect}>
            Inspect branches
          </button>
        )}
        {step && (
          <details key={p} className="changes">
            <summary className="summary">
              Changed · {changes(step.diffs)}
            </summary>
            {step.diffs.map((diff, i) => (
              <div key={i}>{describeChange(diff)}</div>
            ))}
          </details>
        )}
        {step?.ruleId === 'clue-parity' ? (
          <div className="parity-proof">
            {step.message.split('\n\n').map((part, i) => {
              const [title, ...reasons] = part.split('\n')
              return reasons.length ? (
                <section key={i}>
                  <strong>{title}</strong>
                  {reasons.map((reason, j) => (
                    <p key={j}>{reason}</p>
                  ))}
                </section>
              ) : (
                <p key={i}>{title}</p>
              )
            })}
          </div>
        ) : (
          <p>
            {step?.message ??
              (back
                ? 'The board before the main deduction.'
                : 'Press Play to follow each deduction, or use Next to take one step at a time.')}
          </p>
        )}

        {article?.status === 'documented' && (
          <Link className="learn" to={getRuleDocPath(pluginId, article.ruleId)}>
            Learn this technique →
          </Link>
        )}
      </div>
      <h3>
        History <small>{max}</small>
      </h3>
      <div className="history">
        {[intro, ...rows.map((row) => row.ruleName)].map((title, i) => {
          const row = rows[i - 1]
          const branch =
            row && 'inferenceDetails' in row && row.inferenceDetails
          return (
            <button
              key={i}
              ref={i === p ? selected : undefined}
              disabled={locked}
              aria-current={i === p ? 'step' : undefined}
              onClick={() => seek(i)}
            >
              <span>{i}</span>
              {title}
              {branch && (
                <b aria-label="Branches" title="Branches">
                  ⑂
                </b>
              )}
            </button>
          )
        })}
      </div>
    </aside>
  )
}
