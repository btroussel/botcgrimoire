// A shared town, followed from another screen with its code (docs/app.md, The shared town).
import { useLocalSearchParams } from 'expo-router'
import { Suspense } from 'react'

import { preloadable } from '../features/shell/preloadable'

export const RemoteTown = preloadable(() => import('../features/board/RemoteTown').then((m) => m.RemoteTown))

export default function TownRoute() {
  const { code } = useLocalSearchParams<{ code?: string }>()
  return <Suspense fallback={null}><RemoteTown code={code} /></Suspense>
}
