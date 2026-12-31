import {
  SECTOR_MASK_ONLY_0,
  SECTOR_MASK_ONLY_1,
  SECTOR_MASK_ONLY_2,
  SECTOR_MASK_NOT_0,
  SECTOR_MASK_NOT_1,
  SECTOR_MASK_NOT_2,
} from '../../domain/ir/types'
export const sectorMasks = {
  onlyOne: SECTOR_MASK_ONLY_1,
  notOne: SECTOR_MASK_NOT_1,
  notZero: SECTOR_MASK_NOT_0,
  notTwo: SECTOR_MASK_NOT_2,
}
export const sectors: Record<
  number,
  {
    label: string
    color: string
    dash: number[]
    radii: number[]
    width: number
  }
> = {
  [SECTOR_MASK_ONLY_0]: {
    label: 'Exactly zero',
    color: '#64748b',
    dash: [],
    radii: [0.26],
    width: 3,
  },
  [SECTOR_MASK_ONLY_1]: {
    label: 'Exactly one',
    color: '#dc2626',
    dash: [],
    radii: [0.28],
    width: 3.4,
  },
  [SECTOR_MASK_ONLY_2]: {
    label: 'Exactly two',
    color: '#7c3aed',
    dash: [],
    radii: [0.26],
    width: 3,
  },
  [SECTOR_MASK_NOT_1]: {
    label: 'Zero or two',
    color: '#2563eb',
    dash: [],
    radii: [0.21, 0.3],
    width: 2,
  },
  [SECTOR_MASK_NOT_0]: {
    label: 'At least one',
    color: '#15803d',
    dash: [4, 3],
    radii: [0.27],
    width: 2.5,
  },
  [SECTOR_MASK_NOT_2]: {
    label: 'At most one',
    color: '#d97706',
    dash: [1, 3],
    radii: [0.27],
    width: 2.5,
  },
}
export function drawSector(
  ctx: CanvasRenderingContext2D,
  mask: number,
  x: number,
  y: number,
  size: number,
  start: number,
  end: number,
) {
  const style = sectors[mask]
  if (!style) return
  ctx.save()
  ctx.strokeStyle = style.color
  ctx.lineWidth = style.width
  ctx.setLineDash(style.dash)
  for (const radius of style.radii) {
    ctx.beginPath()
    ctx.arc(x, y, size * radius, start, end)
    ctx.stroke()
  }
  ctx.restore()
}
