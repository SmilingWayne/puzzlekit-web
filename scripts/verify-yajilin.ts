// pnpm exec tsx scripts/verify-yajilin.ts [manifest] [optional TSV file]
// Optional local oracle. PUZZLEKIT_PZPRJS points to the built pzpr.js file.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { finished } from 'node:stream/promises'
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
// Timing excludes pzprjs, round trips and writing results.
const output = process.argv[3] ? createWriteStream(process.argv[3]) : undefined
output?.write(
  [
    'puzzle_id',
    'source_url',
    'width',
    'height',
    'status',
    'step_count',
    'duration_ms',
    'terminal_decided_ratio',
    'terminal_unknown_units',
    'strong_steps',
    'nested_steps',
    'max_step_ms',
    'verified',
  ].join('\t') + '\n',
)
let verified = 0
let failed = 0
let unsolved = 0
for (const { id, sourceUrl } of manifest.items) {
  try {
    const parseStart = performance.now()
    let puzzle = yajilinPlugin.parse(sourceUrl)
    const parseMs = performance.now() - parseStart
    const encoded = yajilinPlugin.encode(puzzle)
    // Compare both forms with pzprjs if the original URL was normalized.
    for (const url of new Set([encoded, sourceUrl])) {
      native.open(url)
      checkClues(native, puzzle)
    }

    const start = performance.now()
    let steps = 0,
      strong = 0,
      nested = 0,
      maxMs = 0
    let stopped = false
    const limit = 120_000
    while (steps < 4000 && performance.now() - start < limit) {
      const result = runNextRule(puzzle, rules, steps + 1)
      if (!result.step) {
        stopped = true
        break
      }
      const step = result.step
      maxMs = Math.max(maxMs, step.durationMs)
      if (step.inferenceDetails) {
        strong++
        if (
          step.inferenceDetails.branches.some((b) =>
            b.traceSteps.some((s) => s.evidence),
          )
        )
          nested++
      }
      steps++
      puzzle = result.nextPuzzle
    }
    const report = analyzePuzzleCompletion('yajilin', puzzle)!
    const elapsed = performance.now() - start + parseMs
    const solved = report.status === 'solved'
    const status =
      solved || stopped
        ? report.status
        : steps === 4000
          ? 'step-capped'
          : 'time-capped'
    if (solved) {
      checkAnswer(native, puzzle)
      verified++
    } else unsolved++
    const ready = output?.write(
      [
        id,
        sourceUrl,
        puzzle.cols,
        puzzle.rows,
        status,
        steps,
        elapsed.toFixed(5),
        report.stats.decidedRatio,
        report.stats.unknownUnits,
        strong,
        nested,
        maxMs.toFixed(4),
        solved,
      ].join('\t') + '\n',
    )
    // Give the stream a turn during long, otherwise synchronous runs.
    if (output && !ready) await once(output, 'drain')
  } catch (error) {
    console.error(id, error instanceof Error ? error.message : String(error))
    failed++
  }
}
if (output) await finished(output.end())
console.log({ total: manifest.items.length, verified, unsolved, failed })
if (failed) process.exitCode = 1
