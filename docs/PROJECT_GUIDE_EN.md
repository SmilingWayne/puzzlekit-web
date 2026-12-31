# PuzzleKit Web Project Guide

This guide is the compact maintainer and AI-agent reference for PuzzleKit Web. The README explains the project at a public level; this file records the working architecture, repo contracts, and current capability boundaries.

## 1. Project Intent

PuzzleKit Web is a frontend-first, rule-based logic puzzle solver. It values reasoning quality over maximum solve rate.

Core principles:

- Prefer explicit deductions over black-box search.
- Keep every step replayable, inspectable, and explainable.
- Accept stable incomplete states when the current rules cannot continue.
- Grow solver strength through deterministic, human-readable rules plus bounded, explainable assumption rules.

## 2. Architecture Map

```text
src/
  app/              # routes, pages, and top-level layout
  domain/           # puzzle logic source of truth
    benchmark/      # dataset validation and benchmark runner
    difficulty/     # trace statistics and difficulty snapshots
    exporters/      # export adapters
    ir/             # PuzzleIR schemas, key helpers, normalize/clone
    parsers/        # puzz.link-compatible and Penpa+ adapters
    plugins/        # plugin contracts and registry
    rules/          # rule contracts, rule engine, puzzle-specific rules
  features/         # board rendering, solver controls, playback, stats, explanations
  test/             # test setup/runtime helpers
dataset/
  public/           # committed curated manifests
  private/          # local-only manifests, ignored by git
scripts/
  benchmark-solve.ts
docs/
  content/          # in-app MDX rule documentation
  techniques/       # puzzle-specific technique notes
  legacy/           # old plans and research notes
```

Boundary rule:

- UI renders and orchestrates.
- Domain code owns parsing, IR, rules, replay semantics, completion analysis, and exports.
- The browser routes are Solver and Techniques. The CLI alone reads benchmark manifests.
- Puzzle-family behavior enters through `PuzzlePlugin`, puzzle-specific domain modules, or explicit renderer branches.

## 3. Core Data Flow

1. The parser creates a normalized `PuzzleIR`.
2. Solver store loads the initial IR and resets replay state.
3. The plugin supplies an ordered rule list.
4. The rule engine returns one `RuleApplication` at a time.
5. Each step stores rule metadata, explanation text, highlights, and explicit diffs.
6. Replay applies or reverts diffs, with checkpoints for large timeline jumps.
7. Board, stats, and explanation panels render the active replay state.

This contract is central: solver output must remain deterministic, replay-safe, and explainable.

Bounded inference steps may also store structured branch details: the base
puzzle, initial branch diffs, trial trace, contradiction focus, and formal
conclusion. The shared Branch Inspector replays these details for Slitherlink,
Masyu and Yajilin without changing solver behavior.

### Session boundaries

- `App.tsx` consumes a deep link once per browser history entry. PuzzleTools
  keeps tentative input local until a parser succeeds.
- `solverStore.ts` owns the initial IR, append-only steps, terminal report,
  highlights and stats. `replay.ts` applies or reverses diffs and resumes
  longer jumps from 50-step checkpoints. Keep the sparse cell map sparse
  when reversing a first fill. Preserve dense Masyu tiles.
- `execution.ts` serializes Next, Play and Solve. At the frontier a dedicated
  module worker owns the evolving board for one run and sends back one
  complete step per request. The main thread commits its diffs only while
  the run and expected history still match. Cancellation terminates the worker.
  A Web Solve deadline is independent of benchmark and rule budgets.
- `BranchInspector.tsx` reconstructs stages from the pre-deduction board,
  initial changes and recorded trials. The shared player reads this local
  cursor while the main trace stays paused.
- `ruleDocRegistry.tsx` separates internal rule coverage from public articles
  and aliases. Missing lessons have no Learn action.
- `public/puzzlekit.user.js` is standalone. Bump its own version when
  publishing changes. Verify the served script, metadata and new-tab link
  under the Pages base path.

