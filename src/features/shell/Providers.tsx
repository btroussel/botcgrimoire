// Everything the routes render inside: the store, the safe area, the two faces and the hover
// rules every control shares. The root
// layout is a route file and may import only features, so the providers are a feature of their
// own. The fonts are bundled WOFF2 faces, one import per weight so only the five faces the theme
// names ship; font-display: swap lets the fallback faces render immediately and swap cleanly.
import { FontDisplay, useFonts } from 'expo-font'
import type { FontSource } from 'expo-font'
import { usePathname } from 'expo-router'
import type { ReactNode } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'

import AtkinsonHyperlegible_400Regular from '../../../assets/fonts/AtkinsonHyperlegible_400Regular.woff2'
import AtkinsonHyperlegible_700Bold from '../../../assets/fonts/AtkinsonHyperlegible_700Bold.woff2'
import Grenze_500Medium from '../../../assets/fonts/Grenze_500Medium.woff2'
import Grenze_600SemiBold from '../../../assets/fonts/Grenze_600SemiBold.woff2'
import Grenze_700Bold from '../../../assets/fonts/Grenze_700Bold.woff2'
import { StoreProvider } from '../../store'
import { HoverStyle } from '../../ui/hover'
import { ViewportProvider } from '../../ui/Viewport'
import { homeOf } from './homePages'

const face = (source: FontSource) => ({ uri: source as string | number, display: FontDisplay.SWAP })

const fonts = {
  Grenze_500Medium: face(Grenze_500Medium),
  Grenze_600SemiBold: face(Grenze_600SemiBold),
  Grenze_700Bold: face(Grenze_700Bold),
  AtkinsonHyperlegible_400Regular: face(AtkinsonHyperlegible_400Regular),
  AtkinsonHyperlegible_700Bold: face(AtkinsonHyperlegible_700Bold),
}

// Isolated so font load completion does not re-render the store and route tree.
const FontLoader = () => {
  // The result is not awaited: the fallback faces render first and the real ones swap in.
  useFonts(fonts)
  return null
}

export const Providers = ({ children }: { readonly children: ReactNode }) => {
  // Match the exported page before the store loads the device's preferred language.
  const pathname = usePathname()
  const page = homeOf(pathname)
  return (
    <SafeAreaProvider>
      <FontLoader />
      <HoverStyle />
      <ViewportProvider><StoreProvider page={page}>{children}</StoreProvider></ViewportProvider>
    </SafeAreaProvider>
  )
}
