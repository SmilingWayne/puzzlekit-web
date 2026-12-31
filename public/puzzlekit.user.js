// ==UserScript==
// @name         Open in PuzzleKit
// @namespace    https://smilingwayne.github.io/puzzlekit-web/
// @version      1.2.0
// @description  Open the original Slitherlink, Masyu or Yajilin puzzle in a new tab.
// @match        https://puzz.link/p?*
// @match        https://pzplus.tck.mn/p.html?*
// @match        http://pzv.jp/p.html?*
// @match        https://pzv.jp/p.html?*
// @updateURL    https://smilingwayne.github.io/puzzlekit-web/puzzlekit.user.js
// @downloadURL  https://smilingwayne.github.io/puzzlekit-web/puzzlekit.user.js
// @grant        none
// @noframes
// @run-at       document-idle
// ==/UserScript==

;(() => {
  const sources = [
    'https://puzz.link/p',
    'https://pzplus.tck.mn/p.html',
    'http://pzv.jp/p.html',
    'https://pzv.jp/p.html',
  ]
  if (
    !sources.includes(location.origin + location.pathname) ||
    document.getElementById('puzzlekit-launcher')
  )
    return
  const payload = location.search.slice(1).split('&')[0]
  if (payload.length > 8192) return
  const match =
    /^(yajilin)(?:\/b)?\/([1-9]\d{0,2}|1000)\/([1-9]\d{0,2}|1000)\/([a-z0-9.-]+)(\/?)$/.exec(
      payload,
    ) ??
    /^(slither|mashu)\/([1-9]\d?|100)\/([1-9]\d?|100)\/([a-z0-9.]+)$/.exec(
      payload,
    )
  if (!match) return
  const [, type, cols, rows, body] = match
  const size = Number(cols) * Number(rows)
  if (type === 'yajilin') {
    if (Math.min(cols, rows) < 2 || size > 10000) return
    // Canonical ArrowNumber16. A final question mark gets a protective slash.
    if (body.endsWith('.') !== Boolean(match[5])) return
    const token =
      /[a-z]|0\.|[1-4][0-9a-f.]|[6-9][1-9a-f][0-9a-f]|-[1-4][1-9a-f][0-9a-f]{2}/y
    let pos = 0
    while (token.lastIndex < body.length) {
      const next = token.exec(body)
      if (!next) return
      const value = next[0]
      if (value.length === 1) {
        if (value !== 'z' && body[token.lastIndex] >= 'a') return
        pos += parseInt(value, 36) - 9
      } else {
        pos++
      }
    }
    if (pos !== size) return
  } else if (type === 'mashu') {
    // Three base-3 cells per character, padded with zeroes.
    if (!/^[0-9a-q]+$/.test(body) || body.length !== Math.ceil(size / 3)) return
    if (parseInt(body.at(-1), 36) % 3 ** ((3 - (size % 3)) % 3)) return
  } else {
    // A numeric clue packs up to two following empty cells. Only full
    // twenty-cell trailing skips may be omitted by the canonical encoder.
    if (Math.min(cols, rows) < 3 || /[49ef]/.test(body) || body.endsWith('z'))
      return
    let pos = 0
    for (let i = 0; i < body.length; i++) {
      if (pos >= size) return
      const ch = body[i],
        next = body[i + 1]
      const n = parseInt(ch, 36)
      if (ch === '.') pos++
      else if (n >= 16) {
        if (n < 35 && next && next >= 'g') return
        pos += n - 15
        if (pos > size) return
      } else {
        if (n < 10 && (!next || next >= 'g')) return
        pos += 1 + Math.floor(n / 5)
      }
    }
    if (pos < size && (size - pos) % 20) return
  }
  const url = new URL('https://smilingwayne.github.io/puzzlekit-web/')
  url.searchParams.set('p', payload)
  const link = document.createElement('a')
  link.id = 'puzzlekit-launcher'
  link.href = url.href
  link.target = '_blank'
  link.rel = 'noopener noreferrer'
  link.textContent = 'Open in PuzzleKit'
  link.style.cssText =
    'position:fixed;right:12px;bottom:12px;z-index:2147483647;background:#08786c;color:white;border-radius:8px;padding:10px 14px;font:600 14px system-ui;text-decoration:none'
  document.body.append(link)
})()
