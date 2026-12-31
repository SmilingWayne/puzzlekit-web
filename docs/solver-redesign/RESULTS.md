# Solver redesign verification

## Scope and implementation

Work began on `dev` at `43b3cc2`. The untracked handoff directory was already present. The implementation and this evidence remain in the working tree. No commit, tag, push, deployment, dependency change or API service was introduced. The two public manifests and other repositories were left untouched. Generated benchmark tables were kept outside the repository.

| Phase | Result and entry points |
| --- | --- |
| P0 | Captured both CLI baselines, checked the rule lists and identified obsolete truncation, modal and chunk-size assertions. The production plugin order and inference budgets are unchanged. |
| P1 | `features/solver/replay.ts` owns record navigation and append validation. Checkpoints every 50 steps accelerate seeking. `domain/rules/engine.ts` removes an empty sparse cell when undoing its first color assignment. |
| P2 | `features/solver/execution.ts` serializes actions. `inference.worker.ts` retains one working board per run. Only a complete step from the active run at the expected frontier can commit. Termination cancels pending computation. Completion and run outcomes are independent. |
| P3 | `App.tsx`, `WorkspacePage.tsx`, `PuzzleTools.tsx`, `Player.tsx`, Canvas, Inspector and charts implement the two-route app. The old Editor and Dataset components and their dedicated state are removed. |
| P4 | `BranchInspector.tsx` reconstructs a read-only trial from its base, then initial diffs and trace. Branch controls use the same player and canvas. The main record remains paused. |
| P5 | `ruleDocRegistry.tsx` keeps a production inventory and a separate published list. Three Masyu probe rules share one contradiction lesson. Existing MDX and manual comparisons remain available. No static simulation was added for strong inference. |
| P6 | `public/puzzlekit.user.js` v1.0.0 ships through Vite's public directory. The existing tag workflow is unchanged. |
| P7 | Updated README, project guide, Masyu brief and rule documentation workflow. Completed the checks below. |

## Configuration

Solve has a 60,000 ms wall-clock deadline per attempt. Play defaults to 1× and waits 1,700 ms between steps at normal speed. The other speeds are 0.5×, 2×, 4× and 8×. Branch evidence is marked in history without automatically pausing. The timeline represents generated steps only. Rule Usage covers steps 1 through the cursor. The narrow layout starts at 800 CSS pixels. Fit uses the available board area. Dragging, touch scrolling and scrollbars support panning. Coordinates in cell labels start at one. Vertex and tile pairs use the board's zero-based coordinates.

## Checks

Tests used Node 20.20.2 from a temporary tool directory, pnpm 10.33.0, Vitest 4.1.6 and Playwright Chromium 148.0.7778.96. The initial CLI baseline ran under the installed Node 24.13.1. The separate comparison of normalized boards ran both revisions under Node 20.20.2.

| Command | Result |
| --- | --- |
| Focused Vitest command below | 42 files, 473 passed |
| `pnpm test:run` | 57 files, 530 passed |
| `pnpm lint` | Passed |
| `pnpm build` | TypeScript and Vite passed. The main chunk exceeds Vite's 500 kB advisory threshold. Browserslist also reports stale compatibility data. |
| `pnpm test:e2e` with the built launcher and screenshot directory | 21 passed |
| `git diff 43b3cc2 -- dataset/public` and `git diff --check` | Both empty |
| `git status --short` | Reviewed modified, removed and untracked paths. No staged files. |

```sh
pnpm test:run src/domain/rules/engine.test.ts src/domain/rules/masyu/tests src/domain/rules/slither src/domain/parsers src/domain/deepLink src/features/solver src/features/board src/features/explanation src/app src/features/docs
PUZZLEKIT_SHOTS=docs/solver-redesign/screenshots PUZZLEKIT_SCRIPT=dist/puzzlekit.user.js pnpm test:e2e
```

Early checks exposed empty cell keys on reverse replay at step 50, a misspelled browser title, an incomplete Masyu fixture migration and lint errors. These were corrected before the final runs.

