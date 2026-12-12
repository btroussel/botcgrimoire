import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { palette, space, type } from './theme'

// A section of a page and a group in a dialog share the same heading level.
export const SectionTitle = ({ label }: { readonly label: string }) => (
  <View style={styles.heading}>
    <Text accessibilityRole="header" aria-level={2} style={[type.display.title, styles.label]}>{label}</Text>
    <View style={styles.rule} />
  </View>
)

export const Section = ({ label, children }: { readonly label: string; readonly children: ReactNode }) => (
  <View style={styles.section}>
    <SectionTitle label={label} />
    {children}
  </View>
)

const styles = StyleSheet.create({
  section: { gap: space.md },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  label: { color: palette.wine, flexShrink: 1 },
  rule: { flex: 1, height: 1, backgroundColor: palette.parchmentShade },
})
