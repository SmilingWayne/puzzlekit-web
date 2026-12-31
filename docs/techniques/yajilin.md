# Yajilin

Open **Solver → Open Puzzle → Yajilin** for the built-in example. The in-app
[rule overview](../content/yajilin/overview.mdx) and seven technique pages
are available under `/docs/yajilin`. Each history entry links to its lesson.
Use **Before** and **After** to compare the examples for a direct rule.
For a strong inference step, use **Inspect branches** in Solver.

## Rules and notation

A numbered arrow counts black cells all the way to the border in its
direction, including cells beyond other clues. Gray clues occupy space
but never count as black. A question mark gives no count. Black cells may
touch diagonally but cannot share a side.

Draw one loop through every remaining cell. Lines join neighboring centers
horizontally or vertically. Each visited cell uses exactly two lines. A dot
marks a white cell waiting for its route. A cross excludes a connection.

PuzzleKit accepts standard `yajilin` and `yajirin` payloads. The optional
`b` display flag survives a URL round trip. The outside-only variant and
Regional Yajilin use different constraints. Exporting a URL preserves the
clues. Use normalized JSON to inspect the current decisions.

## A deduction to replay

Paste [this 5 × 5 puzzle](https://puzz.link/p?yajilin/b/5/5/2120t4111a)
into **Open Puzzle**. It is also `yajilin-5x5-2510` in the
[public manifest](../../dataset/public/yajilin.json). Coordinates below
start at 1 in the top left.

1. The down arrow at R1C2 reads zero. Mark all four cells below it white.
2. The right arrow at R5C3 reads one. R5C4 is another clue, so R5C5 has to
   be black. Its neighbor R4C5 must be white. A turn through R4C5 is now
   the only way to visit it.
3. Continue to **Yajilin Strong Inference**. The up arrow at R5C4 needs one
   black cell in the pair R2C4 and R3C4. The other cells it sees are white.
   Select **Inspect branches** and try the assumption that R2C4 is white.
4. The arrow now forces R3C4 black. This blocks two routes. R3C3 must be
   white beside the new black cell and its left exit is crossed out, so it
   needs both vertical lines. R4C4 already has a line to the right, a
   clue below and the new black cell above. It must connect left to R4C3.
5. R4C3 would then have lines from above, left and right. Three lines
   would branch. The assumption fails, so mark **R2C4 black**. Choose
   **Back to step** to return to the main history.

## Direct deductions

The solver restarts at the first rule after each step. A step may collect
several decisions from the same observation.

| Rule                                                      | Reason and result                                                                                                                                                                                                      |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Blocked Cells](../content/yajilin/rules/blocked.mdx)     | Cross out every remaining connection to a clue or black cell.                                                                                                                                                          |
| [Black Neighbors](../content/yajilin/rules/adjacency.mdx) | Mark the undecided side neighbors of black cells white.                                                                                                                                                                |
| [Arrow Counts](../content/yajilin/rules/arrow.mdx)        | Subtract shared counts and use the space available for black cells to decide colors or exclude lines.                                                                                                                  |
| [Loop Degree](../content/yajilin/rules/degree.mdx)        | Mark line endpoints white. Complete two exits, exclude surplus exits or shade impossible cells. If an undecided cell has exactly two exits, their neighbors are white whether the cell turns black or uses both exits. |
| [Single Loop](../content/yajilin/rules/loop.mdx)          | Exclude a connection between the ends of a path if closing it would leave any white cell off the loop.                                                                                                                 |
| [Crossing Parity](../content/yajilin/rules/parity.mdx)    | Every boundary between two groups of cells has an even number of crossings. Decide the last unknown crossing.                                                                                                          |

### Counting a stretch

Two arrows pointing the same way on one row or column count the same cells
beyond the second arrow. Subtract the second number from the first to isolate
the cells between them. Subtract known black cells in the stretch. If the
remainder is zero, mark all undecided cells there white.

Otherwise, divide undecided cells into consecutive runs. A run of length
`n` holds at most `ceil(n / 2)` black cells. If the remaining count equals the
sum of those maxima, every run must reach its maximum. An odd run alternates,
starting and ending black. In an even run, split the cells into consecutive
pairs. Each pair needs one black cell, so no line can join its two cells.

For example, suppose a stretch needs three black cells and has two runs
of lengths three and two. The first run must be black, white, black. The
second must contain one black cell, but either position could hold it.
Cross out the link inside that pair.

### Seeing a boundary

A boundary can bend. The solver follows decided connections between the
spaces on either side of the unknown segment, treating the entire exterior
as one space. Passing a drawn line switches between inside and outside.
Passing a cross preserves the side. If the known route switches sides an
odd number of times, the remaining segment must be a line. Otherwise it
must be crossed out. The highlighted route shows which crossings to count.

## Bounded inference and verification

[Yajilin Strong Inference](../content/yajilin/rules/strong.mdx) first
compares black with white or line with cross. One contradiction forces the
opposite choice. Otherwise the solver keeps only new decisions shared by
both trials. If these tests make no progress it can compare all placements
for an arrow stretch with 2 to 12 undecided cells. It uses this comparison
only for complete sets of 2 to 8 placements that satisfy the count and
spacing rules. It drops contradictory branches and keeps decisions common
to every remaining branch.

To see a shared conclusion, solve
[this 16 × 6 puzzle](https://puzz.link/p?yajilin/b/16/6/41n20c43e0.g11d43j21d42l42e0.f42o)
and inspect the five placements for R3C7. Three lead to contradictions.
The two surviving trials put their black cells in different places but
both mark R5C9 white. Choose **Jump to a shared decision** in each surviving
branch to see when R5C9 becomes white.

Each trial uses up to 64 direct steps. Trials never start extra trials. A
branch that reaches its limit remains in the comparison. The solver also
bounds the number of candidates it tries per step. A stalled position can
still have a solution.

The main timeline stores cell fills and line decisions as explicit diffs.
Each branch starts from the same board with its own assumptions. Trial moves
stay local. **Charts** tracks ordinary cell colors and line decisions
separately. A filled-in chart alone cannot certify a solution. The completion
check counts black cells along the original full arrows, checks shading and
degree constraints, and walks the drawn lines to ensure one connected loop.

See [benchmark notes](../YAJILIN_BENCHMARK.md) for solve rates and timings.
