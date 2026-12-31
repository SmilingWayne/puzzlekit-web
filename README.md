# PuzzleKit Web

[PuzzleKit Web](https://smilingwayne.github.io/puzzlekit-web/) is a pure frontend logic-puzzle tool for step-wise, explainable solving. It supports **Slitherlink**, **Masyu**, and **Yajilin**.

Watch a solution unfold one deduction at a time. Rewind to an earlier board,
inspect the evidence behind a decision, then continue from the same history.

![Solver with a recorded deduction](docs/solver-redesign/screenshots/returned.png)

## Solver and Techniques

- In **Solver** (`/`), choose **Open Puzzle** to paste a puzz.link, pzplus,
  pzv or pzprxs URL. Slitherlink and Masyu also accept Penpa+ URLs.
  Try a built-in sample or use the external
  [Slitherlink](https://puzz.link/p?slither),
  [Masyu](https://puzz.link/p?mashu), or
  [Yajilin](https://puzz.link/p?yajilin) editor.
- **Play** follows existing history and generates new steps at the end.
  **Solve** resumes from the latest generated step. Stop at any time.
  Each Solve run has a 120-second limit. A stalled board has no further
  deductions available under the current rules and budgets.
- Select a history entry or drag the timeline to review a position.
  Expand **Changed** to see individual decisions. **Inspect branches**
  opens recorded trials. Use Escape or **Back to step** to return.
- **Charts** shows inference coverage and cumulative computation time.
  **More** includes Rule Usage through the selected step, the original URL,
  URL exports for puzz.link, pzplus and pzprxs, and normalized JSON.
- **Techniques** (`/docs`) offers selected articles and manual Before / After
  examples. Returning to Solver restores the paused session. Reloading starts
  a fresh session.

## Launcher

With a userscript manager installed, open the
[installation link](https://smilingwayne.github.io/puzzlekit-web/puzzlekit.user.js)
after the release containing this script. Review and install it. For local
testing, use the same path on the Vite server or import
`public/puzzlekit.user.js` in the manager.

On standard Slitherlink, Masyu, and Yajilin puzzle URLs at puzz.link, pzplus.tck.mn
and pzv.jp, select **Open in PuzzleKit** to open the original puzzle in a
new tab. Only the puzzle payload travels with the link. The launcher
leaves player progress on the original site. Its destination is the public
Pages app, including when the script is installed locally.

## Getting Started

Requirements:

- Node.js 20, matching `.nvmrc`
- Corepack with pnpm 10.33.0

```bash
corepack enable
pnpm install
pnpm dev
```

This starts the local Vite development server.

Common commands:

```bash
pnpm lint       # ESLint
pnpm test:run   # Vitest unit tests
pnpm build      # TypeScript + Vite production build
pnpm test:e2e   # Playwright end-to-end tests
pnpm benchmark:solve
```

## Solver Analysis CLI

`pnpm benchmark:solve` is the unified batch solver-analysis command. It scans
`dataset/public` and local `dataset/private` manifests by default, runs each
puzzle once, and writes timestamped text and TSV analysis artifacts under
`benchmark-results/<dataset-id>/<timestamp>/`.

Target specific datasets or puzzle IDs while developing:

```bash
pnpm benchmark:solve --dataset dataset/public/masyu.json --ids masyu-20x20-8268975,masyu-25x25-988309
```

For Yajilin, first try the small public manifest. To reproduce a larger run
with the sibling `puzzlekit-dataset` checkout, generate a fixed-seed sample of
1,000 standard puzzles, then benchmark the private manifest.

```bash
pnpm benchmark:solve --dataset dataset/public/yajilin.json
pnpm exec tsx scripts/sample-yajilin.ts
pnpm benchmark:solve --dataset dataset/private/yajilin.json
```

Optionally, use a local pzprjs build to compare the original and exported
clues and check every solved loop and black cell placement. The verifier
uses `../pzprjs/dist/js/pzpr.js` by default. To use a different build, set
`PUZZLEKIT_PZPRJS` to the path of its JavaScript file.

```bash
pnpm exec tsx scripts/verify-yajilin.ts dataset/private/yajilin.json
```

See the [Yajilin benchmark notes](docs/YAJILIN_BENCHMARK.md) for the full
unique-solution benchmark, timing percentiles and independent checks. The
optional Python audit only selects test URLs. Browser deductions use the
clues and replayable rule proofs alone.

Useful options:

```text
--dataset <path>       Repeatable manifest path
--ids <a,b,c>          Repeatable puzzle-ID filter
--max-steps <n>        Default: 2000
--timeout-ms <n>       Per-puzzle timeout, default: 60000
--telemetry <level>    off | summary, default: summary
--format <mode>        text | tsv | both | json, default: both
--out-dir <path>       Default: benchmark-results
```

The default `both` mode prints and saves `summary.txt`, then writes
`puzzles.tsv`, `rule-attempts.tsv`, and `strong-inference.tsv`. These long-form
tables are intended for spreadsheets, pivot tables, and scripts. With
`--telemetry off`, only `puzzles.tsv` is generated. JSON is reserved for
complete debugging output and is written only when explicitly requested with
`--format json`.

Summary telemetry reports rule attempts, misses, durations, and supported
strong-inference work. Reports also list strong-inference rules whose detailed
telemetry interface has not been implemented, so empty Strong data is not
mistaken for a rule that never ran. Generated artifacts have no compatibility
guarantee.

## Solver Deep Links

Solver accepts canonical puzz.link-compatible payloads through the `p` query parameter:

```text
https://smilingwayne.github.io/puzzlekit-web/?p=slither/10/10/...
https://smilingwayne.github.io/puzzlekit-web/?p=mashu/14/8/...
https://smilingwayne.github.io/puzzlekit-web/?p=yajilin/b/5/5/2120t4111a
```

Deep links take a compact payload. Paste full URLs in **Open Puzzle**.
For Yajilin, use standard arrow clues. Regional Yajilin and the outside-only
variant have different rules and are unsupported.

## Architecture Snapshot

```text
src/
  app/        page composition and routing
  domain/     IR, parsers, exporters, plugins, rule engine, benchmark logic
  features/   board rendering, solver controls, history, stats, explanations
  test/       test setup helpers
dataset/
  public/     small committed dataset manifests
  private/    local-only manifests ignored by git
docs/
  content/    in-app MDX rule documentation
  techniques/ puzzle-specific technique notes
```

Puzzle families are registered as plugins. A plugin owns parsing, exporting, help/legend content, stats, and the ordered rule list used by the solver. The shared rule engine applies explicit diffs so every step can be replayed and reverted deterministically.

## Deployment

CI runs on pushes and pull requests targeting `main`:

```bash
pnpm lint
pnpm test:run
pnpm build
```

GitHub Pages deployment is triggered by pushing a `v*` tag. Vite copies the standalone userscript to `dist/puzzlekit.user.js`. The Pages workflow builds `dist/`, adds an SPA fallback, and publishes the result.

## Documentation

- `docs/PROJECT_GUIDE_EN.md`: compact project guide for AI agents and maintainers.
- `docs/MASYU_AGENT_BRIEF.md`: active low-token Masyu onboarding brief.
- `docs/techniques/slitherlink.md`: Slitherlink technique notes.
- `docs/techniques/masyu.md`: Masyu technique notes.
- [Yajilin technique notes](docs/techniques/yajilin.md) cover arrow counts, loop constraints, and branch inspection.
- `docs/legacy/`: older plans and research notes kept for reference only.

## Why This Project Exists

Most puzzle solvers emphasize the final solution. PuzzleKit Web is built around the solving trace: each step should be inspectable, explainable, and replayable. The long-term direction is a browser-native reasoning workbench for logic puzzles, with puzzle-family support growing incrementally through small, explicit rules.

## References

This repo is inspired by [Puzzlink_Assistance](https://github.com/LeavingLeaves/Puzzlink_Assistance), a browser plugin for puzz.link-style puzzles.

Slitherlink technique references include [How slitherlink should be solved](https://jonathanolson.net/slitherlink/).
