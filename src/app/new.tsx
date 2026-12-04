// The flow before a board exists (docs/app.md): the script, then its seats and bag, then the
// board opens in its setup phase.
import { lazy, Suspense } from 'react'

const NewGameScreen = lazy(() => import('../features/setup/NewGameScreen').then((m) => ({ default: m.NewGameScreen })))

export default function NewGameRoute() {
  return <Suspense fallback={null}><NewGameScreen /></Suspense>
}
