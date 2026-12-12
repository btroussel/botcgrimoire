// The script sheet in read mode (docs/app.md, Scripts): an edition or a custom script as the
// printed player sheet, on a full page of parchment. Character art stays static.
// The toolbar starts a game on the script, prints the paper and, for a saved custom script,
// shares or edits it; an edition or a saved script also opens as a copy to edit. A script opened
// from a link or a file offers to save it first.
import { useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { Script } from '../../content'
import { editionAuthor, gameText, isCustom, scriptAuthor, scriptLogo, scriptRules } from '../../content'
import { editionArt } from '../../content/generated/art'
import { countUse, useStore } from '../../store'
import { isWeb } from '../../store/browser'
import { isTeensyville, countTable, djinnText, jinxesAmong, listed, nightOrders, sheetGroups, teamCounts, unknownNotice } from '../../store/scriptSheet'
import { usePhone } from '../../ui/breakpoint'
import { Button, IconButton } from '../../ui/Button'
import type { IconName } from '../../ui/icons'
import { grain } from '../../ui/InkTexture'
import { useReducedMotion } from '../../ui/motion'
import { MenuItem, menuClass, menuSurface, togglePopover } from '../../ui/popover'
import { ScriptSheet } from '../../ui/ScriptSheet'
import { palette, space, type } from '../../ui/theme'
import { ShareScript } from './ShareScript'
import { useSheetWords } from './useScripts'

// Printing opens the browser's print dialog under the print stylesheet.
const canPrint = isWeb && typeof window.print === 'function'

export interface ScriptReaderProps {
  readonly script: Script
  readonly onBack: () => void
  readonly onPlay?: () => void // a script on this device: a new game on it
  readonly onExport?: () => void // a saved custom script: the file download, in the share window
  readonly onEdit?: () => void // a saved custom script: open it in compose
  readonly onCopy?: () => void // an edition or a saved custom script: compose a copy of it
  readonly onSave?: () => void // a script opened from a link: keep it on this device
  readonly saveFailed?: boolean // the last Save could not write
}

export const ScriptReader = ({ script, onBack, onPlay, onExport, onEdit, onCopy, onSave, saveFailed }: ScriptReaderProps) => {
  const { t, settings } = useStore()
  const locale = settings.locale
  const p = palette
  const insets = useSafeAreaInsets()
  const phone = usePhone()
  const words = useSheetWords()
  const [sharing, setSharing] = useState(false)
  const trigger = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const choose = (action: () => void) => {
    menu.current?.hidePopover()
    trigger.current?.querySelector<HTMLElement>('[role="button"]')?.focus()
    action()
  }
  // A saved script's copy and the print dialog: what a game at the table rarely needs.
  const more: readonly { readonly icon: IconName; readonly label: string; readonly onPress: () => void }[] = [
    ...(onEdit && onCopy ? [{ icon: 'copy' as const, label: t('scripts.editCopy'), onPress: onCopy }] : []),
    ...(canPrint ? [{ icon: 'print' as const, label: t('scripts.print'), onPress: () => { countUse('scripts.print'); window.print() } }] : []),
  ]

  const list = useMemo(() => listed(script, locale), [script, locale])
  const teams = useMemo(() => sheetGroups(list, words.teams), [list, words])
  const jinxes = useMemo(() => jinxesAmong(list, locale), [list, locale])
  const djinn = useMemo(() => djinnText(locale), [locale])
  const counts = useMemo(() => countTable(words.countRows), [words])
  const orders = useMemo(() => nightOrders(script, list, locale, words.marker), [script, list, locale, words])
  const unknown = useMemo(() => unknownNotice(script, t), [script, t])

  const author = isCustom(script) ? scriptAuthor(script) : editionAuthor
  const ownLogo = scriptLogo(script)
  const logo = ownLogo ? { uri: ownLogo } : editionArt[isCustom(script) ? 'custom' : script]
  const head = {
    title: isCustom(script) ? script.name : gameText(locale).edition(script).name,
    ...(author ? { author: t('scripts.byAuthor', { author }) } : {}),
    ...(logo !== undefined ? { logo } : {}),
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <ScriptSheet teensyville={isTeensyville(teamCounts(list))}
        mode="read"
        bottomInset={insets.bottom + space.xl}
        {...head}
        teams={teams}
        jinxes={jinxes}
        djinn={djinn}
        rules={scriptRules(script)}
        {...(unknown ? { notice: unknown } : {})}
        counts={counts}
        nightOrders={orders}
        labels={words.labels}
        onBack={onBack}
        backLabel={t('common.back')}
        actions={
          <View style={styles.actions}>
            {saveFailed ? <Text accessibilityRole="alert" style={[type.text.small, styles.failed, { color: p.text }]}>{t('scripts.saveFailed')}</Text> : null}
            {onSave ? <Button label={t('scripts.saveShared')} accessibilityLabel={t('scripts.saveSharedLabel')} icon="add" onPress={onSave} variant="primary" /> : null}
            {/* In the toolbar and not floating at the foot, where the next page has Open grimoire: a
                second tap landing there would open a board nobody dealt. */}
            {onPlay ? <>
              <Button variant="text" icon="play" label={t('scripts.play')} onPress={onPlay} style={styles.play} />
              <View style={styles.divider} />
            </> : null}
            {/* An edition's one way to edit is a copy, so it takes the pencil. */}
            {onEdit ? <IconButton icon="edit" label={t('scripts.edit')} onPress={onEdit} />
              : onCopy ? <IconButton icon="edit" label={t('scripts.editCopy')} onPress={onCopy} /> : null}
            {onExport && isCustom(script) ? <IconButton icon="share" label={t('scripts.share')} onPress={() => setSharing(true)} /> : null}
            {/* A phone has no hover to name a glyph, so the rarer actions go in a menu that
                writes them out. One alone stays a glyph. */}
            {phone && more.length > 1 ? <>
              <div ref={trigger}>
                <IconButton icon="more" label={t('common.more')} onPress={() => togglePopover(menu.current, trigger.current, { reduced })} />
              </div>
              <div ref={menu} popover="auto" aria-label={t('common.more')} className={menuClass} style={{ ...menuSurface(176), backgroundImage: grain }}>
                {more.map(item => <MenuItem key={item.icon} icon={item.icon} label={item.label} onPress={() => choose(item.onPress)} />)}
              </div>
            </> : more.map(item => <IconButton key={item.icon} icon={item.icon} label={item.label} onPress={item.onPress} />)}
          </View>
        }
      />
      {onExport && isCustom(script) ? <ShareScript visible={sharing} script={script} onClose={() => setSharing(false)} onExport={onExport} /> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.masthead },
  actions: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  play: { flexShrink: 1, minWidth: 0 },
  divider: { height: 22, width: 1, marginRight: space.xs, backgroundColor: `${palette.text}55` },
  failed: { flexShrink: 1 },
})
