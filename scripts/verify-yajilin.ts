// pnpm exec tsx scripts/verify-yajilin.ts [manifest]
// Optional local oracle. PUZZLEKIT_PZPRJS points to the built pzpr.js file.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { validateBenchmarkManifest } from '../src/domain/benchmark/manifest'
import { cellKey, parseLineKey } from '../src/domain/ir/keys'
import type { PuzzleIR } from '../src/domain/ir/types'
import { yajilinPlugin } from '../src/domain/plugins/yajilinPlugin'
import { analyzePuzzleCompletion } from '../src/domain/rules/completion'
import { runNextRule } from '../src/domain/rules/engine'

type NativePuzzle = {
  pid: string
  open(url: string): void
  check(): { complete: boolean; 0?: string }
  board: {
    rows: number
    cols: number
    cell: ArrayLike<{
      qdir: number
      qnum: number
      setQans(value: number): void
    }>
    getb(x: number, y: number): { setLine(): void; line: number }
  }
}

function checkClues(native: NativePuzzle, puzzle: PuzzleIR) {
  const { rows, cols, cell } = native.board
  assert.equal(native.pid, 'yajilin')
  assert.equal(puzzle.rows, rows)
  assert.equal(puzzle.cols, cols)
  const directions = ['none', 'up', 'down', 'left', 'right']
  for (let i = 0; i < cell.length; i++) {
    const key = cellKey(Math.floor(i / cols), i % cols)
    const clue = puzzle.cells[key]?.clue
    if (!clue) {
      assert.equal(cell[i].qnum, -1, 'Expected empty cell at ' + key)
      continue
    }
    assert(clue.kind === 'arrow')
    assert.equal(cell[i].qnum, clue.value ?? -2, 'Number at ' + key)
    assert.equal(
      directions[cell[i].qdir],
      clue.direction,
      'Direction at ' + key,
    )
  }
}

function checkAnswer(native: NativePuzzle, puzzle: PuzzleIR) {
  // pzpr judges the black cells and the loop. White dots and crosses are optional.
  const { board } = native
  for (let i = 0; i < board.cell.length; i++) {
    const key = cellKey(Math.floor(i / board.cols), i % board.cols)
    if (puzzle.cells[key]?.fill === 'black') board.cell[i].setQans(1)
  }
  for (const [key, { mark }] of Object.entries(puzzle.lines)) {
    if (mark !== 'line') continue
    const [[r1, c1], [r2, c2]] = parseLineKey(key)
    // Cell centers use odd coordinates. The border is their midpoint.
    const border = board.getb(c1 + c2 + 1, r1 + r2 + 1)
    border.setLine()
    assert.equal(border.line, 1, 'Rejected line at ' + key)
  }
  const result = native.check()
  assert(result.complete, 'pzprjs rejected the answer: ' + result[0])
}

const path = process.argv[2] ?? 'dataset/public/yajilin.json'
const manifest = validateBenchmarkManifest(
  JSON.parse(await readFile(path, 'utf8')),
)
assert.equal(manifest.puzzleType, yajilinPlugin.id)
const library = resolve(
  process.env.PUZZLEKIT_PZPRJS ?? '../pzprjs/dist/js/pzpr.js',
)
const { Puzzle } = createRequire(import.meta.url)(library) as {
  Puzzle: new () => NativePuzzle
}
const native = new Puzzle()
const rules = yajilinPlugin.getRules()
let verified = 0
let failed = 0
let unsolved = 0
for (const { id, sourceUrl } of manifest.items) {
  try {
    let puzzle = yajilinPlugin.parse(sourceUrl)
    const encoded = yajilinPlugin.encode(puzzle)
    // Compare both forms with pzprjs if the original URL was normalized.
    for (const url of new Set([encoded, sourceUrl])) {
      native.open(url)
      checkClues(native, puzzle)
    }

    for (let step = 1; step <= 2000; step++) {
      const result = runNextRule(puzzle, rules, step)
      if (!result.step) break
      puzzle = result.nextPuzzle
    }
    if (analyzePuzzleCompletion('yajilin', puzzle)?.status !== 'solved') {
      unsolved++
      continue
    }
    checkAnswer(native, puzzle)
    verified++
  } catch (error) {
    console.error(id, error instanceof Error ? error.message : String(error))
    failed++
  }
}
console.log({ total: manifest.items.length, verified, unsolved, failed })
if (failed) process.exitCode = 1
