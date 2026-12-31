import {
  BLANK,
  LINE,
  WHITE,
  contradiction,
  type Board,
  type Deduction,
} from './board'

// Walk paths after the degree rule has settled. A cycle already uses
// both exits of every member, so every other white cell is stranded.
export function singleLoop({
  size,
  values,
  incident,
  links,
  labels,
}: Board): Deduction | null {
  const component = new Int32Array(size)
  const lengths = new Int32Array(size + 1)
  let whites = 0
  for (let i = 0; i < size; i++) if (values[i] === WHITE) whites++
  for (let i = 0; i < size; i++) {
    if (values[i] !== WHITE || component[i]) continue
    const id = i + 1
    const stack = [i]
    let closed = true
    component[i] = id
    while (stack.length) {
      const cell = stack.pop()!
      lengths[id]++
      let degree = 0
      for (const link of incident[cell]) {
        if (values[link.id] !== LINE) continue
        degree++
        const other = link.a === cell ? link.b : link.a
        if (!component[other]) {
          component[other] = id
          stack.push(other)
        }
      }
      if (degree !== 2) closed = false
    }
    if (closed && lengths[id] < whites) {
      const outside = component.findIndex(
        (v, j) => v !== id && values[j] === WHITE,
      )
      return contradiction(
        'subloop',
        [i, outside],
        'A loop through ' +
          labels[i] +
          ' closes without visiting ' +
          labels[outside] +
          '.',
      )
    }
  }
  for (const { a, b, id } of links) {
    if (
      values[id] ||
      !component[a] ||
      component[a] !== component[b] ||
      lengths[component[a]] === whites
    )
      continue
    const outside = component.findIndex(
      (v, j) => v !== component[a] && values[j] === WHITE,
    )
    return {
      changes: [[id, BLANK]],
      focus: [a, b, outside],
      message:
        'Joining ' +
        labels[a] +
        ' to ' +
        labels[b] +
        ' would close the path before it visits ' +
        labels[outside] +
        '.',
    }
  }
  return null
}

// The outer face has one color. Crossing a drawn line flips color,
// crossing an excluded link preserves it. BFS retains a witness path.
export function crossingParity({
  links,
  values,
  faceCount,
  size,
  labels,
}: Board): Deduction | null {
  const graph = Array.from({ length: faceCount }, (): number[] => [])
  for (const { id, left, right } of links) {
    if (!values[id]) continue
    graph[left].push(id)
    graph[right].push(id)
  }
  const component = new Int32Array(faceCount),
    color = new Uint8Array(faceCount)
  const parent = new Int32Array(faceCount).fill(-1)
  const via = new Int32Array(faceCount)
  const witness = (a: number, b: number) => {
    const chain = new Set<number>()
    for (let i = a; parent[i] >= 0; i = parent[i]) chain.add(via[i])
    for (let i = b; parent[i] >= 0; i = parent[i]) {
      if (!chain.delete(via[i])) chain.add(via[i])
    }
    return [...chain]
  }
  for (let root = 0; root < faceCount; root++) {
    if (component[root]) continue
    component[root] = root + 1
    const queue = [root]
    for (let j = 0; j < queue.length; j++) {
      const current = queue[j]
      for (const id of graph[current]) {
        const { left, right } = links[id - size]
        const other = current === left ? right : left
        const next = color[current] ^ Number(values[id] === LINE)
        if (!component[other]) {
          component[other] = root + 1
          parent[other] = current
          via[other] = id
          color[other] = next
          queue.push(other)
        } else if (color[other] !== next)
          return contradiction(
            'parity',
            [...witness(current, other), id],
            'The highlighted boundary has an odd number of loop crossings. A closed loop must enter and leave in pairs.',
          )
      }
    }
  }
  for (const { id, left, right, a, b } of links) {
    if (values[id] || component[left] !== component[right]) continue
    const focus = witness(left, right)
    const crossings = focus.filter((i) => values[i] === LINE).length
    const line = color[left] !== color[right]
    return {
      changes: [[id, line ? LINE : BLANK]],
      focus,
      message:
        'The highlighted cut already has ' +
        crossings +
        ' crossings. ' +
        (line ? 'Draw ' : 'Exclude ') +
        labels[a] +
        '–' +
        labels[b] +
        ' to keep the total even.',
    }
  }
  return null
}
