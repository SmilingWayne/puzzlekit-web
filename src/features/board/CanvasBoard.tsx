import { puzzleRegistry } from '../../domain/plugins/registry'
import { drawYajilinCell } from './yajilin'
import { drawSector } from './sectors'
import { PuzzleInfoButton } from '../puzzleInfo/PuzzleInfoButton'
import { BoardLegendButton } from './BoardLegendButton'
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react'
import {
  getCornerEdgeKeys,
  parseCellKey,
  parseEdgeKey,
  parseLineKey,
  parseSectorKey,
  parseTileKey,
  parseVertexKey,
} from '../../domain/ir/keys'
import { SECTOR_MASK_ALL, type SectorCorner } from '../../domain/ir/types'
import type { PuzzleIR } from '../../domain/ir/types'
import type { InferenceFocus, RuleDiff } from '../../domain/rules/types'
import { PuzzleStatsInfoButton } from '../puzzleStats/PuzzleStatsInfoButton'
import type { DisplaySettings } from '../solver/solverStore'
import { BoardDisplayButton } from './BoardDisplayButton'

type Viewport = 'main' | 'trial' | 'evidence'

type Props = {
  puzzle: PuzzleIR
  pluginId: string
  highlightedEdges: string[]
  highlightedLines?: string[]
  highlightedCells: string[]
  highlightedColorCells: string[]
  highlightedColorTiles?: string[]
  displaySettings: DisplaySettings
  onSetDisplayOption: (optionId: string, enabled: boolean) => void
  variant?: 'panel' | 'surface'
  trialDiffs?: RuleDiff[]
  inferenceDiffs?: RuleDiff[]
  inferenceDiffRole?: 'assumption' | 'conclusion'
  contradictionFocus?: InferenceFocus
  viewport?: Viewport
  ariaLabel?: string
}

const CELL_SIZE = 52
const PADDING = 36
const midpoint = (
  a: [number, number],
  b: [number, number],
): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]

const getSectorArcAngles = (corner: SectorCorner): [number, number] => {
  if (corner === 'nw') {
    return [0, Math.PI / 2]
  }
  if (corner === 'ne') {
    return [Math.PI / 2, Math.PI]
  }
  if (corner === 'sw') {
    return [Math.PI * 1.5, Math.PI * 2]
  }
  return [Math.PI, Math.PI * 1.5]
}

const drawDecisionMark = (
  ctx: CanvasRenderingContext2D,
  mark: 'unknown' | 'line' | 'blank',
  highlighted: boolean,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  showBlankCross: boolean,
  lineColor = '#38bdf8',
): void => {
  if (mark === 'line') {
    ctx.strokeStyle = highlighted ? '#22d3ee' : lineColor
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    return
  }
  if (mark === 'blank' && showBlankCross) {
    const [mx, my] = midpoint([x1, y1], [x2, y2])
    ctx.strokeStyle = highlighted ? '#f472b6' : '#94a3b8'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(mx - 6, my - 6)
    ctx.lineTo(mx + 6, my + 6)
    ctx.moveTo(mx + 6, my - 6)
    ctx.lineTo(mx - 6, my + 6)
    ctx.stroke()
  }
}

const getColorFillStyle = (
  fill: string | undefined,
  alpha: number,
): string | null => {
  if (fill === 'green') {
    return `rgba(34, 197, 94, ${alpha})`
  }
  if (fill === 'yellow') {
    return `rgba(245, 158, 11, ${alpha})`
  }
  return null
}

