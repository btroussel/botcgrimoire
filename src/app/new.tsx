// The flow before a board exists (docs/app.md): the script, then its seats and bag, then the
// board opens in its setup phase.
import { Suspense } from 'react'

import { preloadable } from '../features/shell/preloadable'

export const NewGameScreen = preloadable(() => import('../features/setup/NewGameScreen').then((m) => m.NewGameScreen))

export default function NewGameRoute() {
  return <Suspense fallback={null}><NewGameScreen /></Suspense>
}
