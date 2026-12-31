import type { CellState } from '../../domain/ir/types'

const vectors: Record<string, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}

export function drawYajilinCell(
  ctx: CanvasRenderingContext2D,
  cell: CellState,
  x: number,
  y: number,
  size: number,
) {
  const cx = x + size / 2
  const cy = y + size / 2
  if (cell.clue?.kind === 'arrow') {
    ctx.fillStyle = '#dbe4ed'
    ctx.fillRect(x, y, size, size)
    const vector = vectors[cell.clue.direction]
    ctx.fillStyle = '#0f172a'
    ctx.font = `bold ${size * 0.53}px Inter, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(
      String(cell.clue.value ?? '?'),
      vector ? x + size * 0.29 : cx,
      y + size * 0.53,
      size * 0.43,
    )
    if (!vector) return
    // Draw the arrow as a path so all platforms show the same weight and direction.
    const [dx, dy] = vector
    const radius = size * 0.17
    const tipX = x + size * 0.72 + dx * radius
    const tipY = cy + dy * radius
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = size * 0.055
    ctx.beginPath()
    ctx.moveTo(tipX - 2 * dx * radius, tipY - 2 * dy * radius)
    ctx.lineTo(tipX, tipY)
    ctx.moveTo(
      tipX - (dx + dy) * radius * 0.75,
      tipY - (dy - dx) * radius * 0.75,
    )
    ctx.lineTo(tipX, tipY)
    ctx.lineTo(
      tipX - (dx - dy) * radius * 0.75,
      tipY - (dy + dx) * radius * 0.75,
    )
    ctx.stroke()
  } else if (cell.fill === 'black') {
    ctx.fillStyle = '#111827'
    ctx.fillRect(x, y, size, size)
  } else if (cell.fill === 'white') {
    ctx.fillStyle = '#0284c7'
    ctx.beginPath()
    ctx.arc(cx, cy, size * 0.08, 0, Math.PI * 2)
    ctx.fill()
  }
}
