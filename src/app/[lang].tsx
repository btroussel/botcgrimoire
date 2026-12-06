import { useLocalSearchParams } from 'expo-router'

import { HomeScreen } from '../features/home/HomeScreen'
import { homeOf, languageHomes } from '../features/shell/homePages'
import { NotFoundScreen } from '../features/shell/NotFoundScreen'

// Home in one language, exported once per language other than English, which keeps `/`.
export function generateStaticParams() {
  return languageHomes.map((lang) => ({ lang }))
}

export default function LanguageHome() {
  const { lang } = useLocalSearchParams<{ lang: string }>()
  return homeOf(`/${lang}`) ? <HomeScreen /> : <NotFoundScreen />
}
