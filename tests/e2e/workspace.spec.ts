import { expect, test, type Page } from '@playwright/test'
const base = '/puzzlekit-web/'
const S = 'slither/10/10/q2111221ch6212b212611b61262cg1c6bb2121c2bcc621112bo'
const M = 'mashu/14/8/330000096960006ik00039a00010j0i0000220'
const click = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).click()
const shot = async (page: Page, name: string) => {
  if (process.env.PUZZLEKIT_SHOTS)
    await page.screenshot({
      path: process.env.PUZZLEKIT_SHOTS + '/' + name + '.png',
    })
}
const board = (page: Page) =>
  page
    .locator('.board-canvas')
    .evaluate((c: HTMLCanvasElement) => c.toDataURL())
test('manual auto-detection, original sources, export, fallback and obsolete routes', async ({
  page,
}) => {
  for (const path of ['editor', 'dataset']) {
    await page.goto(base + path)
    await expect(page.locator('.board-tools')).toContainText('18 × 10')
    await expect(page.locator('nav a')).toHaveText(['Solver', 'Techniques'])
  }
  await page.goto(base + '?p=broken')
  await expect(page.getByRole('alert')).toContainText('Invalid')
  await expect(page).toHaveTitle('PuzzleKit Web')
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute(
    'href',
    base + 'favicon.svg',
  )
  for (const [payload, size] of [
    [S, '10 × 10'],
    [M, '14 × 8'],
  ]) {
    await click(page, 'Open Puzzle')
    await page
      .getByLabel('Puzzle URL')
      .fill('https://pzprxs.vercel.app/p?' + payload)
    await click(page, 'Open')
    await expect(page.locator('.board-tools')).toContainText(size)
    await expect(page.getByRole('slider')).toHaveValue('0')
    await click(page, 'More')
    await click(page, 'Export')
    await expect(page.getByLabel('Exported puzzle')).toHaveValue(
      'https://puzz.link/p?' + payload,
    )
    await page.keyboard.press('Escape')
    await click(page, 'Next')
    await expect(page.getByRole('slider')).toHaveValue('1')
  }
})
test('deep link history survives studying a technique, Back and Solver navigation', async ({
  page,
}) => {
  await page.goto(base + '?p=' + encodeURIComponent(S))
  await page.reload()
  await expect(page.locator('.board-tools')).toContainText('10 × 10')
  await click(page, 'Solve')
  await expect(page.locator('.report')).toBeVisible({ timeout: 20000 })
  await click(page, 'First')
  await click(page, 'Next')
  const before = await board(page)
  const total = await page.getByRole('slider').getAttribute('max')
  for (const back of [true, false]) {
    await page.getByText('Learn this technique', { exact: false }).click()
    await expect(page.locator('article h1')).toBeVisible()
    if (back) await page.goBack()
    else await page.getByRole('link', { name: 'Solver', exact: true }).click()
    await expect(page.getByRole('slider')).toHaveValue('1')
    await expect(page.getByRole('slider')).toHaveAttribute('max', total!)
    await expect.poll(() => board(page)).toBe(before)
    await expect(page.locator('.timeline')).toContainText('Total steps')
  }
})
for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [390, 844],
]) {
  test('fits and scrolls independently at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto(base)
    const shell = page.locator('.board-scroll-shell')
    await expect(page.locator('canvas')).toBeVisible()
    const check = async () => {
      await expect
        .poll(() =>
          shell.evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth + 1 &&
              el.scrollHeight <= el.clientHeight + 1,
          ),
        )
        .toBe(true)
      await expect(page.locator('footer')).toBeInViewport({ ratio: 1 })
      expect(
        await page
          .locator('.solver')
          .evaluate(
            (el) =>
              el.scrollWidth <= el.clientWidth &&
              el.scrollHeight <= el.clientHeight,
          ),
      ).toBe(true)
    }
    await check()
    await shot(page, 'initial-' + width)
    for (let i = 0; i < 4; i++) await click(page, 'Zoom in')
    await shell.evaluate((el) => el.scrollTo(80, 80))
    expect(
      await shell.evaluate((el) => el.scrollLeft + el.scrollTop),
    ).toBeGreaterThan(0)
    await click(page, 'Fit')
    await click(page, 'Charts')
    await check()
    await expect(page.getByText('Cumulative Solve Time')).toHaveCount(1)
    await click(page, 'Charts')
    await click(page, 'Next')
    await expect(page.getByRole('slider')).toHaveValue('1')
    await check()
    await shot(page, 'step-' + width)
  })
}
test('real solve, stop, resume, inspect a contradiction and restore mainline', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(base)
  await click(page, 'Solve')
  await click(page, 'Stop')
  await expect(page.locator('.speed')).toContainText('Stopped')
  await click(page, 'Solve')
  await expect(page.locator('.report')).toContainText('Solved', {
    timeout: 25000,
  })
  const history = page.locator('.history')
  await history
    .locator('button')
    .filter({ has: page.locator('[aria-label="Branches"]') })
    .first()
    .click()
  const before = await board(page)
  const p = await page.getByRole('slider').inputValue()
  await shot(page, 'mainline')
  await click(page, 'Inspect branches')
  await expect(page.locator('canvas')).toHaveCount(1)
  const select = page.getByLabel('Inference branch')
  const option = select
    .locator('option')
    .filter({ hasText: 'contradiction' })
    .first()
  await select.selectOption((await option.getAttribute('value')) as string)
  await click(page, 'Play')
  await expect(page.getByRole('slider')).toHaveValue('1', { timeout: 4000 })
  await click(page, 'Pause')
  await click(page, 'Latest')
  await expect(page.getByRole('alert')).toContainText('Contradiction')
  await shot(page, 'contradiction')
  await click(page, 'Zoom in')
  await click(page, 'Back to step ' + p)
  await expect.poll(() => board(page)).toBe(before)
  await shot(page, 'returned')
  await click(page, 'Charts')
  const paths = await page
    .locator('.trace-line-chart path')
    .evaluateAll((nodes) => nodes.map((el) => el.getAttribute('d')))
  expect(paths).toHaveLength(6)
  await click(page, 'Zoom in')
  const shell = page.locator('.board-scroll-shell')
  await shell.evaluate((el) => (el.scrollTop = 42))
  await expect.poll(() => shell.evaluate((el) => el.scrollTop)).toBe(42)
  const zoom = await page.locator('.zoom output').innerText()
  await click(page, 'Inspect branches')
  await click(page, 'Show Slitherlink display options')
  await page.getByLabel('Show Highlights').uncheck()
  await click(page, 'Close Slitherlink display options')
  await click(page, 'Latest')
  await page.keyboard.press('Escape')
  await expect(page.locator('.zoom output')).toHaveText(zoom)
  await expect.poll(() => shell.evaluate((el) => el.scrollTop)).toBe(42)
  await click(page, 'Show Slitherlink display options')
  await expect(page.getByLabel('Show Highlights')).toBeChecked()
  await click(page, 'Close Slitherlink display options')
  await expect(page.getByRole('slider')).toHaveValue(p)
  await click(page, 'Previous')
  expect(
    await page
      .locator('.trace-line-chart path')
      .evaluateAll((nodes) => nodes.map((el) => el.getAttribute('d'))),
  ).toEqual(paths)
  await click(page, 'Latest')
  await expect(page.locator('.report')).toContainText('Solved')
})
test('Masyu solves and replays tile-only changes with both coverage series', async ({
  page,
}) => {
  await page.goto(base)
  await click(page, 'Open Puzzle')
  await click(page, 'Masyu')
  await click(page, 'Solve')
  await expect(page.locator('.report')).toBeVisible({ timeout: 25000 })
  await click(page, 'Charts')
  await expect(page.locator('.stats-chart-grid')).toContainText(
    'Line Decisions',
  )
  await expect(page.locator('.stats-chart-grid')).toContainText('Tile Colors')
  await page
    .locator('.history button')
    .filter({ hasText: /tile color/i })
    .first()
    .click()
  await expect(page.locator('.summary')).toHaveText(/^Changed · \d+ tiles?$/)
  await shot(page, 'masyu')
})
test('static technique examples share a compact header and allow manual comparison', async ({
  page,
}) => {
  await page.goto(base)
  const width = (await page.locator('.top').boundingBox())!.width
  for (const route of [
    'masyu/rules/white-pearl-rule',
    'yajilin/rules/yajilin-arrow',
    'slitherlink/rules/contiguous-three-run-boundaries',
  ]) {
    await page.goto(base + 'docs/' + route)
    await expect(page.locator('.rule-example canvas').first()).toBeVisible()
    expect((await page.locator('.top').boundingBox())!.width).toBe(width)
    await expect(page.getByText('Play deduction')).toHaveCount(0)
    await click(page, 'After')
    await expect(page.locator('figure[data-view=before]')).toHaveCount(0)
    await click(page, 'Before')
    await expect(page.locator('figure[data-view=before]').first()).toBeVisible()
  }
})
test('Stop interrupts a busy worker during step two and Next resumes from step one', async ({
  page,
}) => {
  // Hold the worker synchronously after a real first step. The UI must remain interactive.
  await page.route(/inference\.worker\.ts\?worker_file/, async (route) => {
    const response = await route.fetch()
    const body =
      (await response.text()) +
      `
 const processRequest=self.onmessage
 self.onmessage=e=>{
 if(e.data.index===2){
 console.log("Trial in progress")
 const until=performance.now()+10000
 while(performance.now()<until) {}
 }
 processRequest(e)
 }`
    await route.fulfill({ response, body })
  })
  await page.goto(base)
  const busy = page.waitForEvent('console', {
    predicate: (msg) => msg.text() === 'Trial in progress',
    timeout: 12000,
  })
  await click(page, 'Solve')
  await busy
  await page
    .getByRole('button', { name: 'Stop', exact: true })
    .click({ timeout: 2000 })
  await expect(page.getByRole('slider')).toHaveValue('1')
  await page.unrouteAll()
  await click(page, 'Next')
  await expect(page.getByRole('slider')).toHaveValue('2')
})
test('leaving Solver cancels Play and returning stays paused', async ({
  page,
}) => {
  await page.goto(base)
  await click(page, 'Play')
  await expect(page.getByRole('slider')).toHaveValue('1')
  await page.getByRole('link', { name: 'Techniques' }).click()
  await page.getByRole('link', { name: 'Solver', exact: true }).click()
  await expect(page.locator('.speed')).toContainText('Paused')
  await expect(page.getByRole('slider')).toHaveValue('1')
  await expect.poll(() => page.workers().length).toBe(0)
})

