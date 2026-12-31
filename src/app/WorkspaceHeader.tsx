import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
export function WorkspaceHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="top">
      <div className="brand">
        <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
          <rect width="32" height="32" rx="9" fill="#08786c" />
          <path
            d="M8 8H24V16H16V24H8Z"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="24" r="2.6" fill="#acf3ce" />
        </svg>
        <span>PuzzleKit</span>
      </div>
      <nav aria-label="Workspace navigation">
        <NavLink to="/">Solver</NavLink>
        <NavLink to="/docs">Techniques</NavLink>
      </nav>
      {children}
    </header>
  )
}
