// The window that asks for a town's code (docs/app.md, The shared town): the Storyteller's
// sharing window from the other side, opened over Home.
import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { Translate } from '../../content'
import { isTownCode, normalizeTownCode, townCodeLength } from '../../store/townProtocol'
import { Button } from '../../ui/Button'
import { CodeField } from '../../ui/Field'
import { Sheet } from '../../ui/Sheet'
import { palette, space, type } from '../../ui/theme'

export const JoinTown = ({ visible, t, onJoin, onClose }: {
  readonly visible: boolean
  readonly t: Translate
  readonly onJoin: (code: string) => void
  readonly onClose: () => void
}) => {
  const [code, setCode] = useState('')
  // The window opens empty each time.
  const join = () => { if (isTownCode(code)) { setCode(''); onJoin(code) } }
  const close = () => { setCode(''); onClose() }
  return (
    <Sheet page visible={visible} title={t('town.joinTitle')} onClose={close} closeLabel={t('common.close')} width={380}>
      <View style={styles.form}>
        <Text style={[type.text.body, styles.hint]}>{t('town.joinHint')}</Text>
        {/* Case, spaces and dashes do not matter, so a code pasted from a message goes in whole. */}
        <CodeField label={t('town.codeField')} value={code} onChange={typed => setCode(normalizeTownCode(typed).slice(0, townCodeLength))}
          length={townCodeLength} onSubmit={join} autoFocus />
        <Button label={t('town.join')} onPress={join} disabled={!isTownCode(code)} variant="primary" surface="paper" />
      </View>
    </Sheet>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.md },
  hint: { color: palette.inkMuted, textAlign: 'center' },
})
