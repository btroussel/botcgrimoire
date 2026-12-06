// Sharing a custom script (docs/app.md, Scripts). The Storyteller creates a link: the script file
// goes to the site, images included, and comes back to whoever has the link or its code, shown as
// a QR code for a phone across the table, copied, or handed to the device's share sheet. Creating
// the link needs a connection; the file never does, and is always offered.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { CustomScript } from '../../content'
import { scriptFile } from '../../content'
import { serializeScript, useStore } from '../../store'
import { isWeb } from '../../store/browser'
import { hasEmbeddedArt, hasEmbeddedLogo } from '../../store/scriptLink'
import type { ShareFailure, SharedLink } from '../../store/scriptShare'
import { deleteSharedScript, forgetSharedLink, readSharedLinks, rememberSharedLink, scriptPrint, sharedLinkFor, shareScript } from '../../store/scriptShare'
import { shortLinkPath } from '../../store/scriptShareProtocol'
import { Button } from '../../ui/Button'
import { Sheet } from '../../ui/Sheet'
import { font, hairline, palette, space, tabular, type } from '../../ui/theme'
import { fileName } from './compose'

const ShareQr = lazy(() => import('./qrLazy').then((m) => ({ default: m.ShareQr })))

export interface ShareScriptProps {
  readonly visible: boolean
  readonly script: CustomScript
  readonly onClose: () => void
  readonly onExport: () => void
}

const canShare = isWeb && typeof navigator.share === 'function'

