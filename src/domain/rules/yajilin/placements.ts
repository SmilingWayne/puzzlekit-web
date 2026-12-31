import { BLACK, WHITE, type Board, type Change, type Ray } from './board'

// Enumerate a *complete* small set of placements for one arrow equation.
// A partially explored set can never justify a common consequence.
export function placements({ values }: Board, ray: Ray): Change[][] {
  const unknown = ray.cells.filter((i) => !values[i])
  if (unknown.length < 2 || unknown.length > 12) return []
  const need = ray.count - ray.cells.filter((i) => values[i] === BLACK).length
  const options: Change[][] = []
  const stack: Change[] = []
  function visit(index: number, left: number, previousBlack: boolean) {
    if (left < 0 || left > ray.cells.length - index || options.length > 8)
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
  return options.length > 8 ? [] : options
}
