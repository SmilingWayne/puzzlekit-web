# Yajilin solver benchmark

## Population and independent checks

This measures the **standard, unique-solution** puzzles in PuzzleKit Dataset
revision `630633b`. Each inventory ID counts once. The inventory was also
used to develop the rules, so the rate describes this collection.

| Selection                                             |      Count |
| ----------------------------------------------------- | ---------: |
| Yajilin records                                       |     25,690 |
| Excluded single row or column, so no loop is possible |          4 |
| Excluded numbered clue without a direction            |          5 |
| Checked offline with PuzzleKit 0.4.1 and cspuz        |     25,681 |
| Excluded multiple solutions                           |         10 |
| Excluded isolated ordinary cells or clues only        |         15 |
| **Unique with a nonempty loop**                       | **25,656** |

There were no unclassified inputs. The 15 degenerate layouts have no
adjacent pair of ordinary cells. Both cspuz and pzprjs accept an empty
path there. The Web rules require an actual loop. Counting all 15 as
failures would give 99.47% (25,534 / 25,671). The two legal strips
of size 3 × 200 and 2 × 1,000 are included.

The Python audit keeps only URLs and metadata in the benchmark manifest.
The Web plugin sees the same clue URL that a user opens. It checks full
arrow counts, shading restrictions, two exits per white cell and one
connected loop. For every puzzle, the verifier compares original and
re-encoded clues with pzprjs (`e5e9f79a`). For every solved board, it places
the black cells and lines on the original puzzle and calls `Puzzle.check()`.
No solver answers or uniqueness assumptions enter the deductions.

## Results on 2026-12-31

**25,534 / 25,656 (99.52%)** were solved and independently verified.
122 stalled. There were no rejected answers, clue mismatches, runtime
errors, timeouts or step-limit exits.

| Grid area, including clues |          Solved |   Rate |    Median |          P95 |          P99 |
| -------------------------- | --------------: | -----: | --------: | -----------: | -----------: |
| Under 150 cells            | 23,345 / 23,391 | 99.80% |   3.16 ms |     25.11 ms |    130.49 ms |
| 150–499 cells              |   2,070 / 2,131 | 97.14% |  30.71 ms |  1,277.00 ms |  6,073.57 ms |
| 500 cells or more          |       119 / 134 | 88.81% | 287.91 ms | 12,839.35 ms | 57,759.11 ms |
| **All boards**             | 25,534 / 25,656 | 99.52% |   3.43 ms |     65.32 ms |    644.17 ms |

The inventory is concentrated on small boards. The 10 × 10 group reached
18,967 / 18,995 (99.85%). The 17 × 17 group reached 630 / 668 (94.31%). The largest
size band has only 134 examples. Expect more stalls and long runs there.

The first version (`c41fa22`) solved 24,540 of the 25,654 eligible puzzles
it could import (95.66%). Of its 1,114 stalls on those boards, the new rules
resolved 992 (89.05%). Both newly supported long strips solved.
A run before the final wide and paired arrow comparisons solved 25,516 of
25,656. Those comparisons added 18 solutions.

Of the finished boards, 4,979 needed only direct deductions, 19,609 used
single-level inference and 946 used at least one nested proof. These
counts describe the proofs produced in the default rule order.

### Timing and scope

The run used six independent Node 24.13.1 processes on an Apple M3 Pro.
Each handled a disjoint part of the inventory. Per-puzzle times include
parsing, Web rule execution, proof construction and final completion checks.
They exclude pzprjs, output and browser rendering. Percentiles use nearest
ranks over all attempts, including stalls. Mean time was 48.88 ms. The
slowest successful solve took 21.09 seconds. The longest attempt
took 86.03 seconds. Parallel load and other local activity affect timings.

The verifier uses the same 120-second solve budget as the browser and
a 4,000-step guard. The Masyu and Yajilin strong rules both allow 300
binary candidates, 100 outer trial steps and a 30-second budget per strong
invocation. Yajilin also compares arrow placements and can prove up to
24 local deductions per outer trial. Each local branch stops after 48
direct steps. Limits are checked between units of work. A branch reaching
its limit stays possible. See the [technique guide](techniques/yajilin.md)
for worked examples and replay instructions.

## Reproduce locally

Run from the root of `puzzlekit-web` after installing dependencies. The
16 public examples include #488 for nested proofs and #7001 for paired
arrows. They are selected for replay, so use the full inventory for rates.

```bash
pnpm benchmark:solve --dataset dataset/public/yajilin.json

# Optional fixed-seed sample, before uniqueness filtering
pnpm exec tsx scripts/sample-yajilin.ts 1000 20261231
pnpm benchmark:solve --dataset dataset/private/yajilin.json

# Complete inventory and offline selection
pnpm exec tsx scripts/sample-yajilin.ts all
../puzzlekit/.venv/bin/python scripts/classify-yajilin.py

# Web benchmark with per-rule and inference telemetry
pnpm benchmark:solve --dataset benchmark-results/yajilin-unique.json --max-steps 4000 --timeout-ms 120000

# Independently verify all answers and write per-puzzle timings
pnpm exec tsx scripts/verify-yajilin.ts benchmark-results/yajilin-unique.json benchmark-results/yajilin-verified.tsv
```

Sampling expects the sibling `puzzlekit-dataset` checkout. The audit needs
Python 3.10+ with the Rust-backed PuzzleKit package installed. It writes
`benchmark-results/yajilin-audit.tsv` and `yajilin-unique.json`. The last
command needs Node 24+ and a built pzprjs checkout. Set `PUZZLEKIT_PZPRJS`
to replace the default `../pzprjs/dist/js/pzpr.js`. It runs sequentially.
To parallelize it, partition the same manifest by ID and concatenate the
output rows with a single header.

See `summary.txt`, `puzzles.tsv`, `rule-attempts.tsv` and
`strong-inference.tsv` under `benchmark-results/<dataset-id>/<timestamp>/`
for the CLI benchmark. The independent verification TSV also reports
`strong_steps`, `nested_steps`, `max_step_ms` and `verified`.
Paste a row's `source_url` into **Solver → Open Puzzle** to replay it.