export const CanvasBoard = ({
  puzzle,
  pluginId,
  highlightedEdges,
  highlightedLines = [],
  highlightedCells,
  highlightedColorCells,
  highlightedColorTiles = [],
  displaySettings,
  onSetDisplayOption,
  variant = 'panel',
  trialDiffs,
  inferenceDiffs = [],
  inferenceDiffRole = 'assumption',
  contradictionFocus,
  viewport = 'main',
  ariaLabel,
}: Props) => {
  const puzzleName = puzzleRegistry.get(pluginId)?.displayName ?? pluginId
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const shell = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState('')
  const [fit, setFit] = useState(100)
  const strip =
    pluginId === 'yajilin' && Math.max(puzzle.cols, puzzle.rows) > 100
  // At Fit a 2 × 1000 strip would be a couple of pixels wide.
  const initialZoom = strip ? 60 : undefined
  const [levels, setLevels] = useState<Record<Viewport, number | undefined>>({
    main: initialZoom,
    trial: initialZoom,
    evidence: initialZoom,
  })
  const setManual = (value: number | undefined) =>
    setLevels((prev) => ({ ...prev, [viewport]: value }))
  const zoomPercent = levels[viewport] ?? fit
  const [scroll, setScroll] = useState([0, 0])
  // Leaving an evidence board restores the parent trial's own zoom and pan.
  const pan = useRef({ main: [0, 0], trial: [0, 0], evidence: [0, 0] })
  useLayoutEffect(() => {
    if (shell.current) {
      shell.current.scrollLeft = pan.current[viewport][0]
      shell.current.scrollTop = pan.current[viewport][1]
    }
  }, [viewport])

  const width = useMemo(
    () => puzzle.cols * CELL_SIZE + PADDING * 2,
    [puzzle.cols],
  )
  const height = useMemo(
    () => puzzle.rows * CELL_SIZE + PADDING * 2,
    [puzzle.rows],
  )
  useEffect(() => {
    const el = shell.current
    if (!el || variant === 'surface' || typeof ResizeObserver === 'undefined')
      return
    const observer = new ResizeObserver(([{ contentRect: r }]) => {
      const percent = 100 * Math.min(r.width / width, r.height / height)
      const precision = strip ? 10 : 1
      setFit(
        Math.min(150, Math.max(1, Math.floor(precision * percent)) / precision),
      )
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [width, height, variant, strip])
  const zoom = zoomPercent / 100
  const fullWidth = Math.max(1, Math.round(width * zoom))
  const fullHeight = Math.max(1, Math.round(height * zoom))
  // Retain the full scroll range but move a bounded canvas along a strip.
  // This avoids scaling the whole 52,000px board into an 8192px bitmap.
  const displayWidth = strip ? Math.min(fullWidth, 4096) : fullWidth
  const displayHeight = strip ? Math.min(fullHeight, 4096) : fullHeight
  const left = Math.min(scroll[0], fullWidth - displayWidth)
  const top = Math.min(scroll[1], fullHeight - displayHeight)

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }
    // Limit the backing buffer for large, highly zoomed boards.
    const ratio = Math.min(
      2,
      window.devicePixelRatio || 1,
      Math.sqrt(16000000 / (displayWidth * displayHeight)),
      8192 / Math.max(displayWidth, displayHeight),
    )
    canvas.width = displayWidth * ratio
    canvas.height = displayHeight * ratio
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      return
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    if (strip) ctx.translate(-left * ratio, -top * ratio)
    ctx.scale(zoom * ratio, zoom * ratio)

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, width, height)
    const isMasyu = puzzle.puzzleType === 'masyu'
    const isYajilin = puzzle.puzzleType === 'yajilin'
    const centerLines = isMasyu || isYajilin
    const showGridLabels = displaySettings.showGridLabels ?? true
    const showHighlights = displaySettings.showHighlights ?? true
    const showCellColors = displaySettings.showCellColors ?? true
    const showLoopDots = displaySettings.showLoopDots ?? true
    const showTiles = displaySettings.showTiles ?? true
    const showEdgeCrosses = displaySettings.showEdgeCrosses ?? true
    const showLineCrosses = displaySettings.showLineCrosses ?? true
    const showSectorMarks = displaySettings.showSectorMarks ?? true
    const showVertices = displaySettings.showVertices ?? true
    const showCoordinates = displaySettings.showCoordinates ?? false
    const showGrid = displaySettings.showGrid ?? true

    if (showGridLabels) {
      ctx.fillStyle = '#64748b'
      ctx.font = '600 12px Inter, sans-serif'
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      for (let r = 0; r < puzzle.rows; r += 1) {
        ctx.fillText(
          `R${r + 1}`,
          PADDING - 10,

          PADDING + r * CELL_SIZE + CELL_SIZE / 2,
          PADDING - 11,
        )
      }
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      for (let c = 0; c < puzzle.cols; c += 1) {
        ctx.fillText(
          `C${c + 1}`,
          PADDING + c * CELL_SIZE + CELL_SIZE / 2,
          PADDING - 14,
        )
      }
    }

    const lines = Object.entries(puzzle.lines)
    if (isYajilin) {
      // A drawn segment already identifies each endpoint as a loop cell.
      const onPath = new Set<string>()
      for (const [line, state] of lines) {
        if (state.mark === 'line') {
          for (const key of line.split('-')) onPath.add(key)
        }
      }
      for (const [key, cell] of Object.entries(puzzle.cells)) {
        if (cell.fill === 'white' && (!showLoopDots || onPath.has(key)))
          continue
        const [r, c] = parseCellKey(key)
        drawYajilinCell(
          ctx,
          cell,
          PADDING + c * CELL_SIZE,
          PADDING + r * CELL_SIZE,
          CELL_SIZE,
        )
      }
    } else if (!centerLines && showCellColors) {
      for (const [key, cell] of Object.entries(puzzle.cells)) {
        const fill = cell.fill
        const fillStyle = getColorFillStyle(fill, 0.24)
        if (!fillStyle) {
          continue
        }
        const [r, c] = parseCellKey(key)
        ctx.fillStyle = fillStyle
        ctx.fillRect(
          PADDING + c * CELL_SIZE,
          PADDING + r * CELL_SIZE,
          CELL_SIZE,
          CELL_SIZE,
        )
      }
    } else if (isMasyu && showTiles) {
      const tileSize = CELL_SIZE
      for (const [key, tile] of Object.entries(puzzle.tiles ?? {})) {
        const fillStyle = getColorFillStyle(tile.fill, 0.24)
        if (!fillStyle) {
          continue
        }
        const [r, c] = parseTileKey(key)
        ctx.fillStyle = fillStyle
        ctx.fillRect(
          PADDING + c * CELL_SIZE - tileSize / 2,
          PADDING + r * CELL_SIZE - tileSize / 2,
          tileSize,
          tileSize,
        )
      }
    }

    if (showHighlights) {
      for (const cell of highlightedCells) {
        const [r, c] = parseCellKey(cell)
        ctx.fillStyle = 'rgba(99, 102, 241, 0.25)'
        ctx.fillRect(
          PADDING + c * CELL_SIZE,
          PADDING + r * CELL_SIZE,
          CELL_SIZE,
          CELL_SIZE,
        )
      }
    }

    if (!centerLines && showHighlights && showCellColors) {
      for (const cell of highlightedColorCells) {
        const fill = puzzle.cells[cell]?.fill
        const [r, c] = parseCellKey(cell)
        ctx.fillStyle =
          getColorFillStyle(fill, 0.44) ?? 'rgba(99, 102, 241, 0.2)'
        ctx.fillRect(
          PADDING + c * CELL_SIZE,
          PADDING + r * CELL_SIZE,
          CELL_SIZE,
          CELL_SIZE,
        )
      }
    } else if (isMasyu && showHighlights && showTiles) {
      const tileSize = CELL_SIZE
      for (const tile of highlightedColorTiles) {
        const fill = puzzle.tiles[tile]?.fill
        const [r, c] = parseTileKey(tile)
        ctx.fillStyle =
          getColorFillStyle(fill, 0.44) ?? 'rgba(99, 102, 241, 0.2)'
        ctx.fillRect(
          PADDING + c * CELL_SIZE - tileSize / 2,
          PADDING + r * CELL_SIZE - tileSize / 2,
          tileSize,
          tileSize,
        )
      }
    }

    if (!centerLines || showGrid) {
      ctx.strokeStyle = centerLines ? '#94a3b8' : '#cbd5e1'
      ctx.lineWidth = 1
      ctx.setLineDash(isMasyu ? [4, 4] : [])
      for (let r = 0; r <= puzzle.rows; r += 1) {
        ctx.beginPath()
        ctx.moveTo(PADDING, PADDING + r * CELL_SIZE)
        ctx.lineTo(PADDING + puzzle.cols * CELL_SIZE, PADDING + r * CELL_SIZE)
        ctx.stroke()
      }
      for (let c = 0; c <= puzzle.cols; c += 1) {
        ctx.beginPath()
        ctx.moveTo(PADDING + c * CELL_SIZE, PADDING)
        ctx.lineTo(PADDING + c * CELL_SIZE, PADDING + puzzle.rows * CELL_SIZE)
        ctx.stroke()
      }
      ctx.setLineDash([])
    }

    if (centerLines) {
      ctx.strokeStyle = '#111827'
      ctx.lineWidth = 3
      ctx.strokeRect(
        PADDING,
        PADDING,
        puzzle.cols * CELL_SIZE,
        puzzle.rows * CELL_SIZE,
      )
    }

    for (const [key, cell] of Object.entries(isYajilin ? {} : puzzle.cells)) {
      if (isMasyu && cell.clue?.kind !== 'pearl') {
        continue
      }
      if (!centerLines && cell.clue?.kind !== 'number') {
        continue
      }
      const [r, c] = parseCellKey(key)
      const centerX = PADDING + c * CELL_SIZE + CELL_SIZE / 2
      const centerY = PADDING + r * CELL_SIZE + CELL_SIZE / 2
      if (cell.clue?.kind === 'pearl') {
        const radius = CELL_SIZE * 0.28
        ctx.beginPath()
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)
        ctx.fillStyle = cell.clue.color === 'black' ? '#111827' : '#ffffff'
        ctx.fill()
        ctx.strokeStyle = '#111827'
        ctx.lineWidth = 2.4
        ctx.stroke()
      } else if (cell.clue?.kind === 'number') {
        ctx.fillStyle = '#111827'
        ctx.font = 'bold 26px Inter, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(cell.clue.value), centerX, centerY)
      }
    }

    if (!centerLines && showSectorMarks) {
      for (const [key, sector] of Object.entries(puzzle.sectors)) {
        const mask = sector.constraintsMask ?? SECTOR_MASK_ALL
        if (mask === SECTOR_MASK_ALL) {
          continue
        }
        const [r, c, corner] = parseSectorKey(key)
        const cornerEdges = getCornerEdgeKeys(r, c, corner)
        const isCornerResolved = cornerEdges.every(
          (edge) => (puzzle.edges[edge]?.mark ?? 'unknown') !== 'unknown',
        )
        if (isCornerResolved) {
          continue
        }
        const baseX = PADDING + c * CELL_SIZE
        const baseY = PADDING + r * CELL_SIZE
        const cornerX =
          corner === 'ne' || corner === 'se' ? baseX + CELL_SIZE : baseX
        const cornerY =
          corner === 'sw' || corner === 'se' ? baseY + CELL_SIZE : baseY
        const [start, end] = getSectorArcAngles(corner)

        ctx.save()
        drawSector(ctx, mask, cornerX, cornerY, CELL_SIZE, start, end)
        ctx.restore()
      }
    }

    if (centerLines) {
      const highlights = new Set(showHighlights ? highlightedLines : [])
      ctx.save()
      if (isYajilin) ctx.lineCap = 'round'
      for (const [line, state] of lines) {
        if (
          state.mark === 'unknown' ||
          (state.mark === 'blank' && !showLineCrosses)
        )
          continue
        const highlighted = highlights.has(line)
        // Avoid ringing clues and black cells with redundant crosses after the step.
        if (
          isYajilin &&
          state.mark === 'blank' &&
          !highlighted &&
          line.split('-').some((key) => {
            const cell = puzzle.cells[key]
            return cell?.clue || cell?.fill === 'black'
          })
        )
          continue
        const [v1, v2] = parseLineKey(line)
        const x1 = PADDING + v1[1] * CELL_SIZE + CELL_SIZE / 2
        const y1 = PADDING + v1[0] * CELL_SIZE + CELL_SIZE / 2
        const x2 = PADDING + v2[1] * CELL_SIZE + CELL_SIZE / 2
        const y2 = PADDING + v2[0] * CELL_SIZE + CELL_SIZE / 2
        drawDecisionMark(
          ctx,
          state.mark,
          highlighted,
          x1,
          y1,
          x2,
          y2,
          showLineCrosses,
          isYajilin ? '#0284c7' : undefined,
        )
      }
      ctx.restore()
    } else {
      for (const [edge, state] of Object.entries(puzzle.edges)) {
        const [v1, v2] = parseEdgeKey(edge)
        const x1 = PADDING + v1[1] * CELL_SIZE
        const y1 = PADDING + v1[0] * CELL_SIZE
        const x2 = PADDING + v2[1] * CELL_SIZE
        const y2 = PADDING + v2[0] * CELL_SIZE
        drawDecisionMark(
          ctx,
          state.mark,
          showHighlights && highlightedEdges.includes(edge),
          x1,
          y1,
          x2,
          y2,
          showEdgeCrosses,
        )
      }
    }

    if (!centerLines && showVertices) {
      ctx.fillStyle = '#111827'
      for (let r = 0; r <= puzzle.rows; r += 1) {
        for (let c = 0; c <= puzzle.cols; c += 1) {
          const vertex = PADDING + c * CELL_SIZE
          const vertY = PADDING + r * CELL_SIZE
          ctx.beginPath()
          ctx.arc(vertex, vertY, 2.3, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }

    if (showCoordinates && !centerLines) {
      ctx.fillStyle = '#64748b'
      ctx.font = '12px ui-monospace, monospace'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      for (let r = 0; r <= puzzle.rows; r += 1) {
        for (let c = 0; c <= puzzle.cols; c += 1) {
          ctx.fillText(
            `${r},${c}`,
            PADDING + c * CELL_SIZE + 4,
            PADDING + r * CELL_SIZE + 4,
          )
        }
      }
    }

    const overlays = [
      { diffs: inferenceDiffs, role: inferenceDiffRole },
      { diffs: trialDiffs, role: 'conclusion' },
    ]
    for (const { diffs, role } of overlays) {
      if (!showHighlights || !diffs?.length) continue
      ctx.save()
      ctx.strokeStyle = role === 'conclusion' ? '#7c3aed' : '#f97316'
      ctx.fillStyle =
        role === 'conclusion'
          ? 'rgba(124, 58, 237, 0.16)'
          : 'rgba(249, 115, 22, 0.16)'
      ctx.lineWidth = 3
      ctx.setLineDash(role === 'conclusion' ? [3, 5] : [8, 5])
      for (const diff of diffs) {
        if (
          (diff.kind === 'line' || diff.kind === 'edge') &&
          diff.to === 'blank'
        ) {
          const [a, b] =
            diff.kind === 'line'
              ? parseLineKey(diff.lineKey)
              : parseEdgeKey(diff.edgeKey)
          const [r, c] = midpoint(a, b)
          const offset = PADDING + (diff.kind === 'line' ? CELL_SIZE / 2 : 0)
          ctx.beginPath()
          ctx.arc(
            offset + c * CELL_SIZE,
            offset + r * CELL_SIZE,
            10,
            0,
            Math.PI * 2,
          )
          ctx.stroke()
        } else if (diff.kind === 'vertex' || diff.kind === 'sector') {
          const [r, c, corner] =
            diff.kind === 'vertex'
              ? parseVertexKey(diff.vertexKey)
              : parseSectorKey(diff.sectorKey)
          const x = PADDING + (c + (corner?.endsWith('e') ? 1 : 0)) * CELL_SIZE
          const y =
            PADDING + (r + (corner?.startsWith('s') ? 1 : 0)) * CELL_SIZE
          const [start, end] = corner
            ? getSectorArcAngles(corner)
            : [0, 2 * Math.PI]
          ctx.beginPath()
          ctx.arc(x, y, corner ? 20 : 8, start, end)
          ctx.stroke()
        } else if (diff.kind === 'edge') {
          const [v1, v2] = parseEdgeKey(diff.edgeKey)
          ctx.beginPath()
          ctx.moveTo(PADDING + v1[1] * CELL_SIZE, PADDING + v1[0] * CELL_SIZE)
          ctx.lineTo(PADDING + v2[1] * CELL_SIZE, PADDING + v2[0] * CELL_SIZE)
          ctx.stroke()
        } else if (diff.kind === 'line') {
          const [v1, v2] = parseLineKey(diff.lineKey)
          ctx.beginPath()
          ctx.moveTo(
            PADDING + v1[1] * CELL_SIZE + CELL_SIZE / 2,
            PADDING + v1[0] * CELL_SIZE + CELL_SIZE / 2,
          )
          ctx.lineTo(
            PADDING + v2[1] * CELL_SIZE + CELL_SIZE / 2,
            PADDING + v2[0] * CELL_SIZE + CELL_SIZE / 2,
          )
          ctx.stroke()
        } else if (diff.kind === 'cell') {
          const [r, c] = parseCellKey(diff.cellKey)
          ctx.fillRect(
            PADDING + c * CELL_SIZE,
            PADDING + r * CELL_SIZE,
            CELL_SIZE,
            CELL_SIZE,
          )
          ctx.strokeRect(
            PADDING + c * CELL_SIZE + 3,
            PADDING + r * CELL_SIZE + 3,
            CELL_SIZE - 6,
            CELL_SIZE - 6,
          )
        } else if (diff.kind === 'tile') {
          const [r, c] = parseTileKey(diff.tileKey)
          ctx.beginPath()
          ctx.arc(
            PADDING + c * CELL_SIZE,
            PADDING + r * CELL_SIZE,
            10,
            0,
            Math.PI * 2,
          )
          ctx.fill()
          ctx.stroke()
        }
      }
      ctx.restore()
    }

    if (contradictionFocus) {
      ctx.save()
      ctx.strokeStyle = '#dc2626'
      ctx.fillStyle = 'rgba(220, 38, 38, 0.2)'
      ctx.lineWidth = 5
      ctx.setLineDash([])
      for (const key of contradictionFocus.cells ?? []) {
        const [r, c] = parseCellKey(key)
        ctx.fillRect(
          PADDING + c * CELL_SIZE,
          PADDING + r * CELL_SIZE,
          CELL_SIZE,
          CELL_SIZE,
        )
        ctx.strokeRect(
          PADDING + c * CELL_SIZE + 2,
          PADDING + r * CELL_SIZE + 2,
          CELL_SIZE - 4,
          CELL_SIZE - 4,
        )
      }
      for (const key of contradictionFocus.edges ?? []) {
        const [v1, v2] = parseEdgeKey(key)
        ctx.beginPath()
        ctx.moveTo(PADDING + v1[1] * CELL_SIZE, PADDING + v1[0] * CELL_SIZE)
        ctx.lineTo(PADDING + v2[1] * CELL_SIZE, PADDING + v2[0] * CELL_SIZE)
        ctx.stroke()
      }
      for (const key of contradictionFocus.lines ?? []) {
        const [v1, v2] = parseLineKey(key)
        ctx.beginPath()
        ctx.moveTo(
          PADDING + v1[1] * CELL_SIZE + CELL_SIZE / 2,
          PADDING + v1[0] * CELL_SIZE + CELL_SIZE / 2,
        )
        ctx.lineTo(
          PADDING + v2[1] * CELL_SIZE + CELL_SIZE / 2,
          PADDING + v2[0] * CELL_SIZE + CELL_SIZE / 2,
        )
        ctx.stroke()
      }
      for (const key of contradictionFocus.tiles ?? []) {
        const [r, c] = parseTileKey(key)
        ctx.beginPath()
        ctx.arc(
          PADDING + c * CELL_SIZE,
          PADDING + r * CELL_SIZE,
          12,
          0,
          Math.PI * 2,
        )
        ctx.fill()
        ctx.stroke()
      }
      for (const key of contradictionFocus.vertices ?? []) {
        const [r, c] = parseVertexKey(key)
        ctx.beginPath()
        ctx.arc(
          PADDING + c * CELL_SIZE,
          PADDING + r * CELL_SIZE,
          9,
          0,
          Math.PI * 2,
        )
        ctx.fill()
        ctx.stroke()
      }
      for (const key of contradictionFocus.sectors ?? []) {
        const [r, c, corner] = parseSectorKey(key)
        const x =
          PADDING +
          (c + (corner === 'ne' || corner === 'se' ? 1 : 0)) * CELL_SIZE
        const y =
          PADDING +
          (r + (corner === 'sw' || corner === 'se' ? 1 : 0)) * CELL_SIZE
        ctx.beginPath()
        ctx.arc(x, y, 13, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
      ctx.restore()
    }

    ctx.restore()
  }, [
    strip,
    left,
    top,
    displayHeight,
    displayWidth,
    height,
    highlightedCells,
    highlightedColorCells,
    highlightedColorTiles,
    highlightedEdges,
    highlightedLines,
    displaySettings,
    puzzle,
    trialDiffs,
    inferenceDiffs,
    inferenceDiffRole,
    contradictionFocus,
    width,
    zoom,
  ])

  const canvas = (
    <canvas
      ref={canvasRef}
      className="board-canvas"
      aria-label={ariaLabel ?? `${puzzleName} solver canvas`}
      style={{
        width: displayWidth,
        height: displayHeight,
        ...(strip && { position: 'absolute', top, left }),
      }}
    />
  )

  const surface = (
    <div
      className="board-scroll-shell"
      ref={shell}
      aria-label="Board scroll area"
      onScroll={(e) => {
        const position = [e.currentTarget.scrollLeft, e.currentTarget.scrollTop]
        pan.current[viewport] = position
        if (strip) setScroll(position)
      }}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse')
          e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (
          e.currentTarget.hasPointerCapture?.(e.pointerId) &&
          e.pointerType === 'mouse'
        )
          e.currentTarget.scrollBy(-e.movementX, -e.movementY)
      }}
    >
      {strip ? (
        <div
          style={{
            position: 'relative',
            flex: 'none',
            margin: 'auto',
            width: fullWidth,
            height: fullHeight,
          }}
        >
          {canvas}
        </div>
      ) : (
        canvas
      )}
    </div>
  )
  if (variant === 'surface')
    return <div className="surface-board">{surface}</div>
  return (
    <section className="board-card">
      <header className="board-tools">
        <strong>{puzzleName}</strong>
        <small>
          {puzzle.cols} × {puzzle.rows}
        </small>
        <PuzzleStatsInfoButton pluginId={pluginId} puzzle={puzzle} />
        <PuzzleInfoButton
          pluginId={pluginId}
          isOpen={panel === 'rules'}
          onToggle={() => setPanel(panel === 'rules' ? '' : 'rules')}
          onClose={() => setPanel('')}
        />
        <BoardLegendButton
          pluginId={pluginId}
          isOpen={panel === 'legend'}
          onToggle={() => setPanel(panel === 'legend' ? '' : 'legend')}
          onClose={() => setPanel('')}
        />
        <BoardDisplayButton
          isOpen={panel === 'display'}
          onToggle={() => setPanel(panel === 'display' ? '' : 'display')}
          onClose={() => setPanel('')}
          pluginId={pluginId}
          displaySettings={displaySettings}
          onSetDisplayOption={onSetDisplayOption}
        />
        <div className="zoom">
          <button onClick={() => setManual(undefined)}>Fit</button>
          <button
            aria-label="Zoom out"
            disabled={zoomPercent <= 5}
            onClick={() => setManual(Math.max(5, zoomPercent - 10))}
          >
            −
          </button>
          <output>{zoomPercent}%</output>
          <button
            aria-label="Zoom in"
            disabled={zoomPercent >= 250}
            onClick={() => setManual(Math.min(250, zoomPercent + 10))}
          >
            +
          </button>
        </div>
      </header>
      {surface}
    </section>
  )
}
