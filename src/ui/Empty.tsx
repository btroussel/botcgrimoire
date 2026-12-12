import { StyleSheet, Text, View } from 'react-native'

import { Button } from './Button'
import { Icon, type IconName } from './icons'
import { palette, space, type } from './theme'

export interface EmptyProps {
  readonly icon?: IconName
  readonly message: string // one line of direction: "No games yet. Start one and it is saved here."
  readonly actionLabel: string // the one action, primary since nothing else on the screen is
  readonly onAction: () => void
}

export const Empty = ({ icon = 'home', message, actionLabel, onAction }: EmptyProps) => {
  return (
    <View style={styles.block}>
      <Icon name={icon} color={palette.wine} size={56} />
      <Text style={[type.text.body, styles.message, { color: palette.inkMuted }]}>{message}</Text>
      <Button surface="paper" label={actionLabel} onPress={onAction} variant="primary" />
    </View>
  )
}

const styles = StyleSheet.create({
  block: { alignItems: 'center', gap: space.lg, paddingVertical: space.xxl, paddingHorizontal: space.lg },
  message: { textAlign: 'center', maxWidth: 320 },
})
