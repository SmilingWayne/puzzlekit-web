import type { InferenceBranch, RuleDiff } from '../../domain/rules/types'
import { parseCellKey, parseSectorKey } from '../../domain/ir/keys'
import { sectors } from '../board/sectors'

export const hasTrialEvidence = (branch: InferenceBranch) =>
  branch.traceSteps.some((step) => step.evidence?.branches.length)

function label(diff: RuleDiff) {
  if (diff.kind === 'edge' || diff.kind === 'line') {
    if (diff.to === 'blank') return diff.kind + ' cross'
    return diff.kind
  }
  if (
    diff.kind === 'cell' &&
    (diff.toFill === 'black' || diff.toFill === 'white')
  ) {
    return diff.toFill + ' cell'
  }
  return diff.kind
}
export function changes(diffs: RuleDiff[]) {
  const counts = new Map<string, number>()
  for (const diff of diffs) {
    const kind = label(diff)
    counts.set(kind, (counts.get(kind) ?? 0) + 1)
  }
  return [...counts]
    .map(
      ([word, n]) =>
        n +
        ' ' +
        (n === 1
          ? word
          : word === 'vertex'
            ? 'vertices'
            : word.endsWith('cross')
              ? word + 'es'
              : word + 's'),
    )
    .join(' · ')
}
function position(key: string) {
  const [r, c] = parseCellKey(key)
  return 'R' + (r + 1) + 'C' + (c + 1)
}
function color(fill: string | null) {
  return fill === 'green'
    ? 'inside'
    : fill === 'yellow'
      ? 'outside'
      : (fill ?? 'uncolored')
}
export function describeChange(d: RuleDiff) {
  switch (d.kind) {
    case 'cell':
      return position(d.cellKey) + ' is ' + color(d.toFill)
    case 'tile':
      return 'Tile (' + d.tileKey + ') is ' + color(d.toFill)
    case 'vertex':
      return (
        'Vertex (' +
        d.vertexKey +
        ') · ' +
        d.fromCandidates.length +
        ' → ' +
        d.toCandidates.length +
        ' candidates'
      )
    case 'sector':
      return (
        position(d.sectorKey.split(':')[0]) +
        ' ' +
        parseSectorKey(d.sectorKey)[2].toUpperCase() +
        ' · ' +
        (sectors[d.toMask]?.label ?? 'Unrestricted')
      )
    case 'line':
      return d.lineKey.split('-').map(position).join(' – ') + ' · ' + d.to
    case 'edge':
      return (
        'Edge ' +
        d.edgeKey
          .split('-')
          .map((key) => '(' + key + ')')
          .join(' – ') +
        ' · ' +
        d.to
      )
  }
}
