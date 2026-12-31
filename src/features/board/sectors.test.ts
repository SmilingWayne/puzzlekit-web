import { expect, it, vi } from 'vitest'
import { drawSector, sectors } from './sectors'
it.each([
  [1, 'Exactly zero', '#64748b', [], 1],
  [2, 'Exactly one', '#dc2626', [], 1],
  [4, 'Exactly two', '#7c3aed', [], 1],
  [5, 'Zero or two', '#2563eb', [], 2],
  [6, 'At least one', '#15803d', [4, 3], 1],
  [3, 'At most one', '#d97706', [1, 3], 1],
] as const)(
  'draws mask %i with correct label, color, dash and arc count',
  (mask, label, color, dash, count) => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      setLineDash: vi.fn(),
      arc: vi.fn(),
      beginPath: vi.fn(),
      stroke: vi.fn(),
      strokeStyle: '',
    }
    drawSector(
      ctx as unknown as CanvasRenderingContext2D,
      mask,
      0,
      0,
      52,
      0,
      Math.PI / 2,
    )
    expect(sectors[mask].label).toBe(label)
    expect(ctx.strokeStyle).toBe(color)
    expect(ctx.setLineDash).toHaveBeenCalledWith(dash)
    expect(ctx.arc).toHaveBeenCalledTimes(count)
  },
)
