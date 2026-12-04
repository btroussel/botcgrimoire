import { useLocalSearchParams } from 'expo-router'
import { lazy, Suspense } from 'react'

const GameScreen = lazy(() => import('../../features/history/GameScreen').then((m) => ({ default: m.GameScreen })))

// One saved game on its own page, at the address older detail links already use.
export default function GameRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  return <Suspense fallback={null}><GameScreen key={id} id={id} /></Suspense>
}
