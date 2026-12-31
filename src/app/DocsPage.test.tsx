import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DocsPage } from './DocsPage'

const renderDocs = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/docs/*" element={<DocsPage />} />
      </Routes>
    </MemoryRouter>,
  )

describe('DocsPage', () => {
  afterEach(cleanup)

  it('renders the generated puzzle-family documentation index', () => {
    renderDocs('/docs')

    expect(
      screen.getByRole('heading', { name: 'Techniques' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Masyu' })).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Slitherlink' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Yajilin' })).toBeVisible()
    expect(screen.queryByText(/draft|registered techniques/i)).toBeNull()
    expect(screen.getAllByText('Reasoning by contradiction')).toHaveLength(1)
    const nav = screen.getByRole('navigation', {
      name: /workspace navigation/i,
    })
    expect(
      within(nav).getByRole('link', { name: 'Techniques' }),
    ).toHaveAttribute('aria-current', 'page')
  })

  it('keeps Yajilin technique links within their puzzle family', () => {
    renderDocs('/docs/yajilin/rules/missing')
    expect(
      screen.getByRole('heading', { name: 'Yajilin Techniques' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: /Arrow Counts/ })).toHaveAttribute(
      'href',
      '/docs/yajilin/rules/yajilin-arrow',
    )
    expect(screen.queryByRole('link', { name: /White Pearl Rule/ })).toBeNull()
  })

  it('renders a documented rule and its read-only example', () => {
    renderDocs('/docs/masyu/rules/white-pearl-rule')

    expect(
      screen.getByRole('heading', { name: 'White Pearl Rule', level: 1 }),
    ).toBeInTheDocument()
    expect(screen.queryByText('documented')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Play deduction' })).toBeNull()
    expect(
      screen.getByLabelText('Rule documentation example: horizontal-exit'),
    ).toBeInTheDocument()
  })
})
it('redirects an unpublished legacy rule to the family overview', () => {
  renderDocs('/docs/masyu/rules/masyu-cut-parity')
  expect(
    screen.getByRole('heading', { name: 'Masyu Techniques' }),
  ).toBeVisible()
  expect(screen.queryByText(/draft|in progress/i)).toBeNull()
})
