// An address the app has no page for, such as a mistyped or outdated link: said in the chosen
// language, with the way back to Home.
import { useRouter } from 'expo-router'

import { useStore } from '../../store'
import { Empty } from '../../ui/Empty'
import { homePath } from '../../ui/homePath'
import { Screen } from '../../ui/Screen'

export const NotFoundScreen = () => {
  const store = useStore()
  const t = store.t
  const router = useRouter()
  const home = () => router.replace(homePath(store.settings.locale))
  return (
    <Screen surface="village" title={t('common.notFoundTitle')} onBack={home} backLabel={t('common.home')}>
      <Empty message={t('common.notFound')} actionLabel={t('common.home')} onAction={home} />
    </Screen>
  )
}
