// The editions and the custom scripts (docs/app.md): the sheet to read, compose and share.
import { Suspense } from 'react'

import { preloadable } from '../features/shell/preloadable'

export const ScriptsScreen = preloadable(() => import('../features/scripts/ScriptsScreen').then((m) => m.ScriptsScreen))

export default function ScriptsRoute() {
  return <Suspense fallback={null}><ScriptsScreen /></Suspense>
}
