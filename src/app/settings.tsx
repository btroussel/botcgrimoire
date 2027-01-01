import { Suspense } from 'react'

import { preloadable } from '../features/shell/preloadable'

export const SettingsScreen = preloadable(() => import('../features/settings/SettingsScreen').then((m) => m.SettingsScreen))

export default function SettingsRoute() {
  return <Suspense fallback={null}><SettingsScreen /></Suspense>
}
