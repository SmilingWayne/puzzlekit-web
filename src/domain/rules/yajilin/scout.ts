import {
  BLACK,
  WHITE,
  LINE,
  BLANK,
  type Board,
  type Change,
  type Ray,
} from './board'

// Candidate selection only. Look for intersections between consequences
// already seen in the single probes and newly constrained exits and arrows.
// No value from this scratch space is ever committed to a trial or the IR.
export function makeScout(board: Board, implications: Change[][]) {
  const { size, links, incident } = board
  const rays: Ray[][] = Array.from({ length: size }, () => [])
  for (const ray of board.rays)
    for (const id of ray.cells) if (!board.values[id]) rays[id].push(ray)
  const pending = new Int32Array(board.values.length)
  const first = new Uint8Array(board.values.length)
  const second = first.slice()
  let values: Uint8Array = first,
    tail = 0,
    conflict = false
  function mark(slot: number, v: number) {
    if (!values[slot]) {
      values[slot] = v
      pending[tail++] = slot
    } else if (values[slot] !== v) conflict = true
  }
  function degree(cell: number) {
    if (values[cell] >= BLACK) return
    const list = incident[cell]
    let used = 0,
      open = 0
    for (const l of list) {
      if (values[l.id] === LINE) used++
      if (values[l.id] !== BLANK) open++
    }
    if (used > 2) {
      conflict = true
      return
    }
    if (open < 2) {
      mark(cell, BLACK)
      return
    }
    if (used) mark(cell, WHITE)
    if (used === 2 || open === 2) {
      for (const l of list)
        if (!values[l.id]) {
          if (used === 2) mark(l.id, BLANK)
          else if (values[cell] === WHITE) mark(l.id, LINE)
          else {
            const other = l.a === cell ? l.b : l.a
            if (!values[other]) mark(other, WHITE)
          }
        }
    }
  }
  function arrow(ray: Ray) {
    let need = ray.count,
      open = 0,
      run = 0,
      capacity = 0
    for (const id of ray.cells) {
      if (!values[id]) {
        open++
        if (++run % 2) capacity++
      } else run = 0
      if (values[id] === BLACK) need--
    }
    if (need < 0 || need > capacity) {
      conflict = true
      return
    }
    if (need === capacity && need > 0 && open > need) {
      for (let j = 0; j < ray.cells.length; ) {
        if (values[ray.cells[j]]) {
          j++
          continue
        }
        let end = j + 1
        while (end < ray.cells.length && !values[ray.cells[end]]) end++
        if ((end - j) % 2)
          for (let k = j; k < end; k++)
            mark(ray.cells[k], (k - j) % 2 ? WHITE : BLACK)
        else
          for (let k = j; k < end; k += 2) {
            const a = ray.cells[k],
              b = ray.cells[k + 1]
            for (const link of incident[a])
              if (link.a === b || link.b === b) mark(link.id, BLANK)
          }
        j = end
      }
    }
    if (need === 0 || need === open)
      for (const id of ray.cells)
        if (!values[id]) mark(id, need ? BLACK : WHITE)
  }
  function scan(
    base: Board,
    id: number,
    markValue: number,
    out: Uint8Array,
    option?: Change[],
  ) {
    values = out
    values.set(base.values)
    tail = 0
    conflict = false
    if (option) for (const fact of option) mark(...fact)
    else mark(id, markValue)
    for (let i = 0; i < tail && !conflict; i++) {
      const slot = pending[i]
      const v = values[slot]
      const facts = implications[2 * slot + v - 1]
      if (facts) for (const fact of facts) mark(fact[0], fact[1])
      if (slot < size) {
        if (v === BLACK) {
          for (const link of incident[slot]) {
            mark(link.id, BLANK)
            const other = link.a === slot ? link.b : link.a
            if (!values[other] || values[other] === BLACK) mark(other, WHITE)
          }
        } else degree(slot)
        for (const ray of rays[slot]) arrow(ray)
      } else {
        const { a, b } = links[slot - size]
        if (v === LINE) {
          mark(a, WHITE)
          mark(b, WHITE)
        }
        degree(a)
        degree(b)
      }
    }
    return conflict
  }
  function group(base: Board, options: Change[][]) {
    if (scan(base, 0, 0, first, options[0])) return true
    let ids = Array.from(pending.subarray(0, tail))
    for (let i = 1; i < options.length; i++) {
      if (scan(base, 0, 0, second, options[i])) return true
      ids = ids.filter((id) => first[id] === second[id])
    }
    return ids.length > 0
  }
  function binary(base: Board, id: number) {
    if (scan(base, id, 1, first) || scan(base, id, 2, second)) return true
    for (let i = 0; i < tail; i++)
      if (first[pending[i]] === second[pending[i]]) return true
    return false
  }
  return { group, binary }
}
