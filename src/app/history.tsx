import { lazy, Suspense } from 'react'

const GameHistoryScreen = lazy(() => import('../features/history/GameHistoryScreen').then((m) => ({ default: m.GameHistoryScreen })))

export default function HistoryRoute() {
  return <Suspense fallback={null}><GameHistoryScreen /></Suspense>
}
