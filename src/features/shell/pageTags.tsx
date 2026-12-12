// A page's search and sharing tags. The document writes them into the static export, where search
// engines and link previews read them, and the navigator's Head keeps them in step with the chosen
// language and the board's phase after load.
import type { ReactElement } from 'react'

import { appNames, locales } from '../../content'
import type { Translate } from '../../content'
import { homePath } from '../../ui/homePath'
import { homeOf, searchLanguage, site } from './homePages'

// Search engines show this name for the whole site, from the root's structured data. One name
// covers every Home, so a language that names the app its own way offers that as an alternate.
const name = appNames.en
const alternateName = [...new Set(locales.map((l) => appNames[l]))].filter((n) => n !== name)
const siteData = JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebSite', name, ...(alternateName.length ? { alternateName } : {}), url: `${site}/` })
// Left to choose, a search result's thumbnail took the largest picture Home draws: a blank token
// disc. The square board reads at thumbnail size, which the wide sharing image with its text does not.
const pageData = (url: string) => JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', url, primaryImageOfPage: `${site}/search.jpg` })

// Head takes only plain tags, so this is a list rather than a component. A board in play titles
// the document with its phase, and a saved game's page with its script.
export const pageTags = (pathname: string, t: Translate, phase?: string): ReactElement<Record<string, unknown>>[] => {
  // Each language's Home is a search entry; every other route is a working screen.
  const page = homeOf(pathname)
  const home = page !== undefined
  const app = t('common.appName')
  const searchTitle = `${app} | ${t('common.tagline')}`
  const title = phase !== undefined ? t('common.documentTitle', { phase, app }) : home ? searchTitle : app
  const description = t('common.seoDescription')
  const boardAlt = t('home.boardAlt')
  const url = site + homePath(page ?? 'en')
  return [
    <title key="title">{title}</title>,
    <meta key="description" name="description" content={description} />,
    <meta key="robots" name="robots" content={home ? 'index, follow' : 'noindex, follow'} />,
    ...(home ? [
      <link key="canonical" rel="canonical" href={url} />,
      // Every Home names each language's Home, its own included, and the root for any other.
      ...locales.map((l) => <link key={`alternate-${l}`} rel="alternate" hrefLang={searchLanguage(l)} href={site + homePath(l)} />),
      <link key="alternate-default" rel="alternate" hrefLang="x-default" href={`${site}/`} />,
      <script key="page" type="application/ld+json">{pageData(url)}</script>,
    ] : []),
    ...(page === 'en' ? [<script key="site" type="application/ld+json">{siteData}</script>] : []),
    <meta key="og:type" property="og:type" content="website" />,
    <meta key="og:site_name" property="og:site_name" content={app} />,
    <meta key="og:title" property="og:title" content={searchTitle} />,
    <meta key="og:description" property="og:description" content={description} />,
    <meta key="og:url" property="og:url" content={url} />,
    // A board in play, at the size link previews draw large.
    <meta key="og:image" property="og:image" content={`${site}/share.jpg`} />,
    <meta key="og:image:width" property="og:image:width" content="1200" />,
    <meta key="og:image:height" property="og:image:height" content="630" />,
    <meta key="og:image:alt" property="og:image:alt" content={boardAlt} />,
    <meta key="twitter:card" name="twitter:card" content="summary_large_image" />,
    <meta key="twitter:title" name="twitter:title" content={searchTitle} />,
    <meta key="twitter:description" name="twitter:description" content={description} />,
    <meta key="twitter:image" name="twitter:image" content={`${site}/share.jpg`} />,
    <meta key="twitter:image:alt" name="twitter:image:alt" content={boardAlt} />,
  ]
}
