import { expect, test } from '@playwright/test'

test('Yajilin solves in the worker and replays its decisions and branch evidence', async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  const board = page.getByLabel('Yajilin solver canvas')
  const pixels = () => board.evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const charts = page.locator('.stats-chart-grid')
  await page.goto('/puzzlekit-web/')
  await click('Open Puzzle')
  await click('Yajilin')
  await expect(board).toBeVisible()
  await click('Charts')
  await expect(charts).toContainText('Cell Decisions 0.0%')
  await expect(charts).toContainText('Line Decisions 0.0%')
  await click('Solve')
  await expect(page.locator('.report')).toContainText('Solved', {
    timeout: 20000,
  })
  await expect(charts).toContainText('Cell Decisions 100.0%')
  await expect(charts).toContainText('Line Decisions 100.0%')
  const solved = await pixels()
  await click('First')
  await expect(charts).toContainText('Cell Decisions 0.0%')
  expect(await pixels()).not.toBe(solved)
  await click('Latest')
  await expect.poll(pixels).toBe(solved)

  await page
    .locator('.history button')
    .filter({ has: page.getByLabel('Branches') })
    .first()
    .click()
  const pointer = await page.getByRole('slider').inputValue()
  await click('Inspect branches')
  await expect(page.getByLabel('Inference branch')).toBeVisible()
  const jumps = page.getByLabel('Shared decisions')
  if (await jumps.count()) {
    await expect(page.getByText(/All surviving branches/)).toBeVisible()
    await jumps.selectOption({ index: 1 })
    const label = await jumps.locator('option:checked').innerText()
    await expect(page.getByRole('slider')).toHaveValue(label.split('Stage ')[1])
  } else {
    await click('Next')
    await expect(
      page.getByRole('heading', { name: 'Assumption' }),
    ).toBeVisible()
    await click('Latest')
    await expect(page.getByRole('alert')).toContainText('Contradiction')
  }
  await click('Back to step ' + pointer)
  await expect(page.getByRole('slider')).toHaveValue(pointer)
  await expect(
    page.getByRole('button', { name: 'Inspect branches' }),
  ).toBeVisible()
})

test('Yajilin long strips scroll, zoom and replay beyond the first thousand steps', async ({
  page,
}) => {
  const payload = 'yajilin/2/1000/' + 'z'.repeat(76) + 'x'
  await page.goto('/puzzlekit-web/?p=' + encodeURIComponent(payload))
  const board = page.getByLabel('Yajilin solver canvas')
  const shell = page.getByLabel('Board scroll area')
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  await expect(board).toBeVisible()
  await expect(page.locator('.zoom output')).toHaveText('60%')
  await click('Zoom in')
  await shell.evaluate((el) => (el.scrollTop = el.scrollHeight))
  await expect
    .poll(() => board.evaluate((el: HTMLCanvasElement) => el.offsetTop))
    .toBeGreaterThan(30000)
  expect(
    await board.evaluate((el: HTMLCanvasElement) => el.height),
  ).toBeLessThanOrEqual(8192)
  await click('Solve')
  await expect(page.locator('.report')).toContainText('Solved', {
    timeout: 50000,
  })
  const latest = await page.getByRole('slider').inputValue()
  expect(Number(latest)).toBeGreaterThan(1000)
  const pixels = () => board.evaluate((el: HTMLCanvasElement) => el.toDataURL())
  const solved = await pixels()
  await click('First')
  await expect(page.getByRole('slider')).toHaveValue('0')
  expect(await pixels()).not.toBe(solved)
  await click('Latest')
  await expect(page.getByRole('slider')).toHaveValue(latest)
  await expect.poll(pixels).toBe(solved)
  await click('Fit')
  await expect
    .poll(() => shell.evaluate((el) => el.scrollHeight - el.clientHeight))
    .toBe(0)
})

test('Yajilin evidence returns to the same parent trial before returning to the mainline', async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole('button', { name, exact: true }).click()
  const board = page.getByLabel('Yajilin solver canvas')
  const pixels = () => board.evaluate((c: HTMLCanvasElement) => c.toDataURL())
  const slider = page.getByRole('slider')
  const branches = page.getByLabel('Inference branch')
  await page.goto('/puzzlekit-web/?p=yajilin/10/10/c2322d22a22t2211b11zf12p11m')
  await expect(board).toBeVisible()
  await click('Solve')
  await expect(page.locator('.report')).toBeVisible({ timeout: 20000 })
  await page.getByTitle('Branches with trial evidence').first().click()
  const mainStep = await slider.inputValue()
  await click('Inspect branches')
  const option = branches.locator('option').filter({ hasText: '⑂+' }).first()
  const trial = (await option.getAttribute('value'))!
  await branches.selectOption(trial)
  await page.locator('.history').getByLabel('Branches').first().click()
  const stage = await slider.inputValue()
  await click('Zoom in')
  await click('Zoom in')
  const shell = page.getByLabel('Board scroll area')
  await shell.evaluate((el) => {
    el.scrollTop = 42
  })
  await expect.poll(() => shell.evaluate((el) => el.scrollTop)).toBe(42)
  const before = await pixels()
  await click('Inspect evidence')
  await expect(slider).toHaveValue('0')
  await expect(
    page.getByText('The trial board before stage ' + stage + '.'),
  ).toBeVisible()
  await click('Latest')
  await expect(
    page.getByRole('button', { name: 'Inspect evidence' }),
  ).toHaveCount(0)
  await click('Zoom out')
  await click('Back to stage ' + stage)
  await expect.poll(() => shell.evaluate((el) => el.scrollTop)).toBe(42)
  await expect(branches).toHaveValue(trial)
  await expect(slider).toHaveValue(stage)
  await expect.poll(pixels).toBe(before)
  await click('Inspect evidence')
  await page.keyboard.press('Escape')
  await expect(slider).toHaveValue(stage)
  await click('Back to step ' + mainStep)
  await expect(slider).toHaveValue(mainStep)
  await expect(branches).toHaveCount(0)
})