## 4. Plugin Contract

Puzzle families are registered in `src/domain/plugins/registry.ts`.

Each `PuzzlePlugin` may provide:

- `parse(input)` for supported URLs or strings.
- `encode(puzzle)` for supported exports.
- `getRules()` for the ordered solver rule list.
- `help` for the puzzle rules popout.
- `legend` for board legend examples.
- `getStats(puzzle)` for compact board-title stats.
- `liveStats` for puzzle-specific inference coverage series shown in the optional Charts view.
- `displayOptions` for puzzle-specific board toggles.

Current families:

- **Slitherlink**: parser, Penpa+ import, renderer, rules, stats, completion analysis, puzz.link export, datasets, and benchmark flow are implemented.
- **Masyu**: puzz.link-compatible import/export, Penpa+ import, renderer, stats, help/legend, replay plumbing, completion analysis, deterministic rules, tile-color topology, and bounded strong inference are implemented. Solver strength is still evolving.
- **Yajilin**: standard puzz.link arrow clues, center-to-center lines, cell shading, single-loop checks, and bounded inference. See [techniques](techniques/yajilin.md) and [benchmark notes](YAJILIN_BENCHMARK.md).
- **Nonogram**: planned plugin stub only.

## 5. IR And Diff Conventions

`PuzzleIR` is the shared state between parser, solver, rules, board rendering, exporters, and datasets.

Important state buckets:

- `cells`: clues and cell-local state. For Yajilin, each arrow occupies a clue cell. Ordinary cells acquire a `black` or `white` fill when decided.
- `edges`: Slitherlink-style vertex-to-vertex grid-edge decisions.
- `lines`: center-to-center line decisions in Masyu and Yajilin.
- `sectors`: Slitherlink corner-sector constraints.
- `tiles`: vertex-centered coloring units used by Masyu inside/outside reasoning.
- `vertices`: Slitherlink vertex candidate state.

`RuleDiff` is the replay contract. If a rule mutates a new IR bucket, update both:

- `src/domain/rules/engine.ts`
- `src/features/solver/solverStore.ts`

Forward and reverse replay behavior must stay aligned. Timeline replay must not diverge from direct rule execution.

## 6. Current Capability Snapshot

Implemented:

- Fixed-height Solver with history, branch evidence, on-demand charts, completion reasons and exports.
- Plugin-powered rules help, board legend, board display toggles, and compact puzzle stats.
- Curated Techniques articles, with stable rule deep links and read-only Canvas examples.
- Slitherlink puzz.link-compatible parse/encode, Penpa+ import, deterministic rules, branch-based inference, completion analysis, and public dataset example.
- Masyu puzz.link-compatible parse/encode, Penpa+ import, renderer, deterministic rules, completion analysis, tile-color propagation, candidate pruning, bridge reasoning, premature-loop prevention, and inspectable bounded strong inference.
- Yajilin URL import/export, renderer, cell and line coverage, rule articles, replayable inference and public benchmark examples.
- Public/private benchmark manifest workflow.
- GitHub Pages release workflow for tagged builds.

Partial or planned:

- The public dataset includes a categorized Masyu manifest.
- Penpa+ support is import-oriented; export completeness is not a current guarantee.
- Difficulty modeling is draft-level.
- Nonogram remains planned.

## 7. Benchmark And Dataset Flow

Benchmarks evaluate solver behavior across JSON dataset manifests. They are for solver-quality and rule-usage analysis, not unit-test correctness.

Data locations:

- `dataset/public/**/*.json` is committed and should stay small and curated.
- `dataset/private/**/*.json` is local-only and ignored by git.
- `benchmark-results/` is generated output and ignored by git.

Run:

```bash
pnpm benchmark:solve
```

The unified solver-analysis runner scans public/private manifests, runs each
puzzle once with the default plugin rule order, and writes timestamped analysis
artifacts under `benchmark-results/<dataset-id>/<YYYYMMDD-HHmmss>/`.

Default benchmark settings:

