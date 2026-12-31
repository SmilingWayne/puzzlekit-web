import { BLACK, WHITE, type Board, type Change, type Ray } from './board'

// Enumerate a *complete* small set of placements for one arrow equation.
// A partially explored set can never justify a common consequence.
export function placements({ values }: Board, ray: Ray, limit = 8): Change[][] {
  const unknown = ray.cells.filter((i) => !values[i])
  if (unknown.length < 2 || unknown.length > 12) return []
  const need = ray.count - ray.cells.filter((i) => values[i] === BLACK).length
  const options: Change[][] = []
  const stack: Change[] = []
  function visit(index: number, left: number, previousBlack: boolean) {
    if (left < 0 || left > ray.cells.length - index || options.length > limit)
      return
    if (index === ray.cells.length) {
      options.push(stack.slice())
      return
    }
    const id = ray.cells[index]
    if (values[id]) {
      if (!previousBlack || values[id] !== BLACK)
        visit(index + 1, left, values[id] === BLACK)
      return
    }
    if (!previousBlack && values[ray.cells[index + 1]] !== BLACK && left) {
      stack.push([id, BLACK])
      visit(index + 1, left - 1, true)
      stack.pop()
    }
    stack.push([id, WHITE])
    visit(index + 1, left, false)
    stack.pop()
  }
  visit(0, need, false)
  return options.length > limit ? [] : options
}

// Both inputs must already be complete. Discard only inconsistent color
// assignments and side-by-side blacks, retaining every other combination.
export function jointPlacements(
  board: Board,
  first: Change[][],
  second: Change[][],
) {
  const options: Change[][] = []
  for (const left of first)
    for (const right of second) {
      const colors = new Map(left)
      if (right.some(([id, v]) => colors.has(id) && colors.get(id) !== v))
        continue
      for (const [id, v] of right) colors.set(id, v)
      const combined = Array.from(colors)
      if (
        combined.some(
          ([id, v]) =>
            v === BLACK &&
            board.incident[id].some(
              (link) => colors.get(link.a === id ? link.b : link.a) === BLACK,
            ),
        )
      )
        continue
      options.push(combined)
    }
  return options
}
