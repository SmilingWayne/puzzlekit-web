import {
  BLACK,
  BLANK,
  LINE,
  WHITE,
  contradiction,
  type Change,
  type Deduction,
  type Board,
} from './board'
import { crossingParity, singleLoop } from './topology'

function blocked({ links, values, labels }: Board): Deduction | null {
  const changes: Change[] = []
  const focus = new Set<number>()
  for (const { a, b, id } of links) {
    if (values[a] < BLACK && values[b] < BLACK) continue
    const cell = values[a] >= BLACK ? a : b
    if (values[id] === LINE)
      return contradiction(
        'blocked',
        [cell, id],
        labels[cell] + ' cannot carry a line through a black cell or clue.',
      )
    if (!values[id]) {
      changes.push([id, BLANK])
      focus.add(cell)
    }
  }
  return changes.length
    ? {
        changes,
        focus: [...focus],
        message:
          'Cross out all links touching clues or black cells. The loop cannot visit them.',
      }
    : null
}

function adjacency({ links, values, labels }: Board): Deduction | null {
  const whites = new Set<number>(),
    focus = new Set<number>()
  for (const { a, b } of links) {
    if (values[a] !== BLACK && values[b] !== BLACK) continue
    if (values[a] === BLACK && values[b] === BLACK)
      return contradiction(
        'adjacent',
        [a, b],
        labels[a] + ' and ' + labels[b] + ' are adjacent black cells.',
      )
    if (!values[a] || !values[b]) {
      whites.add(values[a] ? b : a)
      focus.add(values[a] ? a : b)
    }
  }
  return whites.size
    ? {
        changes: [...whites].map((i) => [i, WHITE]),
        focus: [...focus],
        message:
          'Black cells cannot share a side. Mark their undecided neighbors white.',
      }
    : null
}

// Every run of k consecutive candidates holds at most ceil(k/2) blacks.
// At capacity an odd run must alternate. Each disjoint pair in an even
// run must contain a black, so the link inside it cannot carry the loop.
function arrows({ rays, values, labels, incident }: Board): Deduction | null {
  for (const { origin, end, cells, count } of rays) {
    let need = count,
      capacity = 0,
      run = 0
    for (const i of cells) {
      if (values[i] === BLACK) need--
      if (values[i]) run = 0
      else if (++run % 2) capacity++
    }
    if (need > 0 && need < capacity) continue
    const focus = end === undefined ? [origin] : [origin, end]
    const blackCount = count + ' black cell' + (count === 1 ? '' : 's')
    const source =
      end === undefined
        ? 'Arrow at ' + labels[origin] + ' needs ' + blackCount + ' in its ray.'
        : 'Subtracting ' +
          labels[end] +
          ' from ' +
          labels[origin] +
          ' leaves ' +
          blackCount +
          ' between the arrows.'
    if (need === 0 && capacity === 0) continue
    if (need < 0 || need > capacity)
      return contradiction(
        'count',
        [...focus, ...cells],
        source +
          ' Already black: ' +
          (count - need) +
          '. Room for at most ' +
          capacity +
          ' more.',
      )
    const changes: Change[] = []
    for (let start = 0; start < cells.length; ) {
      if (values[cells[start]]) {
        start++
        continue
      }
      let stop = start + 1
      while (stop < cells.length && !values[cells[stop]]) stop++
      for (let j = start; j < stop; j++) {
        if (!need) changes.push([cells[j], WHITE])
        else if ((stop - start) % 2)
          changes.push([cells[j], (j - start) % 2 ? WHITE : BLACK])
        else if ((j - start) % 2 === 0) {
          const a = cells[j],
            b = cells[j + 1]
          const link = incident[a].find((l) => l.a === b || l.b === b)!
          if (values[link.id] === LINE)
            return contradiction(
              'pair',
              [...focus, a, b, link.id],
              source +
                ' This pair must contain a black cell, but a line uses both.',
            )
          if (!values[link.id]) changes.push([link.id, BLANK])
        }
      }
      start = stop
    }
    if (changes.length) {
      const reasons = [source]
      if (!need)
        reasons.push('The count is met. All remaining cells are white.')
      else {
        reasons.push(
          'We still need ' +
            need +
            ', the maximum that fits without adjacent blacks.',
        )
        if (changes.some(([i]) => i < incident.length))
          reasons.push('Odd runs must alternate starting with black.')
        if (changes.some(([i]) => i >= incident.length))
          reasons.push(
            'Each pair in an even run needs one black cell, so exclude the link within it.',
          )
      }
      return { changes, focus, message: reasons.join(' ') }
    }
  }
  return null
}

