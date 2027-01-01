// A link as a QR code, for a script to share or a town to join (docs/app.md). Black on white in every theme, since a
// camera reads contrast, with the four-module quiet zone the standard asks for. Drawn as plain
// SVG: crisp edges keep the joins between modules from showing as faint lines when scaled.
import { encodeQR } from 'qr'
import { memo, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { palette, radius, type } from './theme'

export type QrModules = readonly (readonly boolean[])[]

// The modules for the text, or nothing when it is past what one code holds: about 2,300
// characters at the medium correction level, which survives glare on a phone screen.
export const qrModules = (text: string): QrModules | undefined => {
  try {
    return encodeQR(text, 'raw', { ecc: 'medium', border: 4 })
  } catch {
    return undefined
  }
}

// One path for the whole code, each row's dark runs as rectangles.
const qrPath = (modules: QrModules): string => {
  let d = ''
  modules.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue
      const start = x
      while (row[x + 1]) x++
      d += `M${start} ${y}h${x + 1 - start}v1h${start - x - 1}z`
    }
  })
  return d
}

export const QrCode = memo(function QrCode({ modules, label }: { readonly modules: QrModules; readonly label: string }) {
  const n = modules.length
  const d = useMemo(() => qrPath(modules), [modules])
  return (
    <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges" style={{ display: 'block', width: '100%', height: 'auto' }}>
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  )
})

// Encodes and renders a link's QR code inside this lazy chunk so ShareScript never imports `qr` eagerly.
export const ShareQr = memo(function ShareQr({ link, label, tooLong, fill = false }: {
  readonly link: string
  readonly label: string
  readonly tooLong: string
  readonly fill?: boolean // as wide as the window, for a code read from across the table
}) {
  const modules = useMemo(() => qrModules(link), [link])
  if (!modules) return <Text style={[type.text.body, { color: palette.inkMuted }]}>{tooLong}</Text>
  return (
    <View style={[styles.code, fill ? null : { maxWidth: Math.max(240, modules.length * 3) }]}>
      <QrCode modules={modules} label={label} />
    </View>
  )
})

const styles = StyleSheet.create({
  // A phone camera reads a short link's code at 240 points from arm's length; a longer link
  // keeps three points a module, within the window's width.
  code: { width: '100%', alignSelf: 'center', borderRadius: radius.control, overflow: 'hidden' },
})
