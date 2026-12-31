export const PUZZLINK_MAX_GRID_SIZE = 100
const PUZZLINK_HOSTS = new Set([
  'puzz.link',
  'pzplus.tck.mn',
  'pzprxs.vercel.app',
  'pzv.jp',
])

export const parsePuzzlinkPath = (input: string) => {
  if (input.includes('://')) {
    const url = new URL(input)
    if (!PUZZLINK_HOSTS.has(url.hostname.toLowerCase())) {
      throw new Error(
        'Only puzz.link, pzplus.tck.mn, pzprxs.vercel.app, and pzv.jp URLs are supported in this adapter.',
      )
    }
    const q =
      decodeURIComponent(url.search.replace(/^\?/, '')).split('&')[0] ?? ''
    if (q.length > 0) {
      return q
    }
    const pathTokens = url.pathname.split('/').filter(Boolean)
    if (pathTokens[0] === 'p') {
      return pathTokens.slice(1).join('/')
    }
    throw new Error('Invalid puzz.link URL query.')
  }
  return input.replace(/^p\?/, '').split('&')[0] ?? ''
}