## Acceptance evidence

The fixture names follow [ACCEPTANCE.md](ACCEPTANCE.md). Paths below are relative to the repository. The observed S and M traces had 209 and 101 steps. The tests locate evidence from the trace instead of requiring a particular step number.

| ID | Verification and result |
| --- | --- |
| U01 | Playwright visited both retired routes, verified the two navigation links and usable default board. Chrome opened `https://puzz.link/p?slither` and `https://puzz.link/p?mashu` in Edit mode. Source search found no retired imports or controls. |
| U02 | Workspace tests loaded both samples. Playwright opened S10 and M14 through pzprxs and checked dimensions, step zero and an exact re-export. |
| U03 | Workspace test preserved the same store object after cancel and malformed input at step 20. AppDeepLink and domain tests cover invalid, duplicate, noncanonical and oversized payloads. |
| U04 | Penpa tests exercised automatic detection for both genres. The export menu offers puzz.link, pzplus, pzprxs and JSON. Browser solving uses local plugins without manifest requests. |
| U05 | `domain/benchmark/publicDatasets.test.ts` parsed 56 unique items per manifest. Git confirms byte-identical public files. |
| U06 | A reloaded S10 deep link was solved, rewound and reviewed. Browser Back and the Solver link preserved the rendered canvas, cursor and terminal history under StrictMode. |
| R01 | `solverStore.test.ts` verified 21/100 and 1/100 with unchanged record and cache references. Execution tests retained real evidence and checkpoints. |
| R02 | `execution.test.ts` compared both boards against full rebuilds around 49, 50 and 51, at endpoints and across long jumps. A combined six-kind diff round trip restored the original IR. |
| R03 | Fake clocks and controlled worker responses verified Play at zero, no parallel request, pause on seek, history-first playback and frontier execution. |
| R04 | Terminal replay and speed tests retained step timings, stats, terminal report and worker call counts. |
| R05 | A controlled board accepted 1,005 distinct edge changes. After rewind, Solve requested 1,006 from the latest board. Both real samples ran through the worker in Chromium. |
| R06 | Real solved and stalled boards showed inline results. The no-hit scan adds no step. Stalled reasons remain available. |
| R07 | Playwright held the worker synchronously for up to 10 seconds on step two. Stop completed within the 2-second click deadline and preserved step one. Next reached two. Controlled late replies were ignored. |
| R08 | Fake timers and worker errors verified timeout, retry, retained committed history and cleared busy state. Single-rule budgets remain internal. |
| R09 | A delayed response after loading M was discarded. Leaving Solver during Play terminated the worker and returned paused. |
| V01 | Playwright checked 1440×900, 1280×720, 1024×768 and 390×844, scroll extents, Fit, zoom, panning, charts and footer visibility. |
| V02 | Selected history, timeline and explanation followed the board. Native buttons, links, select and range controls provide keyboard access. Long explanations scroll separately. |
| V03 | `sectors.test.ts` checked six masks, labels, strokes, dashes and arc counts. The shared renderer adds a separate highlight outline. Cut parity tests retained boundary highlights without tile fills. The M screenshot shows a tile-only step. |
| V04 | Tests checked both coverage profiles, two cumulative time series, unchanged future paths on rewind, the current pointer and the prefix usage table. |
| B01 | S exposed Inspect branches through recorded evidence. Chromium confirmed one canvas and one player. |
| B02 | Fixture tests verified base, initial changes and trial changes. S displayed the recorded loop contradiction at stage 8. Branch selection reset the local cursor. |
| B03 | Masyu fixtures covered a trial, forced conclusion with no trials, shared consequence and an inconclusive budget-limited branch. A rule without a lesson still showed its reasoning. |
| B04 | Both Back and Escape restored the mainline. Tests compared store identity, canvas, chart paths, zoom, scroll offset and display preferences. |
| T01 | Registry tests verified shared destinations, legacy paths and absent lessons. Docs routing fell back to the correct family and hid internal status. |
| T02 | Both specified articles rendered their cases. Before / After remained manual under fake timers. |
| T03 | S10 navigation preserved the selected deduction. Mainline and branch Play both ran in browser tests. |
| L01–L04 | See the installation and external checks below. Production delivery remains pending authorization. |
| G01–G03 | See command results, benchmark comparison, documentation and screenshots. |