- `maxSteps = 2000`
- `timeoutMs = 60000`
- `ruleProfile = "default"`
- `telemetry = "summary"`

Targeted development runs can select explicit manifests and puzzle IDs:

```bash
pnpm benchmark:solve --dataset dataset/public/masyu.json --ids masyu-20x20-8268975,masyu-25x25-988309
```

CLI options:

- `--dataset <path>` is repeatable; without it, public/private manifests are scanned.
- `--ids <a,b,c>` is repeatable and filters selected manifests.
- `--max-steps <n>` and `--timeout-ms <n>` set per-puzzle limits.
- `--telemetry off | summary` controls observer collectors.
- `--masyu-probes` adds an opt-in `masyu-probes.jsonl` file for Masyu runs. Each record describes one candidate at one budget, including its assumption lines, outcome, and elapsed time. This flag works independently of summary telemetry.
- `--format text | tsv | both | json` controls generated artifacts; default
  `both` means text plus TSV and never includes JSON.
- `--out-dir <path>` changes the artifact output directory.

The default run prints and saves `summary.txt`, plus three long-form tables:
`puzzles.tsv` for one-row-per-puzzle outcomes, `rule-attempts.tsv` for per-rule
cost and hit behavior, and `strong-inference.tsv` for detailed Strong work.
When telemetry is off, only the puzzle table is generated. JSON retains the
complete schema-v2 report for urgent debugging and is written only by explicit
`--format json`.

Rule attempt telemetry includes misses and the final no-hit scan. Strong
inference telemetry includes explicit plugin-declared coverage, so unsupported
collection interfaces are distinguishable from a run that produced no Strong
events. Generated artifacts are development outputs with no compatibility
guarantee. Full replay steps and rule-step locations are intentionally omitted.

## 8. AI Agent Quick Start

Read in this order for broad context:

1. `src/domain/ir/types.ts`
2. `src/domain/rules/types.ts`
3. `src/domain/rules/engine.ts`
4. `src/domain/plugins/types.ts`
5. `src/domain/plugins/registry.ts`
6. `src/features/solver/solverStore.ts`
7. The relevant note in `docs/techniques/`

For targeted work:

- Slitherlink rules: start at `src/domain/rules/slither/rules.ts`.
- Masyu rules: start at `docs/MASYU_AGENT_BRIEF.md`, then inspect `src/domain/rules/masyu/rules.ts`.
- Rule documentation: follow `docs/RULE_DOCUMENTATION_AGENT_WORKFLOW.md`.
- Workspace UI work: inspect the relevant `src/features/*` component plus page tests.
- Yajilin rules: start at `src/domain/rules/yajilin/rules.ts`. Preserve the distinction between undecided cells and known white cells awaiting lines. Inner comparisons store their own branches in `TrialTraceStep.evidence`. Rebuild the parent trial immediately before the recorded stage when inspecting this evidence. The scratch values in `scout.ts` are only for candidate selection.
- Benchmark work: read `src/domain/benchmark/runner.ts` and `scripts/benchmark-solve.ts`.
- Historical Masyu plans: check `docs/legacy/` only when old design context is useful.

When editing:

- Keep changes domain-first and minimally scoped.
- Preserve deterministic replay semantics.
- Preserve explicit diffs and explainable rule messages.
- Add or adjust tests beside parser, IR, replay, or rule changes.
- Do not commit private datasets or generated benchmark reports.

## 9. Commands And Release Flow

Use Node.js 20 from `.nvmrc` and pnpm 10.33.0 from `package.json`.

```bash
pnpm install
pnpm dev
pnpm lint
pnpm test:run
pnpm build
pnpm benchmark:solve
pnpm test:e2e
```

CI runs linting, unit tests, and build on pushes and pull requests targeting `main`.

GitHub Pages deployment is triggered by pushing a `v*` tag. The deployment workflow builds `dist/`, copies `dist/index.html` to `dist/404.html` for SPA fallback, then publishes `dist/`.