// A code in two halves, as it is read aloud.
const spaced = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`

// The latest other link this device made for a script of this name.
const olderLink = (name: string, current: SharedLink | undefined): SharedLink | undefined =>
  readSharedLinks().filter(each => each.name === name && each.code !== current?.code).sort((a, b) => b.created - a.created)[0]

const failureWords: Readonly<Record<ShareFailure, string>> = {
  offline: 'scripts.shortOffline', tooLarge: 'scripts.shortTooLarge', busy: 'scripts.shortBusy', refused: 'scripts.shortRefused',
}

export const ShareScript = ({ visible, script, onClose, onExport }: ShareScriptProps) => {
  const { t } = useStore()
  const p = palette
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const art = useMemo(() => hasEmbeddedArt(script), [script])
  const logo = useMemo(() => hasEmbeddedLogo(script), [script])
  // The file as it is deposited, and its fingerprint, which finds the link this device made for it.
  const deposit = useMemo(() => JSON.stringify(scriptFile(script)), [script])
  const [short, setShort] = useState<SharedLink | undefined>(undefined)
  const [creating, setCreating] = useState<'no' | 'yes' | ShareFailure>('no')
  // The link being deleted, by its code: this script's, or an older one made before an edit.
  const [deleting, setDeleting] = useState<{ readonly code: string; readonly state: 'asked' | 'yes' | 'failed' } | undefined>(undefined)
  const [older, setOlder] = useState<SharedLink | undefined>(undefined)

  useEffect(() => {
    if (!visible || !isWeb) return
    let live = true
    void scriptPrint(deposit).then(sharedLinkFor).then((kept) => {
      if (!live) return
      setShort(kept)
      setOlder(olderLink(script.name, kept))
    }, () => undefined)
    return () => {
      live = false
    }
  }, [visible, deposit, script.name])
  useEffect(() => {
    if (copied !== 'yes') return
    const timer = setTimeout(() => setCopied('no'), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const close = () => {
    setCopied('no')
    setCreating(creating === 'yes' ? 'yes' : 'no')
    setDeleting(undefined)
    onClose()
  }

  const shortLink = short && isWeb ? `${window.location.origin}${shortLinkPath(short.code)}` : undefined

  // Without a secure page or the permission there is no clipboard; the link is then shown to
  // select by hand.
  const copy = () => {
    if (shortLink === undefined) return
    try {
      navigator.clipboard.writeText(shortLink).then(() => setCopied('yes'), () => setCopied('failed'))
    } catch {
      setCopied('failed')
    }
  }
  // Cancelling the share sheet rejects too; there is nothing to say about a change of mind.
  const share = () => {
    if (shortLink !== undefined) navigator.share({ title: script.name, url: shortLink }).catch(() => undefined)
  }
  // The file is the script whole, with no site in between. Where the browser can hand a file to
  // the share sheet, a script with images of its own goes to a chat app in one step; elsewhere
  // Export downloads it. Not every browser shares a JSON file, so it is asked.
  const file = useMemo(
    () => (canShare && (art || logo) ? new File([serializeScript(script)], fileName(script.name), { type: 'application/json' }) : undefined),
    [script, art, logo],
  )
  const canShareFile = file !== undefined && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  const shareFile = () => {
    if (file !== undefined) navigator.share({ title: script.name, files: [file] }).catch(() => undefined)
  }

  const create = async () => {
    setCreating('yes')
    const receipt = await shareScript(deposit)
    if (typeof receipt === 'string') {
      setCreating(receipt)
      return
    }
    const made: SharedLink = { ...receipt, print: await scriptPrint(deposit), name: script.name, created: Date.now() }
    rememberSharedLink(made)
    setShort(made)
    setOlder(olderLink(script.name, made))
    setCreating('no')
  }
  const remove = async (gone: SharedLink) => {
    setDeleting({ code: gone.code, state: 'yes' })
    if (!(await deleteSharedScript(gone))) {
      setDeleting({ code: gone.code, state: 'failed' })
      return
    }
    forgetSharedLink(gone.code)
    const kept = gone.code === short?.code ? undefined : short
    setShort(kept)
    setOlder(olderLink(script.name, kept))
    setDeleting(undefined)
  }
  // Deleting cuts the link for everyone who has it, so it is asked twice.
  const deleteRow = (target: SharedLink, label: string) => {
    const state = deleting?.code === target.code ? deleting.state : undefined
    return <>
      {state === 'asked' || state === 'yes'
        ? <View style={styles.confirm}>
          <Text style={[type.text.small, { color: p.ink }]}>{t('scripts.shortDeleteMessage')}</Text>
          <View style={styles.row}>
            <Button label={t('common.cancel')} onPress={() => setDeleting(undefined)} variant="text" surface="paper" />
            <Button label={label} onPress={() => void remove(target)} disabled={state === 'yes'} variant="danger" surface="paper" />
          </View>
        </View>
        : <Button label={label} onPress={() => setDeleting({ code: target.code, state: 'asked' })} variant="dangerText" surface="paper" />}
      {state === 'failed' ? <Text accessibilityRole="alert" style={[type.text.body, { color: p.danger }]}>{t('scripts.shortDeleteFailed')}</Text> : null}
    </>
  }

  // A link made before the script was edited still gives the script as it was. It is named here,
  // since this window is the one place it can be deleted from.
  const olderRow = older === undefined ? null : <>
    <Text style={[type.text.body, { color: p.ink }]}>{t('scripts.shortOlder', { code: spaced(older.code) })}</Text>
    {deleteRow(older, t('scripts.shortOlderDelete'))}
  </>
  const shortBlock = !short || shortLink === undefined ? <>
    <Text style={[type.text.body, { color: p.ink }]}>{t('scripts.shortLead', { host: isWeb ? window.location.host : '' })}</Text>
    <Button label={creating === 'yes' ? t('scripts.shortCreating') : t('scripts.shortCreate')} icon="link" onPress={() => void create()}
      disabled={creating === 'yes'} variant="primary" surface="paper" />
    {creating !== 'no' && creating !== 'yes' ? (
      <Text accessibilityRole="alert" style={[type.text.body, { color: p.danger }]}>{t(failureWords[creating])}</Text>
    ) : null}
    {olderRow}
  </> : <>
    <Text style={[type.text.body, { color: p.ink }]}>{t('scripts.shortCodeLead')}</Text>
    <Text accessibilityLabel={t('scripts.shortCodeLabel', { code: short.code.split('').join(' ') })}
      selectable style={[styles.code, tabular, { color: p.ink }]}>{spaced(short.code)}</Text>
    {visible ? (
      <Suspense fallback={null}>
        <ShareQr link={shortLink} label={t('scripts.qrLabel', { name: script.name })} tooLong="" />
      </Suspense>
    ) : null}
    <Button label={copied === 'yes' ? t('scripts.linkCopied') : t('scripts.copyLink')} icon={copied === 'yes' ? 'check' : 'link'} onPress={copy} variant="primary" surface="paper" />
    {copied === 'failed' ? (
      <View accessibilityRole="alert" style={styles.failed}>
        <Text style={[type.text.small, { color: p.inkMuted }]}>{t('scripts.copyFailed')}</Text>
        <Text selectable style={[type.text.small, styles.link, { color: p.ink }]}>{shortLink}</Text>
      </View>
    ) : null}
    {canShare ? <Button label={t('scripts.shareLink')} icon="share" onPress={share} surface="paper" /> : null}
    {deleteRow(short, t('scripts.shortDelete'))}
    {olderRow}
  </>

  return (
    <Sheet visible={visible} title={t('scripts.shareTitle')} onClose={close} closeLabel={t('common.close')}>
      {shortBlock}
      <View style={[styles.rule, { borderTopColor: p.inkMuted }]} />
      {canShareFile ? <Button label={t('scripts.shareFile')} icon="share" onPress={shareFile} surface="paper" /> : null}
      <Button label={t('scripts.export')} icon="script" onPress={onExport} surface="paper" />
    </Sheet>
  )
}

const styles = StyleSheet.create({
  code: { fontFamily: font.body.bold, fontSize: 36, lineHeight: 44, letterSpacing: 4, textAlign: 'center' },
  rule: { borderTopWidth: hairline },
  failed: { gap: space.xs },
  link: { wordBreak: 'break-all' } as object,
  confirm: { gap: space.sm },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.sm },
})
