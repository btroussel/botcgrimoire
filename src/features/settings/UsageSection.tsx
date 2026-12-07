// The Usage counts group: the switch, one sentence on what is counted and where it goes, and the
// two ways to check it, the bundle waiting on this device and the full list on the site's
// repository (docs/app.md, Usage counts).
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { Translate } from '../../content'
import type { UsageBundle } from '../../store'
import { countUse, pendingUsage } from '../../store'
import { Sheet } from '../../ui/Sheet'
import { Switch } from '../../ui/Switch'
import { TextLink } from '../../ui/TextLink'
import { palette, radius, space, type } from '../../ui/theme'
import { repository } from './feedback'

export const UsageSection = ({ t, on, onChange }: {
  readonly t: Translate
  readonly on: boolean
  readonly onChange: (on: boolean) => void
}) => {
  const [showing, setShowing] = useState(false)
  return (
    <View style={styles.body}>
      <Switch label={t('common.usageSwitch')} checked={on} onChange={onChange} />
      <Text style={[type.text.body, styles.ink]}>{t('common.usageBody')}</Text>
      <Text style={[type.text.body, styles.ink]}>
        <TextLink surface="paper" onPress={() => { countUse('settings.whatIsSent'); setShowing(true) }}>{t('common.usageSee')}</TextLink>
        {' · '}
        <TextLink surface="paper" href={`${repository}/blob/main/PRIVACY.md`} external>{t('common.usageList')}</TextLink>
      </Text>
      <WhatIsSent t={t} visible={showing} on={on} onClose={() => setShowing(false)} />
    </View>
  )
}

// The bundle as it would leave now, read each time the window opens: nothing hidden, nothing
// reworded.
const WhatIsSent = ({ t, visible, on, onClose }: {
  readonly t: Translate
  readonly visible: boolean
  readonly on: boolean
  readonly onClose: () => void
}) => {
  // Undefined while the window reads it; each opening reads afresh.
  const [read, setRead] = useState<{ readonly bundle?: UsageBundle }>()
  const [wasVisible, setWasVisible] = useState(visible)
  if (visible !== wasVisible) {
    setWasVisible(visible)
    if (visible) setRead(undefined)
  }
  useEffect(() => {
    if (!visible) return
    let live = true
    void pendingUsage().then((bundle) => { if (live) setRead(bundle ? { bundle } : {}) })
    return () => { live = false }
  }, [visible, on])
  return (
    <Sheet visible={visible} title={t('common.usageSent')} onClose={onClose} closeLabel={t('common.close')} width={560}>
      {!read ? null : read.bundle && on ? (
        <View style={styles.body}>
          <Text style={[type.text.body, styles.ink]}>{t('common.usageWaiting')}</Text>
          <pre style={bundleStyle}>{JSON.stringify(read.bundle, null, 2)}</pre>
        </View>
      ) : (
        <Text style={[type.text.body, styles.ink]}>{t('common.usageNothing')}</Text>
      )}
    </Sheet>
  )
}

// The JSON wraps rather than scrolling sideways, so a phone reads it whole, and selects as text.
const bundleStyle = {
  margin: 0, padding: space.md, borderRadius: radius.control, backgroundColor: palette.paperInset,
  border: `1px solid ${palette.parchmentShade}`, color: palette.ink, userSelect: 'text',
  font: `13px/18px ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace`,
  whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
} as const

const styles = StyleSheet.create({
  body: { gap: space.md },
  ink: { color: palette.ink },
})
