import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const S = 'slither/10/10/q2111221ch6212b212611b61262cg1c6bb2121c2bcc621112bo'
const M = 'mashu/14/8/330000096960006ik00039a00010j0i0000220'
const Y = 'yajilin/b/10/10/0.p31g23l21g33f42g42l13g12p0./'
const root = 'https://smilingwayne.github.io/puzzlekit-web/'
const script = readFileSync(
  process.env.PUZZLEKIT_SCRIPT ?? 'public/puzzlekit.user.js',
  'utf8',
)
const hosts = [
  'https://puzz.link/p?',
  'https://pzplus.tck.mn/p.html?',
  'http://pzv.jp/p.html?',
]
for (const host of hosts)
  for (const payload of [S, M, Y]) {
    test(host + payload, async ({ page, context, baseURL }) => {
      const url = host + payload + '&unrelated=123#progress'
      await page.route('**/*', (route) =>
        route.fulfill({
          contentType: 'text/html',
          body: '<main>Original board</main>',
        }),
      )
      await context.route(root + '**', (route) => {
        const target = new URL(route.request().url())
        return route.fulfill({
          status: 302,
          headers: { location: baseURL + target.pathname + target.search },
        })
      })
      await page.goto(url)
      await page.addScriptTag({ content: script })
      await page.addScriptTag({ content: script })
      const link = page.getByRole('link', { name: 'Open in PuzzleKit' })
      await expect(link).toHaveCount(1)
      await expect(link).toHaveAttribute(
        'href',
        root + '?p=' + encodeURIComponent(payload),
      )
      const [tab] = await Promise.all([
        context.waitForEvent('page'),
        link.click(),
      ])
      await expect(tab.locator('.board-tools')).toContainText(
        payload === M ? '14 × 8' : '10 × 10',
      )
      await tab.getByRole('button', { name: 'More' }).click()
      await tab.getByRole('button', { name: 'Export' }).click()
      await expect(tab.getByLabel('Exported puzzle')).toHaveValue(
        'https://puzz.link/p?' + payload,
      )
      expect(page.url()).toBe(url)
      await expect(page.locator('main')).toHaveText('Original board')
    })
  }
test('launches long Yajilin strips with three-digit arrow counts', async ({
  page,
}) => {
  const payload = 'yajilin/1000/2/-4100' + 'z'.repeat(76) + 'w'
  await page.route('**/*', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<main>Original</main>' }),
  )
  await page.goto(hosts[0] + payload)
  await page.addScriptTag({ content: script })
  await expect(
    page.getByRole('link', { name: 'Open in PuzzleKit' }),
  ).toHaveAttribute('href', root + '?p=' + encodeURIComponent(payload))
})
test('rejects other origins, pages, variants and damaged bodies', async ({
  page,
}) => {
  await page.route('**/*', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<main>Original</main>' }),
  )
  for (const url of [
    'https://puzz.link.example/p?' + S,
    'https://puzz.link/list.html?' + S,
    'https://pzprxs.vercel.app/p?' + S,
    ...[
      'v' + S,
      'slither/b/10/10/g',
      'sudoku/3/3/g',
      'slither/10/10/a',
      'slither/3/3/4',
      'mashu/14/8/a',
      M + 'a',
      M + '%',
      'yajilin/o/4/5/22202020p',
      'yajilin/4/5/22202020q',
      'yajilin/4/5/22202020hh',
      'yajilin/4/5/00s',
      'yajilin/4/5/60fs',
      'yajilin/1000/11/' + 'z'.repeat(423) + 'b',
      'yajilin/1001/2/' + 'z'.repeat(77),
      'mashu/101/3/' + '0'.repeat(101),
      Y.slice(0, -1),
    ].map((v) => hosts[0] + v),
  ]) {
    await page.goto(url)
    await page.addScriptTag({ content: script })
    await expect(page.locator('a')).toHaveCount(0)
  }
})
test('installation path serves userscript metadata and source', async ({
  page,
  request,
}) => {
  const response = await request.get('/puzzlekit-web/puzzlekit.user.js')
  expect(response.ok()).toBeTruthy()
  expect(await response.text()).toBe(script)
  expect(script.startsWith('// ==UserScript==')).toBe(true)
  expect(script).toMatch(/@version\s+1\.2\.0/)
  expect(script.match(/@match/g)).toHaveLength(4)
  for (const key of ['updateURL', 'downloadURL'])
    expect(
      script
        .split('@' + key)[1]
        .trim()
        .split(/\s/)[0],
    ).toBe(root + 'puzzlekit.user.js')
  await page.goto('/puzzlekit-web/')
  await page.getByRole('button', { name: 'More' }).click()
  await expect(
    page.getByText('Install Launcher', { exact: false }),
  ).toHaveAttribute('href', root + 'puzzlekit.user.js')
})
