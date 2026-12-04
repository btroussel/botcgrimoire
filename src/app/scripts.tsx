// The editions and the custom scripts (docs/app.md): the sheet to read, compose and share.
import { lazy, Suspense } from 'react'

const ScriptsScreen = lazy(() => import('../features/scripts/ScriptsScreen').then((m) => ({ default: m.ScriptsScreen })))

export default function ScriptsRoute() {
  return <Suspense fallback={null}><ScriptsScreen /></Suspense>
}
