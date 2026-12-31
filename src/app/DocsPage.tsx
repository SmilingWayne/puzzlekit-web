import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom'
import { DocsIndex } from '../features/docs/DocsIndex'
import { RuleDocPage } from '../features/docs/RuleDocPage'
import { getRuleDocEntry } from '../features/docs/ruleDocRegistry'
import { WorkspaceHeader } from './WorkspaceHeader'
import './workspace.css'

const PuzzleDocsRoute = () => {
  const { puzzleId } = useParams()
  return puzzleId === 'slitherlink' || puzzleId === 'masyu' ? (
    <DocsIndex puzzleId={puzzleId} />
  ) : (
    <Navigate replace to="/docs" />
  )
}

const RuleDocsRoute = () => {
  const { puzzleId, ruleId } = useParams()
  const entry =
    puzzleId && ruleId ? getRuleDocEntry(puzzleId, ruleId) : undefined
  return entry ? (
    <RuleDocPage key={entry.puzzleId + entry.ruleId} entry={entry} />
  ) : (
    <Navigate
      replace
      to={
        puzzleId === 'masyu' || puzzleId === 'slitherlink'
          ? '/docs/' + puzzleId
          : '/docs'
      }
    />
  )
}

export const DocsPage = () => (
  <main key={useLocation().pathname} className="workspace docs-workspace">
    <WorkspaceHeader />
    <Routes>
      <Route index element={<DocsIndex />} />
      <Route path=":puzzleId" element={<PuzzleDocsRoute />} />
      <Route path=":puzzleId/rules/:ruleId" element={<RuleDocsRoute />} />
      <Route path="*" element={<Navigate replace to="/docs" />} />
    </Routes>
  </main>
)
