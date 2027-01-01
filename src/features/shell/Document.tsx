import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html'
import { cloneElement } from 'react'
import type { PropsWithChildren } from 'react'

import { homeLocalePayload, homeLocaleScriptId, t as translate } from '../../content'
import type { Translate } from '../../content'
import { defaultFelt, focusRing, motion, palette } from '../../ui/theme'
import { homeOf } from './homePages'
import { pageTags } from './pageTags'

// Every control dips at once under a finger and eases back on release, a token's press scale
// included; reduced motion keeps the colour and opacity and drops the scale. :where keeps the
// rule below any transition a piece sets itself.
const release = `${motion.duration.release}ms ${motion.css.ease}`
const pressCss = `
:where([role="button"]) {
  transition: opacity ${release}, background-color ${release}, box-shadow ${release}, border-color ${release}, transform ${release};
}
:where([role="button"]):active { transition-duration: 0ms; }
@media (prefers-reduced-motion: reduce) {
  :where([role="button"]) { transition-property: opacity, background-color, box-shadow, border-color; }
}
`
// Keep the paper and the dimming of the board independent. Only the paper moves.
// A shade with an explicit colour owns its animation, as the end of the game does.
// A browser without starting-style opens the window at rest.
const windowCss = `
[data-shade=""] { position: absolute; inset: 0; }
[data-shade][aria-hidden="true"] { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
[data-surface], [data-shade=""] {
  transition: opacity ${motion.duration.mark}ms ${motion.css.ease}, transform ${motion.duration.sheetIn}ms ${motion.css.ease};
}
:where([data-surface], [data-shade=""])[data-closing="true"] {
  opacity: 0;
  transition-duration: ${motion.duration.sheetOut}ms;
  transition-timing-function: linear, ${motion.css.easeIn};
}
[data-closing="true"], [data-closing="true"] * { pointer-events: none !important; }
@starting-style {
  [data-surface], [data-shade=""] { opacity: 0; }
}
@media (prefers-reduced-motion: no-preference) {
  [data-surface="drawer"][data-closing="true"] { transform: translateY(12px); }
  @starting-style {
    [data-surface="dialog"] { transform: translateY(6px) scale(.98); }
    [data-surface="drawer"] { transform: translateY(24px); }
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-surface], [data-shade=""] { transition: opacity ${motion.duration.fade}ms linear; }
}
`

// A board menu fades out when it closes by any path, a tap outside and Escape included, which no
// script sees. It opens by script, so only the way out is here, and a closing menu takes no taps.
// A browser without discrete transitions hides it at once. One without popovers, iOS before 17,
// would draw every menu open, so the menus' own mark shows and hides them there (ui/popover.tsx).
const fade = `${motion.duration.fade}ms linear`
const popoverCss = `
[popover] { transition: opacity ${fade}, overlay ${fade} allow-discrete, display ${fade} allow-discrete; }
[popover]:not(:popover-open) { opacity: 0; pointer-events: none; }
@supports not selector(:popover-open) {
  [popover]:not([data-open]) { display: none; }
  [popover] { z-index: 40; }
}
`
const focusCss = `
[data-focus] { outline: none; }
[data-focus="felt"]:focus-visible { outline: ${focusRing.width}px solid ${palette.accent}; outline-offset: ${focusRing.offset}px; }
[data-focus="paper"]:focus-visible { outline: ${focusRing.width}px solid ${palette.ink}; outline-offset: ${focusRing.offset}px; }
`

// Chrome on Android draws a page that asks for cover under the gesture bar, and with its keyboard
// up it then reports the visible view too tall by that bar's height, so whatever stands on the
// keyboard is cut off behind it. A browser tab there has no notch to cover, so the page takes the
// request back before its first layout. iOS keeps it for the status bar and the home indicator.
const androidViewport = `if (/Android/.test(navigator.userAgent)) {
  var meta = document.querySelector('meta[name="viewport"]')
  meta.content = meta.content.replace(', viewport-fit=cover', '')
}`

// The exported page, before the store loads: a Home reads in its own language and every other
// route in English. Every bundled language reads left to right. The page tags carry the mark Head
// puts on its own, so the navigator's Head takes them over after load instead of adding a second
// set. The context's nodes hold the bundle, its styles and the hydration flag.
export const Document = ({ children, pathname = '' }: PropsWithChildren<{ readonly pathname?: string }>) => {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } = useServerDocumentContext()
  const locale = homeOf(pathname) ?? 'en'
  const t: Translate = (key, values) => translate(locale, key, values)
  const embeddedLocale = homeLocalePayload(locale)
  return (
    <html {...htmlAttributes} lang={locale} dir="ltr">
      <head>
        <meta charSet="utf-8" />
        {/* The keyboard shrinks only the visible view, so the page and the seating ring keep their size. */}
        <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, viewport-fit=cover, interactive-widget=resizes-visual" />
        <script dangerouslySetInnerHTML={{ __html: androidViewport }} />
        <meta name="theme-color" content={defaultFelt} />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-icon.png" />
        {/* Search results show a site icon only at a multiple of 48 pixels, which the favicon is not. */}
        <link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png" />
        <ScrollViewStyleReset />
        {/* Edge controls must not enlarge the mobile viewport. Content scrolls inside the app.
            The body clips rather than hides: a hidden box still scrolls when a control past its
            edge is brought into view, which moved the whole board over by the drawer handle's
            overhang. Manipulation stops a quick second tap on a stepper from zooming the page,
            while pinch zoom still works. A drag or long press would otherwise select headings and
            labels like a web page, so only text fields keep selection. */}
        <style>{`
          html { overflow: hidden; background: ${palette.felt}; }
          body { overflow: clip; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
          input, textarea { -webkit-user-select: text; user-select: text; -webkit-touch-callout: default; }
          * { scrollbar-width: none !important; }
          *::-webkit-scrollbar { display: none; }
          :where([role="button"], button, label, input, select, textarea, a) { touch-action: manipulation; }
        ${pressCss}${windowCss}${popoverCss}${focusCss}`}</style>
        {pageTags(pathname, t).map((tag) => cloneElement(tag, { 'data-rh': 'true' }))}
        {embeddedLocale ? <script id={homeLocaleScriptId} type="application/json" dangerouslySetInnerHTML={{ __html: embeddedLocale }} /> : null}
        {headNodes}
      </head>
      <body {...bodyAttributes}>{children}{bodyNodes}</body>
    </html>
  )
}
