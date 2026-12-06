// What's new, the window Home opens: each day the app changed, newest first, its lines grouped
// as new, improved and fixed. The lines are the locale's news.json, written for players and
// Storytellers (CONTRIBUTING.md, What's new).
import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { news, newsKinds } from '../../content'
import type { Locale, NewsKind, Translate } from '../../content'
import { Section } from '../../ui/Section'
import { Sheet } from '../../ui/Sheet'
import { palette, space, type } from '../../ui/theme'

const kindLabel: Readonly<Record<NewsKind, string>> = { new: 'home.newsNew', better: 'home.newsBetter', fix: 'home.newsFix' }

// The day as the language writes it. Read in UTC, so the date never slips a day west of Greenwich.
export const newsDate = (date: string, locale: Locale) =>
  new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

export const NewsSheet = memo(function NewsSheet({ visible, t, locale, onClose }: {
  readonly visible: boolean
  readonly t: Translate
  readonly locale: Locale
  readonly onClose: () => void
}) {
  return (
    <Sheet visible={visible} title={t('home.news')} onClose={onClose} closeLabel={t('common.close')} width={480}>
      <View style={styles.releases}>
        {news.map((release) => (
          <Section key={release.date} label={newsDate(release.date, locale)}>
            {newsKinds.map((kind) => {
              const items = release.items.filter((item) => item.kind === kind)
              return items.length === 0 ? null : (
                <View key={kind} style={styles.kind}>
                  <Text style={[type.text.label, styles.kindLabel]}>{t(kindLabel[kind])}</Text>
                  <View role="list" style={styles.list}>
                    {items.map((item) => (
                      <View key={item.key} role="listitem" style={styles.item}>
                        <View style={styles.bullet} />
                        <Text style={[type.text.body, styles.text]}>{t(`news.${item.key}`)}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )
            })}
          </Section>
        ))}
      </View>
    </Sheet>
  )
})

// The mark on Home's entry while a newer day waits unread.
export const NewsDot = ({ style }: { readonly style?: object }) => <View aria-hidden style={[styles.dot, style]} />

const styles = StyleSheet.create({
  releases: { gap: space.xl },
  kind: { gap: space.sm },
  kindLabel: { color: palette.inkMuted, textTransform: 'uppercase', letterSpacing: 1 },
  list: { gap: space.sm },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  // A small brass diamond on the first line's middle.
  bullet: { width: 6, height: 6, marginTop: 8, transform: [{ rotate: '45deg' }], backgroundColor: palette.accent, flexShrink: 0 },
  text: { flex: 1, minWidth: 0, color: palette.ink },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.danger, borderWidth: 1.5, borderColor: palette.felt },
})