function degree({ incident, values, labels, size }: Board): Deduction | null {
  const changes: Change[] = []
  const focus: number[] = []
  const pending = new Map<number, number>()
  const neighbors = new Map<number, number>()
  const reasons = new Set<string>()
  for (let i = 0; i < size; i++) {
    if (values[i] >= BLACK) continue
    let used = 0,
      possible = 0
    for (const { id } of incident[i]) {
      if (values[id] === LINE) used++
      if (values[id] !== BLANK) possible++
    }
    if (used > 2 || (possible < 2 && (values[i] === WHITE || used)))
      return contradiction(
        'degree',
        [i, ...incident[i].map((l) => l.id)],
        labels[i] +
          ' must have exactly two lines but has ' +
          used +
          ' drawn and ' +
          possible +
          ' available in total.',
      )
    if (!values[i]) {
      if (used) {
        changes.push([i, WHITE])
        reasons.add('Mark the ends of drawn lines white.')
      } else if (possible < 2) {
        changes.push([i, BLACK])
        reasons.add('Shade cells with fewer than two possible exits.')
      } else if (possible === 2) {
        for (const { a, b, id } of incident[i]) {
          const other = i === a ? b : a
          if (!values[id] && !values[other]) neighbors.set(other, i)
        }
      }
    }
    if (
      (used || values[i] === WHITE) &&
      (used === 2 || possible === 2) &&
      possible > used
    ) {
      focus.push(i)
      const mark = used === 2 ? BLANK : LINE
      reasons.add(
        used === 2
          ? 'Two lines already meet, so exclude the remaining links.'
          : 'The loop needs both remaining exits at each highlighted white cell.',
      )
      for (const { id, a, b } of incident[i]) {
        if (values[id]) continue
        if (pending.has(id) && pending.get(id) !== mark)
          return contradiction(
            'degree',
            [a, b, id],
            labels[a] +
              ' and ' +
              labels[b] +
              ' require opposite decisions on their shared link to have degree two.',
          )
        pending.set(id, mark)
      }
    }
  }
  for (const change of pending) changes.push(change)
  if (!changes.length && neighbors.size) {
    const cells = [...new Set(neighbors.values())]
    return {
      changes: [...neighbors.keys()].map((id) => [id, WHITE]),
      focus: cells,
      message:
        labels[cells[0]] +
        (cells.length > 1 ? ' and the other highlighted two-exit cells' : '') +
        ' can only be black or use both exits. Either way, both neighbors at those exits must be white.',
    }
  }
  if (!changes.length) return null
  return {
    changes,
    focus,
    message: [...reasons].join(' '),
  }
}

export const deductions = [
  { id: 'yajilin-blocked', name: 'Blocked Cells', find: blocked },
  { id: 'yajilin-adjacency', name: 'Black Neighbors', find: adjacency },
  { id: 'yajilin-arrow', name: 'Arrow Counts', find: arrows },
  { id: 'yajilin-degree', name: 'Loop Degree', find: degree },
  { id: 'yajilin-loop', name: 'Single Loop', find: singleLoop },
  { id: 'yajilin-parity', name: 'Crossing Parity', find: crossingParity },
]
