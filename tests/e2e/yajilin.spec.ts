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
