import { cellKey, parseCellKey } from '../../../ir/keys'
import type { PuzzleIR } from '../../../ir/types'
import type { EdgeDiff } from '../../types'
import { getEdgeAdjacentCellKeys } from './shared'

function count(mask: bigint) {
  let n = 0
  for (; mask; mask &= mask - 1n) n++
  return n
}

// A proof is a set of clue equations. XOR with a shorter proof to reuse
// its conclusion in place of shared clues, without changing the solve order.
export function explainParity(
  puzzle: PuzzleIR,
  clues: string[],
  diffs: EdgeDiff[],
  proofs: bigint[],
  color: (key: string) => bigint,
) {
  const name = (key: string) => {
    if (key === 'outside') return 'outside'
    const [r, c] = parseCellKey(key)
    if (r < 0 || c < 0 || r >= puzzle.rows || c >= puzzle.cols) return 'outside'
    return `R${r + 1}C${c + 1}`
  }
  const sides = (diff: EdgeDiff) => {
    const [a, b = 'outside'] = getEdgeAdjacentCellKeys(puzzle, diff.edgeKey)
    return [a, b]
  }
  const neighbors = (key: string) => {
    const [r, c] = parseCellKey(key)
    return [
      cellKey(r - 1, c),
      cellKey(r + 1, c),
      cellKey(r, c - 1),
      cellKey(r, c + 1),
    ].map((k) => (name(k) === 'outside' ? 'outside' : k))
  }
  const ordered = diffs
    .map((diff, i) => ({ diff, mask: proofs[i], size: count(proofs[i]) }))
    .sort((a, b) => a.size - b.size)
  const sections = ordered.map(({ diff, mask, size }, i) => {
    const [a, b] = sides(diff)
    const line = diff.to === 'line'
    const title = `${line ? 'Draw a line' : 'Mark a cross'} · ${name(a)} ${line ? '≠' : '='} ${name(b)}\n`
    if (!mask)
      return (
        title +
        'The known edges already connect these colors. Each line switches sides of the loop and each cross keeps the same side.'
      )
    let reuse = -1
    for (let j = 0; j < i; j++) {
      const cost = count(mask ^ ordered[j].mask)
      if (cost < size) {
        reuse = j
        size = cost
      }
    }
    const terms: string[] = []
    const reasons: string[] = []
    let odd = 0
    if (reuse >= 0) {
      const earlier = ordered[reuse]
      mask ^= earlier.mask
      odd = Number(earlier.diff.to === 'line')
      terms.push(...sides(earlier.diff))
      reasons.push(
        `Use ${sides(earlier.diff)
          .map(name)
          .join(earlier.diff.to === 'line' ? ' ≠ ' : ' = ')} from above.`,
      )
    }
    const priorSides = terms.slice()
    const labels: string[] = []
    const twos: string[] = []
    for (; mask; mask &= mask - 1n) {
      const key = clues[(mask & -mask).toString(2).length - 1]
      const clue = puzzle.cells[key].clue!
      if (clue.kind !== 'number') continue
      odd ^= Number(clue.value) % 2
      if (clue.value === 2) twos.push(key)
      labels.push(`${name(key)} (${clue.value})`)
      terms.push(...neighbors(key))
    }
    function describeCount(text: string, remaining: string[]) {
      const links = [...new Set([...remaining, ...priorSides, a, b])]
      const matches: string[] = []
      for (const [i, k] of links.entries()) {
        const other = links
          .slice(0, i)
          .find((t) => color(t) >> 1n === color(k) >> 1n)
        if (other)
          matches.push(
            `${name(other)} ${color(k) === color(other) ? 'matches' : 'is opposite to'} ${name(k)} via known edges.`,
          )
      }
      return title + [text, ...reasons, ...matches].join('\n')
    }
    if (twos.length === 1 && labels.length === 1) {
      const cells = neighbors(twos[0])
      for (const u of cells) {
        const v = cells.find((k) => u !== k && color(k) === color(u))
        if (!v) continue
        const rest = cells.filter((k) => k !== u && k !== v)
        if (rest.length !== 2) continue
        return describeCount(
          `At the 2 in ${name(twos[0])}, ${name(u)} and ${name(v)} match.\nThat puts ${rest.map(name).join(' and ')} on the opposite side of the loop.`,
          [u, ...rest.filter((k) => [...priorSides, a, b].includes(k))],
        )
      }
    }
    // Two 2s with three shared neighbors give a direct counting argument.
    if (twos.length === 2 && labels.length === 2) {
      const right = neighbors(twos[1])
      const shared: string[] = [],
        left: string[] = []
      for (const k of neighbors(twos[0])) {
        const j = right.indexOf(k)
        if (j < 0) left.push(k)
        else shared.push(...right.splice(j, 1))
      }
      if (shared.length === 3) {
        const u = left[0],
          v = right[0]
        return describeCount(
          `The 2s at ${twos.map(name).join(' and ')} share three neighbors (${shared.map(name).join(', ')}).\nBoth need two inside, so ${name(u)} and ${name(v)} must match.`,
          [u, v],
        )
      }
    }
    if (labels.length)
      reasons.push(
        `Combine ${labels.join(', ')}.\nThe total${reuse >= 0 ? ' with that relation' : ''} is ${odd ? 'odd' : 'even'}.`,
      )

    // Reserve the two colors we want to compare. Match exact cells first,
    // then equivalent regions connected by already decided edges.
    const take = (key: string) => {
      let index = terms.indexOf(key)
      if (index < 0)
        index = terms.findIndex((t) => color(t) >> 1n === color(key) >> 1n)
      return terms.splice(index, 1)[0]
    }
    const x = take(a),
      y = take(b)
    const same: string[] = [],
      opposite: string[] = []
    const pair = (u: string, v: string) => {
      if (u === v) {
        if (u !== 'outside') same.push(name(u))
      } else if (color(u) === color(v)) same.push(`${name(u)} = ${name(v)}`)
      else opposite.push(`${name(u)} ≠ ${name(v)}`)
    }
    while (terms.length) {
      const u = terms.shift()!
      pair(u, take(u))
    }
    if (same.length) reasons.push(`Cancel matching pairs: ${same.join(', ')}.`)
    if (opposite.length)
      reasons.push(
        `Each opposite pair flips the parity: ${opposite.join(', ')}.`,
      )
    const different = odd ^ (opposite.length % 2)
    reasons.push(
      `That leaves ${name(x)} and ${name(y)} with ${different ? 'an odd count (one inside, one outside)' : 'an even count (both inside or both outside)'}.`,
    )
    for (const [u, v] of [
      [x, a],
      [y, b],
    ])
      if (name(u) !== name(v))
        reasons.push(
          `${name(u)} ${color(u) === color(v) ? 'matches' : 'is opposite to'} ${name(v)}.`,
        )
    return title + reasons.join('\n')
  })
  return [
    'Same color (=) → cross · Opposite (≠) → line',
    ...sections,
  ].join('\n\n')
}
