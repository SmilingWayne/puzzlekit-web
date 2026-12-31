import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  buildTraceStatsView,
  type TraceStatsCache,
} from '../../domain/difficulty/traceStats'
import { puzzleRegistry } from '../../domain/plugins/registry'

type Props = {
  pluginId: string
  traceStatsCache: TraceStatsCache
  pointer: number
  usage?: boolean
}

type ChartSeries = {
  label: string
  color: string
  values: number[]
}

type ChartInterpolation = 'linear' | 'step-after'

const formatPercent = (ratio: number): string => `${(ratio * 100).toFixed(1)}%`

const formatDuration = (durationMs: number): string => {
  if (durationMs < 1000) {
    return `${durationMs.toFixed(1)} ms`
  }
  return `${(durationMs / 1000).toFixed(2)} s`
}

const clampValue = (value: number, maxValue: number): number =>
  Math.min(maxValue, Math.max(0, value))

const MAX_RENDERED_POINTS = 400

const sampleChartValues = (
  values: number[],
): Array<{ index: number; value: number }> => {
  if (values.length <= MAX_RENDERED_POINTS) {
    return values.map((value, index) => ({ index, value }))
  }
  const lastIndex = values.length - 1
  const sampled = Array.from({ length: MAX_RENDERED_POINTS }, (_, index) => {
    const sourceIndex = Math.round(
      (index / (MAX_RENDERED_POINTS - 1)) * lastIndex,
    )
    return { index: sourceIndex, value: values[sourceIndex] }
  })
  return sampled.filter(
    (item, index, arr) => index === 0 || item.index !== arr[index - 1].index,
  )
}

const accumulateValues = (values: number[]): number[] => {
  let total = 0
  return values.map((value) => {
    total += value
    return total
  })
}

const makePath = (
  values: number[],
  maxValue: number,
  width: number,
  height: number,
  padding: { top: number; right: number; bottom: number; left: number },
  interpolation: ChartInterpolation,
): string => {
  if (values.length === 0) {
    return ''
  }
  const sampled = sampleChartValues(values)
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom
  const xFor = (index: number): number =>
    padding.left +
    (values.length <= 1 ? 0 : (index / (values.length - 1)) * plotWidth)
  const yFor = (value: number): number =>
    padding.top + (1 - clampValue(value, maxValue) / maxValue) * plotHeight
  return sampled.reduce((path, point, sampledIndex) => {
    const command = `${xFor(point.index)} ${yFor(point.value)}`
    if (sampledIndex === 0) {
      return `M ${command}`
    }
    if (interpolation === 'step-after') {
      const previous = sampled[sampledIndex - 1]
      return `${path} L ${xFor(point.index)} ${yFor(previous.value)} L ${command}`
    }
    return `${path} L ${command}`
  }, '')
}

