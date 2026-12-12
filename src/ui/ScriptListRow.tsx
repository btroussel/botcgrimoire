import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import type { Script } from '../content'
import { embeddedLogo, isCustom } from '../content'
import { editionArt } from '../content/generated/art'
import type { ArtSource } from './Art'
import { Art } from './Art'
import { useWindowWidth } from './breakpoint'
import { focusStyle, isFocused, isHovered } from './Button'
import { useFocusVisible } from './focus'
import { Icon } from './icons'
import { hoverWash, motion, palette, scriptListLogo, space, type } from './theme'

// Choosing a script and opening it in the library share its identity and touch treatment.
// Secondary actions are siblings of the main target, never buttons nested in that target.
// A character in the library has its token where a script has its logo.
// The lines under a script's name, the same wherever it is listed: who wrote it, then how many
// characters it has.
export const scriptDetails = (author: string | undefined, count: string): { readonly detail: string; readonly detail2?: string } =>
  author ? { detail: author, detail2: count } : { detail: count }

// A script's logo wherever it is listed: the image it carries, else its edition's art or the
// bundled custom one. A logo given as a web address is left to the sheet, the one place that
// fetches: a list would ask every script's host each time it opens.
export const listedLogo = (script: Script): ArtSource | undefined => {
  const own = embeddedLogo(script)
  return own !== undefined ? { uri: own } : editionArt[isCustom(script) ? 'custom' : script]
}

export const ScriptListRow = ({ logo, leading, name, detail, detail2, accessibilityLabel, onPress, onLongPress, right }: {
  readonly logo?: ArtSource | undefined
  readonly leading?: ReactNode // drawn in place of a logo
  readonly name: string
  readonly detail: string
  readonly detail2?: string
  readonly accessibilityLabel: string
  readonly onPress: () => void
  readonly onLongPress?: () => void
  readonly right?: ReactNode
}) => {
  const compact = useWindowWidth() < 480
  const focusVisible = useFocusVisible()
  return <View style={styles.row}>
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}
      {...(onLongPress ? { onLongPress } : {})}
      style={state => [styles.body, focusStyle(palette, focusVisible && isFocused(state), 'paper'),
        isHovered(state) && { backgroundColor: hoverWash.paper }, state.pressed && { opacity: motion.pressedOpacity }]}>
      <View style={styles.logoMount}>
        {leading ?? (logo !== undefined ? <View style={[styles.logo, compact ? styles.compactLogo : null]}><Art source={logo} /></View> : null)}
      </View>
      <View style={styles.text}>
        <Text style={[type.display.title, { color: palette.ink }]}>{name}</Text>
        <Text style={[type.text.detail, { color: palette.inkMuted }]}>{detail}</Text>
        {detail2 ? <Text style={[type.text.detail, { color: palette.inkMuted }]}>{detail2}</Text> : null}
      </View>
      {!right ? <Icon name="chevronRight" color={palette.inkMuted} size={19} /> : null}
    </Pressable>
    {right ? <View style={styles.right}>{right}</View> : null}
  </View>
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: palette.parchmentShade },
  body: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingRight: space.xs },
  logoMount: { flexShrink: 0 },
  logo: scriptListLogo,
  compactLogo: { width: 64, height: 76 },
  text: { flex: 1, minWidth: 0 },
  right: { justifyContent: 'center', paddingRight: space.xs },
})
