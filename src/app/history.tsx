import { Suspense } from 'react'

import { preloadable } from '../features/shell/preloadable'

export const GameHistoryScreen = preloadable(() => import('../features/history/GameHistoryScreen').then((m) => m.GameHistoryScreen))

export default function HistoryRoute() {
  return <Suspense fallback={null}><GameHistoryScreen /></Suspense>
}
