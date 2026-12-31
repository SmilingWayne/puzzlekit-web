# Yajilin solver benchmark

## Coverage

The source is the Yajilin JSONL inventory at PuzzleKit Dataset revision
`630633b`. The loader streams all 25,690 records, excluding six boards with
a side outside 2–100 and five with a number but no direction. The remaining
25,679 entries include rectangular boards, question marks and the optional
`b` display flag. Regional and outside-only variants have different rules.

The default plugin uses six direct rules followed by bounded inference.
Each trial can take 64 direct steps. Binary probes consider at most
`clamp(floor(32000 / area), 8, 160)` candidates per invocation. When those
make no progress, the same limit applies to arrow stretches. An arrow
comparison requires a complete set of 2–8 placements and at most 12
undecided cells. The [technique guide](techniques/yajilin.md) describes the
reasoning and explains how to replay a proof.

## Results

On 2026-12-31 the default solver completed **24,540 of 25,679 puzzles
(95.56%)**. Another 1,139 stalled. No puzzle hit the 2,000-step or
60-second limit. There were no parse or runtime errors.

| Grid area, including clues |              Solved |       Rate |      Median |          P95 |
| -------------------------- | ------------------: | ---------: | ----------: | -----------: |
| Under 150 cells            |     22,629 / 23,415 |     96.64% |     2.87 ms |     17.78 ms |
| 150–499 cells              |       1,821 / 2,132 |     85.41% |    23.51 ms |    204.69 ms |
| 500 cells or more          |            90 / 132 |     68.18% |   164.82 ms |    684.97 ms |
| **All boards**             | **24,540 / 25,679** | **95.56%** | **3.07 ms** | **39.75 ms** |

The inventory is concentrated on small boards. Large boards are harder
and the 500+ group has only 132 examples. The total time was 294.60 seconds
on an Apple M3 Pro with Node 24.13.1 and telemetry off. Mean time was
11.47 ms and P99 was 159.75 ms. Percentiles use nearest ranks across all
attempts, including stalls. These are local CLI timings for parsing, solving
and checking the final state. The browser also transfers steps from a worker
and renders the timeline. Other tests and independent validation ran during
part of this benchmark, so elapsed times can vary.

The dataset has no reference solutions. The Web completion checker verifies
every full arrow, the shading restrictions, two exits at each white cell and
a single connected loop. A separate run used the local pzprjs build
(checkout `e5e9f79a`) to compare clue positions, numbers and directions,
then load the black cells and line segments into the original board and call
`Puzzle.check()`. All 24,540 completed boards passed. No clue mismatches or
rejected solutions were observed. This checks validity, without testing
uniqueness. An unresolved puzzle may still have a solution.

### Strong inference work

On a fixed-seed reservoir sample of 1,000 puzzles, 212 finished using only
direct rules and another 738 finished with at least one strong deduction.
The remaining 50 stalled. The sample includes 709 boards of size 10 × 10.
The 14 public examples are selected for variety and replay testing. Use
the full inventory for the overall solve rate.

The sample took 8.44 seconds with summary telemetry enabled (2.68 ms
median, 34.21 ms P95). Strong inference produced 6,074 mainline steps from
115,221 probes. Those probes took 4.61 seconds and used 763,086 direct
trial steps. Only the branches supporting a selected mainline step are
retained for replay. The CLI report aggregates the costs without retaining
the full timeline.

## Reproduce locally

Run from the root of `puzzlekit-web` after installing dependencies. The
first command only needs the public examples. The others expect the sibling
`puzzlekit-dataset` checkout. Generated inputs and reports stay out of Git.

```bash
pnpm benchmark:solve --dataset dataset/public/yajilin.json

pnpm exec tsx scripts/sample-yajilin.ts 1000 20261231
pnpm benchmark:solve --dataset dataset/private/yajilin.json

pnpm exec tsx scripts/sample-yajilin.ts all
pnpm benchmark:solve --dataset benchmark-results/yajilin-all.json --telemetry off
```

The sample script writes `dataset/private/yajilin.json`. Full mode writes
`benchmark-results/yajilin-all.json` so it will not be picked up by a
routine benchmark scan. See `summary.txt` and `puzzles.tsv` under
`benchmark-results/<dataset-id>/<timestamp>/`. Use the default summary
telemetry for `rule-attempts.tsv` and `strong-inference.tsv`. To replay
a result, paste its `source_url` into **Solver → Open Puzzle**.

For the optional independent check, use a built pzprjs checkout with
Node 24. The default library is `../pzprjs/dist/js/pzpr.js`. Set
`PUZZLEKIT_PZPRJS` to an alternative built JavaScript file if needed.

```bash
pnpm exec tsx scripts/verify-yajilin.ts benchmark-results/yajilin-all.json
```
