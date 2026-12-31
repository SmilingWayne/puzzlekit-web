// Run from puzzlekit-web: pnpm exec tsx scripts/sample-yajilin.ts [count|all] [seed] [Yajilin directory]
import { createReadStream } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import type { BenchmarkDatasetItem } from '../src/domain/benchmark/types'
import { PUZZLINK_MAX_GRID_SIZE } from '../src/domain/parsers/puzzlink/path'
import {
  MissingYajilinArrowError,
  parseYajilin,
} from '../src/domain/parsers/yajilin'

const all = process.argv[2] === 'all'
const count = all ? Number.MAX_SAFE_INTEGER : Number(process.argv[2] ?? 1000)
const seed = Number(process.argv[3] ?? 20261231)
const directory = process.argv[4] ?? '../puzzlekit-dataset/assets/data/Yajilin'
if (
  !Number.isSafeInteger(count) ||
  count < 1 ||
  !Number.isInteger(seed) ||
  seed < 1 ||
  seed > 0xffffffff
) {
  throw new Error('Provide a positive sample size and a nonzero 32-bit seed.')
}

// Xorshift32 and reservoir sampling. Only the sample stays in memory.
let state = seed
function random() {
  state ^= state << 13
  state ^= state >>> 17
  state ^= state << 5
  return (state >>> 0) / 2 ** 32
}

const { shards } = JSON.parse(
  await readFile(join(directory, 'manifest.json'), 'utf8'),
)
const items: BenchmarkDatasetItem[] = []
let eligible = 0
let excludedSize = 0
let excludedClues = 0
for (const { file } of shards) {
  const input = createReadStream(join(directory, file))
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    const { id, schema, width, height, problem, source } = JSON.parse(line)
    if (schema !== 'pzpr-url')
      throw new Error(`Unexpected schema at Yajilin #${id}`)
    if (
      Math.min(width, height) < 2 ||
      Math.max(width, height) > PUZZLINK_MAX_GRID_SIZE
    ) {
      excludedSize++
      continue
    }
    try {
      const puzzle = parseYajilin(problem)
      if (puzzle.cols !== width || puzzle.rows !== height)
        throw new Error(`Inconsistent dimensions at #${id}`)
    } catch (error) {
      if (!(error instanceof MissingYajilinArrowError)) throw error
      excludedClues++
      continue
    }
    eligible++
    const slot =
      eligible <= count ? eligible - 1 : Math.floor(random() * eligible)
    if (slot >= count) continue
    const area = width * height
    items[slot] = {
      id: `yajilin-${width}x${height}-${id}`,
      puzzleType: 'yajilin',
      sourceUrl: `https://puzz.link/p?${problem}`,
      width,
      height,
      tags: [area < 150 ? 'Small' : area < 500 ? 'Medium' : 'Large'],
      source,
    }
  }
}

const dataset = {
  schemaVersion: 1,
  id: all ? 'yajilin-all' : 'yajilin-sample',
  title: all ? 'All eligible Yajilin puzzles' : `Yajilin sample (seed ${seed})`,
  puzzleType: 'yajilin',
  items,
}
const folder = all ? 'benchmark-results' : 'dataset/private'
const output = join(folder, all ? 'yajilin-all.json' : 'yajilin.json')
await mkdir(folder, { recursive: true })
await writeFile(output, JSON.stringify(dataset, null, 2) + '\n')
console.log({
  eligible,
  excludedSize,
  excludedClues,
  seed,
  sampled: items.length,
  output,
})