test('compact board controls, readable stats and responsive plots', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(base)
  await expect(page.locator('.zoom')).toBeVisible()
  expect((await page.locator('.top').boundingBox())!.height).toBeLessThan(50)
  await page.getByLabel('Playback speed').selectOption('8')
  await click(page, 'Show puzzle stats')
  const tooltip = page.getByRole('tooltip')
  const trigger = (await page.getByLabel('Show puzzle stats').boundingBox())!
  expect((await tooltip.boundingBox())!.y).toBeCloseTo(
    trigger.y + trigger.height,
    0,
  )
  const row = tooltip.locator('.puzzle-stats-row').first()
  const count = (await row.locator('span').last().boundingBox())!
  expect((await row.locator('small').boundingBox())!.x).toBeGreaterThan(
    count.x + count.width + 8,
  )
  await shot(page, 'stats')
  await page.keyboard.press('Escape')
  await expect(tooltip).toBeHidden()
  await click(page, 'Charts')
  await click(page, 'Solve')
  await expect(page.locator('.report')).toBeVisible({ timeout: 30000 })
  const plot = page.locator('.trace-line-chart').first()
  await expect
    .poll(
      async () =>
        (await plot.locator('path').first().boundingBox())!.width /
        (await plot.boundingBox())!.width,
    )
    .toBeGreaterThan(0.8)
  await shot(page, 'charts')
})
test('scrolls the techniques index and opens an article at the top', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto(base + 'docs')
  const main = page.locator('.docs-workspace')
  await page.mouse.move(160, 450)
  await page.mouse.wheel(0, 800)
  await expect
    .poll(() => main.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
  await page.locator('.docs-rule-list a').last().click()
  await expect(page.locator('article h1')).toBeInViewport()
  await page.mouse.wheel(0, 600)
  await expect
    .poll(() => main.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(0)
})
