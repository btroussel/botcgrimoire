// The root of every route: the providers around everything, then the navigator, which sits
// inside them so it can read the store.
import { Navigator } from '../features/shell/Navigator'
import { usePreload } from '../features/shell/preloadable'
import { Providers } from '../features/shell/Providers'
import { gameScreens } from './game/[id]'
import { GameHistoryScreen } from './history'
import { GameScreen } from './history/[id]'
import { NewGameScreen } from './new'
import { ScriptsScreen } from './scripts'
import { SettingsScreen } from './settings'
import { RemoteTown } from './town'

// Every screen that loads on first use, most likely first: a new game, then its board.
const screens = [NewGameScreen, ...gameScreens, ScriptsScreen, SettingsScreen, GameHistoryScreen, GameScreen, RemoteTown]

export default function RootLayout() {
  usePreload(screens)
  return (
    <Providers>
      <Navigator />
    </Providers>
  )
}
