import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from 'react-router-dom'
import { puzzleRegistry } from '../domain/plugins/registry'
import { DocsIndex } from '../features/docs/DocsIndex'
import { RuleDocPage } from '../features/docs/RuleDocPage'
import { getRuleDocEntry } from '../features/docs/ruleDocRegistry'
import { WorkspaceHeader } from './WorkspaceHeader'
import './workspace.css'

const hasTechniques = (puzzleId: string | undefined) =>
  Boolean(puzzleId && puzzleRegistry.get(puzzleId)?.getRules().length)

const PuzzleDocsRoute = () => {
  const { puzzleId } = useParams()
  return hasTechniques(puzzleId) ? (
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
      to={hasTechniques(puzzleId) ? '/docs/' + puzzleId : '/docs'}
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
