import { useLocalSearchParams } from 'expo-router'
import { Suspense } from 'react'

import { preloadable } from '../../features/shell/preloadable'

export const GameScreen = preloadable(() => import('../../features/history/GameScreen').then((m) => m.GameScreen))

// One saved game on its own page, at the address older detail links already use.
export default function GameRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <Suspense fallback={null}><GameScreen key={id} id={id} /></Suspense>
}