const TraceLineChart = ({
  title,
  description,
  series,
  currentIndex,
  maxValue,
  formatValue,
  interpolation = 'linear',
  formatLegendValue,
}: {
  title: string
  description: string
  series: ChartSeries[]
  currentIndex: number
  maxValue: number
  formatValue: (value: number) => string
  interpolation?: ChartInterpolation
  formatLegendValue?: (series: ChartSeries, currentIndex: number) => string
}) => {
  const chart = useRef<SVGSVGElement>(null)
  const [{ width, height }, setSize] = useState({ width: 360, height: 110 })
  useLayoutEffect(() => {
    if (!chart.current || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const { width, height } = contentRect
      if (width && height) setSize({ width, height })
    })
    observer.observe(chart.current)
    return () => observer.disconnect()
  }, [])
  const padding = {
    top: 9,
    right: 6,
    bottom: 18,
    left: 8 + formatValue(maxValue).length * 6,
  }
  const maxLength = Math.max(1, ...series.map((item) => item.values.length))
  const clampedIndex = Math.min(maxLength - 1, Math.max(0, currentIndex))
  const plotWidth = width - padding.left - padding.right
  const plotHeight = height - padding.top - padding.bottom
  const xFor = (index: number): number =>
    padding.left + (maxLength <= 1 ? 0 : (index / (maxLength - 1)) * plotWidth)
  const safeMaxValue = Math.max(1, maxValue)
  const yFor = (value: number): number =>
    padding.top +
    (1 - clampValue(value, safeMaxValue) / safeMaxValue) * plotHeight

  return (
    <section className="trace-chart-card" aria-label={title}>
      <div className="trace-chart-header">
        <div>
          <h3>{title}</h3>
          <p>{description}</p>
        </div>
        <span>Step {clampedIndex}</span>
      </div>
      <svg
        ref={chart}
        className="trace-line-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title} line chart`}
      >
        <line
          x1={padding.left}
          y1={padding.top}
          x2={padding.left}
          y2={height - padding.bottom}
          className="chart-axis"
        />
        <line
          x1={padding.left}
          y1={height - padding.bottom}
          x2={width - padding.right}
          y2={height - padding.bottom}
          className="chart-axis"
        />
        <line
          x1={padding.left}
          y1={padding.top}
          x2={width - padding.right}
          y2={padding.top}
          className="chart-grid-line"
        />
        <line
          x1={padding.left}
          y1={padding.top + plotHeight / 2}
          x2={width - padding.right}
          y2={padding.top + plotHeight / 2}
          className="chart-grid-line"
        />
        <text
          x={padding.left - 6}
          textAnchor="end"
          y={padding.top + 4}
          className="chart-axis-label"
        >
          {formatValue(maxValue)}
        </text>
        <text
          x={padding.left - 6}
          textAnchor="end"
          y={height - padding.bottom + 4}
          className="chart-axis-label"
        >
          {formatValue(0)}
        </text>
        <text x={padding.left} y={height - 3} className="chart-axis-label">
          0
        </text>
        <text
          x={width - padding.right}
          y={height - 3}
          textAnchor="end"
          className="chart-axis-label"
        >
          {Math.max(0, maxLength - 1)}
        </text>
        {series.map((item) => (
          <path
            key={item.label}
            d={makePath(
              item.values,
              safeMaxValue,
              width,
              height,
              padding,
              interpolation,
            )}
            data-interpolation={interpolation}
            fill="none"
            stroke={item.color}
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        <line
          x1={xFor(clampedIndex)}
          y1={padding.top}
          x2={xFor(clampedIndex)}
          y2={height - padding.bottom}
          className="chart-current-line"
        />
        {series.map((item) => {
          const value = item.values[clampedIndex] ?? 0
          return (
            <circle
              key={`${item.label}-marker`}
              cx={xFor(clampedIndex)}
              cy={yFor(value)}
              r="4"
              fill={item.color}
              stroke="#ffffff"
              strokeWidth="2"
            />
          )
        })}
      </svg>
      <div className="trace-chart-legend">
        {series.map((item) => (
          <span key={item.label}>
            <i style={{ backgroundColor: item.color }} />
            {item.label}{' '}
            {formatLegendValue?.(item, clampedIndex) ??
              formatValue(item.values[clampedIndex] ?? 0)}
          </span>
        ))}
      </div>
    </section>
  )
}

export const StatsPanel = ({
  pluginId,
  traceStatsCache,
  pointer,
  usage,
}: Props) => {
  const stats = useMemo(
    () => buildTraceStatsView(traceStatsCache, pointer),
    [pointer, traceStatsCache],
  )
  const liveStats = puzzleRegistry.get(pluginId)?.liveStats
  const coverageSeries = useMemo(
    () =>
      (liveStats?.coverageSeries ?? []).map((series) => ({
        label: series.label,
        color: series.color,
        values: traceStatsCache.points.map(
          (point) => point.coverageRatios[series.source],
        ),
      })),
    [liveStats, traceStatsCache],
  )
  const durationIncrements = useMemo<ChartSeries[]>(
    () => [
      {
        label: 'Full Step',
        color: '#dc2626',
        values: traceStatsCache.points.map((point) => point.stepDurationMs),
      },
      {
        label: 'Matched Rule',
        color: '#0891b2',
        values: traceStatsCache.points.map((point) => point.ruleApplyMs),
      },
    ],
    [traceStatsCache],
  )
  const durationSeries = useMemo<ChartSeries[]>(
    () =>
      durationIncrements.map((series) => ({
        ...series,
        values: accumulateValues(series.values),
      })),
    [durationIncrements],
  )
  const maxDurationMs = Math.max(
    1,
    ...durationSeries.flatMap((series) => series.values),
  )
  const formatDurationLegend = (
    series: ChartSeries,
    currentIndex: number,
  ): string => {
    const increments = durationIncrements.find(
      (item) => item.label === series.label,
    )
    return `${formatDuration(series.values[currentIndex] ?? 0)} (+${formatDuration(increments?.values[currentIndex] ?? 0)} this step)`
  }

  if (usage)
    return (
      <section>
        <p>{pointer ? 'Steps 1–' + pointer : 'No steps viewed yet.'}</p>
        <div className="rule-usage-table-wrap">
          <table className="rule-usage-table">
            <thead>
              <tr>
                <th scope="col">Rule</th>
                <th scope="col">Count</th>
                <th scope="col">Share</th>
                <th scope="col">Time</th>
                <th scope="col">Steps</th>
              </tr>
            </thead>
            <tbody>
              {stats.rules
                .filter((rule) => rule.count)
                .map((rule) => (
                  <tr key={rule.ruleId}>
                    <td>
                      <span className="rule-name">{rule.ruleName}</span>
                    </td>
                    <td>{rule.count}</td>
                    <td>{formatPercent(rule.percent)}</td>
                    <td>{formatDuration(rule.durationMs)}</td>
                    <td className="rule-step-list">{rule.steps.join(', ')}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
    )
  return (
    <div className="stats-chart-grid">
      <TraceLineChart
        title={liveStats?.coverageTitle ?? 'Inference Coverage'}
        description={
          liveStats?.coverageDescription ??
          'State coverage by inferred element type'
        }
        series={coverageSeries}
        currentIndex={stats.pointer}
        maxValue={1}
        formatValue={formatPercent}
      />
      <TraceLineChart
        title="Cumulative Solve Time"
        description="Cumulative full rule-chain time and matched rule apply time"
        series={durationSeries}
        currentIndex={stats.pointer}
        maxValue={maxDurationMs}
        formatValue={formatDuration}
        interpolation="step-after"
        formatLegendValue={formatDurationLegend}
      />
    </div>
  )
}