## CLI comparison

```sh
pnpm benchmark:solve --dataset dataset/public/slitherlink.example.json --ids slitherlink-10x10-0001
pnpm benchmark:solve --dataset dataset/public/masyu.json --ids masyu-25x25-0001
```

Runs used an additional temporary `--out-dir`. Baseline and final status, step count, decided ratio and telemetry counts agreed. For each puzzle, a separate direct run against the archived baseline and working tree yielded the same SHA-256 of the normalized final board.

| ID | Outcome before and after | Attempts / hits / misses | Board SHA-256 |
| --- | --- | --- | --- |
| slitherlink-10x10-0001 | Solved, 60 steps, 0 unknown | 433 / 60 / 373 | `a2a4012dc7922b650cc5501e93de03b0ccba054cc1c39ab9b5c9100786aa33cc` |
| masyu-25x25-0001 | Solved, 410 steps, 0 unknown | 3569 / 410 / 3159 | `e2c66fdb837a0c24d80931e439d56a39b4bf3cc0537af875115652fbd561aeb8` |

Both runs retained all 32 puzzle fields, 16 rule-attempt fields and 19 strong-inference fields. Masyu recorded 217 probes, 2,009 trial steps and zero strong timeouts. Slitherlink still reports no detailed strong telemetry. Elapsed times varied with environment and load. On Slitherlink, `--max-steps 1` produced step-capped and `--timeout-ms 1` produced time-capped.

## Launcher verification

- **L01** Six local URL fixtures produced exactly one link each. Each clicked link opened a new tab, retained the source and carried just one encoded puzzle parameter. Re-export matched the input.
- **L02** The negative cases covered lookalike domains, unsupported sites, list pages, variants and damaged data. The script has no network calls, solver code or host-board access.
- **L03** The source, built file and HTTP response from Vite preview matched byte for byte. The final production preview also solved S in 209 steps with 388 decided edges. The metadata and More menu point to the stable installation path. The built file was installed in Violentmonkey 2.50.0 in a disposable Chromium 148.0.7778.96 profile.
- **L04** Real host pages were exercised with browser automation and the installed manager. The script generated the production URL. A test interception redirected only that destination to local Vite preview, where each re-export matched. No user browser profile was modified.

| Real entry, followed by S10 or M14 | Final source | Result |
| --- | --- | --- |
| `https://puzz.link/p?` | HTTP 200, unchanged | Both passed |
| `https://pzplus.tck.mn/p.html?` | HTTP 200, unchanged | Both passed |
| `http://pzv.jp/p.html?` | HTTP 200, unchanged | Both passed in Chromium 148 |

A separate Chrome 159.0.8154.113 run blocked pzv HTTP with `ERR_BLOCKED_BY_CLIENT`. Direct HTTPS produced `ERR_CERT_COMMON_NAME_INVALID`. No certificate exceptions were used. Availability of that host depends on browser and site configuration.

**After an authorized release** check the public installation URL, MIME type and metadata, manager update detection, Pages SPA fallback, and fresh-tab navigation against the deployed app. No production installation or upgrade was tested.

## Screenshots

[Desktop](screenshots/initial-1440.png) · [1280 × 720](screenshots/initial-1280.png) · [1024 × 768](screenshots/initial-1024.png) · [Narrow](screenshots/step-390.png) · [Mainline](screenshots/mainline.png) · [Contradiction](screenshots/contradiction.png) · [Return](screenshots/returned.png) · [Masyu charts](screenshots/masyu.png)
