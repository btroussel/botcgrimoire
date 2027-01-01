// The Usage counts group: the switch, and one sentence under it on what leaves and what never
// does (docs/usage.md, What may be counted). The full list of what is counted is PRIVACY.md.
import { StyleSheet, Text, View } from 'react-native'

import type { Translate } from '../../content'
import { Switch } from '../../ui/Switch'
import { palette, space, type } from '../../ui/theme'

export const UsageSection = ({ t, on, onChange }: {
  readonly t: Translate
  readonly on: boolean
  readonly onChange: (on: boolean) => void
}) => (
  <View style={styles.body}>
    <Switch label={t('common.usageSwitch')} checked={on} onChange={onChange} />
    <Text style={[type.text.body, styles.ink]}>{t('common.usageBody')}</Text>
  </View>
)

const styles = StyleSheet.create({
  body: { gap: space.xs },
  ink: { color: palette.ink },
})
