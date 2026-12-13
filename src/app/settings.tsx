import { lazy, Suspense } from 'react'

const SettingsScreen = lazy(() => import('../features/settings/SettingsScreen').then((m) => ({ default: m.SettingsScreen })))

export default function SettingsRoute() {
  return <Suspense fallback={null}><SettingsScreen /></Suspense>
}
