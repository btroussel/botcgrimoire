// A shared town, followed from another screen with its code (docs/app.md, The shared town).
import { useLocalSearchParams } from 'expo-router'
import { lazy, Suspense } from 'react'

const RemoteTown = lazy(() => import('../features/board/RemoteTown').then((m) => ({ default: m.RemoteTown })))

export default function TownRoute() {
  const { code } = useLocalSearchParams<{ code?: string }>()
  return <Suspense fallback={null}><RemoteTown code={code} /></Suspense>
}
