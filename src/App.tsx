import { useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { DocsPage } from './app/DocsPage'
import { WorkspacePage } from './app/WorkspacePage'
import { parsePuzzlinkDeepLink } from './domain/deepLink/puzzlinkDeepLink'
import { useSolverStore } from './features/solver/solverStore'

export default function App() {
  const { pathname, search, key } = useLocation()
  // Keep consumed history entries across route unmounts and StrictMode effects.
  const consumed = useRef(new Set<string>())
  useEffect(() => {
    if (pathname !== '/' || consumed.current.has(key)) return
    consumed.current.add(key)
    const result = parsePuzzlinkDeepLink(search)
    if (result.status === 'valid')
      useSolverStore.getState().loadPuzzle(result.puzzle, result)
    if (result.status === 'invalid')
      useSolverStore.setState({ importError: result.message })
  }, [key, pathname, search])
  return (
    <Routes>
      <Route path="/" element={<WorkspacePage />} />
      <Route path="/docs/*" element={<DocsPage />} />
      <Route path="*" element={<Navigate replace to="/" />} />
    </Routes>
  )
}
