// The keyboard's help window: what each key does, in groups. It only lists: the board owns the
// keys and what they do, so the list and the behaviour come from the same table.
import { StyleSheet, Text, View } from 'react-native'

import { Sheet } from './Sheet'
import { border, focusRing, palette, radius, space, type } from './theme'

export interface ShortcutRow {
  readonly keys: readonly (readonly string[])[] // alternatives, each a chord: [['Ctrl', 'Z'], ['⌘', 'Z']]
  readonly label: string
}

export interface ShortcutGroup {
  readonly title: string
  readonly note?: string
  readonly rows: readonly ShortcutRow[]
}

export const ShortcutHelp = ({ visible, title, groups, onClose, closeLabel, orLabel }: {
  readonly visible: boolean
  readonly title: string
  readonly groups: readonly ShortcutGroup[]
  readonly onClose: () => void
  readonly closeLabel: string
  readonly orLabel: string
}) => (
  <Sheet visible={visible} title={title} onClose={onClose} closeLabel={closeLabel} width={720}>
    {/* Taking the focus, the list scrolls with the arrow keys where it runs past a short window. */}
    <style href="grimoire-shortcut-help" precedence="default">{`
      .grimoire-shortcut-help:focus { outline: none; }
      .grimoire-shortcut-help:focus-visible { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; border-radius: ${radius.control}px; }
    `}</style>
    <div tabIndex={0} role="group" aria-label={title} className="grimoire-shortcut-help" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: `${space.lg}px ${space.xl}px` }}>
      {groups.map(group => (
        <View key={group.title} style={styles.group}>
          <Text accessibilityRole="header" aria-level={2} style={[type.text.strong, styles.heading]}>{group.title}</Text>
          {group.note ? <Text style={[type.text.small, { color: palette.inkMuted }]}>{group.note}</Text> : null}
          <dl style={{ margin: 0, display: 'flex', flexDirection: 'column', gap: space.xs }}>
            {group.rows.map(row => (
              <div key={row.label} style={{ display: 'flex', alignItems: 'center', gap: space.md, minHeight: 32 }}>
                <dt style={{ flex: 1, minWidth: 0 }}><Text style={[type.text.body, { color: palette.ink }]}>{row.label}</Text></dt>
                <dd style={{ margin: 0, display: 'flex', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', gap: space.xs }}>
                  {row.keys.map((chord, i) => (
                    <span key={chord.join('+')} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      {i > 0 ? <Text style={[type.text.small, { color: palette.inkMuted, marginRight: 3 }]}>{orLabel}</Text> : null}
                      {chord.map(key => <kbd key={key} style={kbd}>{key}</kbd>)}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </View>
      ))}
    </div>
  </Sheet>
)

const kbd = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box' as const,
  minWidth: 28, height: 28, padding: `0 ${space.xs + 2}px`,
  fontFamily: type.text.strong.fontFamily, fontSize: 14, color: palette.ink,
  background: palette.paperInset, border: `${border}px solid ${palette.parchmentShade}`, borderBottomWidth: 3,
  borderRadius: radius.control - 4,
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  heading: { color: palette.inkMuted, textTransform: 'uppercase', letterSpacing: 1, borderBottomWidth: 1, borderBottomColor: palette.parchmentShade, paddingBottom: space.xs },
})
