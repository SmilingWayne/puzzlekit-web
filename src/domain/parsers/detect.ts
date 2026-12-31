import { puzzleRegistry } from '../plugins/registry'
import { PUZZLINK_MAX_GRID_SIZE as max } from './puzzlink/path'

// The older text decoders tolerate partially packed puzzle data. Check
// dimensions and invalid tokens before allocating or replacing a session.
function validHeader(input: string) {
  let path = input
  if (input.includes('://')) {
    const url = new URL(input)
    if (
      !['puzz.link', 'pzplus.tck.mn', 'pzv.jp', 'pzprxs.vercel.app'].includes(
        url.hostname,
      )
    )
      return true
    path = decodeURIComponent(
      url.search.slice(1) || url.pathname.replace(/^\/p\//, ''),
    )
  }
  const parts = path.replace(/^p\?/, '').split('&')[0].split('/')
  if (parts.at(-1) === '') parts.pop()
  const type = parts.shift()
  if (
    !type ||
    ![
      'slither',
      'slitherlink',
      'vslither',
      'tslither',
      'mashu',
      'masyu',
      'pearl',
    ].includes(type)
  )
    return true
  const masyu = ['mashu', 'masyu', 'pearl'].includes(type)
  if (masyu && parts[0] === 'v:') parts.shift()
  if (masyu && parts[0] === 'b') parts.shift()
  const [cols, rows, body] = parts
  if (
    parts.length !== 3 ||
    !body ||
    ![cols, rows].every((n) => /^\d+$/.test(n) && +n >= 1 && +n <= max)
  )
    return false
  if (masyu)
    return (
      /^[a-q0-9]+$/i.test(body) &&
      body.length === Math.ceil((+cols * +rows) / 3)
    )
  return /^[0-35-8a-dg-z.]+$/.test(body)
}

export function detectPuzzle(input: string) {
  try {
    if (!validHeader(input)) return []
  } catch {
    return []
  }
  return puzzleRegistry
    .all()
    .filter(
      (p) => p.id === 'masyu' || p.id === 'slitherlink' || p.id === 'yajilin',
    )
    .flatMap((plugin) => {
      try {
        const puzzle = plugin.parse(input)
        if (
          Object.keys(puzzle.cells).some(
            (key) => Number(key.split(',')[0]) >= puzzle.rows,
          )
        )
          return []
        return [{ puzzle, pluginId: plugin.id, label: plugin.displayName }]
      } catch {
        return []
      }
    })
}
