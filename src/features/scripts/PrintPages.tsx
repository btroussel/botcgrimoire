import type { CSSProperties, ReactNode } from 'react'
import { Fragment, useEffect, useRef, useState } from 'react'

import { editionArt } from '../../content/generated/art'
import { useStore } from '../../store'
import type { Settings } from '../../store/settings'
import { abilityParts } from '../../ui/abilityParts'
import { artUri } from '../../ui/Art'
import { useEvilCopies, useHomebrew } from '../../ui/CharacterIcon'
import { artFor } from '../../ui/iconArt'
import type { NightOrderItem, ScriptSheetProps, ScriptSheetRow } from '../../ui/ScriptSheet'
import { nightMarkerArt } from '../../ui/scriptSheet/Reference'
import { velvetArt } from '../../ui/Velvet'
import { boundary, fitPaper } from './printLayout'

export type PrintableScript = Pick<ScriptSheetProps, 'author' | 'logo' | 'notice'> &
  Required<Pick<ScriptSheetProps, 'title' | 'teams' | 'counts' | 'nightOrders' | 'teensyville' | 'labels' | 'jinxes' | 'djinn' | 'rules'>>

type Design = NonNullable<Settings['printStyle']>
interface PageProps {
  sheet: PrintableScript
  design: Design
  border: NonNullable<Settings['printBorder']>
  back: NonNullable<Settings['printBack']>
  logo: string
  image: string | undefined
  onReady: (pages: number) => void
}

const Rule = ({ name }: { name: string }) =>
  <div className="rule"><i /><h3>{name}</h3><i /></div>

type Character = Pick<ScriptSheetRow, 'id' | 'team'>

const portrait = (r: Character) => (
  <img className="portrait" src={artFor(r.id, r.team, 'own')?.uri} data-fallback={artFor(r.team, r.team, 'own')?.uri} alt="" />
)

// An unreadable picture in a custom file should cost the picture, not the entire sheet.
async function prepareImage(img: HTMLImageElement, logo: string) {
  try {
    await img.decode()
  } catch (error) {
    const fallback = img.dataset.fallback ?? (img.getAttribute('src') === logo ? artUri(editionArt.custom!) : undefined)
    if (!fallback || !img.isConnected) throw error
    img.src = fallback
    await img.decode()
  }
}

// Keep punctuation and the first-night asterisk with the word they follow on narrow lines.
const ability = (value: string) => abilityParts(value.replace(/ ([*:;?!»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'))
  .map(({ setup, text }, i) => setup ? <b key={i}>{text}</b> : text)

const entry = (r: ScriptSheetRow) => (
  <div key={r.id} className={'entry ' + r.team} data-character={r.id}>
    {portrait(r)}
    <div className="text"><strong>{r.name}</strong><span>{ability(r.ability)}</span></div>
  </div>
)

function Characters({ sheet, rows }: { sheet: PrintableScript; rows: readonly ScriptSheetRow[] }) {
  const special = sheet.teams.filter(g => g.team === 'loric' || g.team === 'fabled').flatMap(g => g.rows)
  return <>
    {special.length > 0 && <aside>{special.map(r => <span key={r.id}>{portrait(r)}{r.name}</span>)}</aside>}
    <article className="main-roles">
      {sheet.teams.map(({ team, label }) => {
        const part = rows.filter(r => r.team === team)
        if (!part.length) return null
        const split = Math.ceil(part.length / 2)
        return <section className={'cluster ' + team} key={team}>
          <Rule name={label} />
          <div className="columns">
            <div className="roles">{part.slice(0, split).map(entry)}</div>
            {part.length > 1 && <div className="roles">{part.slice(split).map(entry)}</div>}
          </div>
        </section>
      })}
    </article>
  </>
}

const marker = (item: NightOrderItem) => {
  if (item.kind === 'character') return portrait(item)
  const source = nightMarkerArt[item.marker]
  return <img alt="" src={source === undefined ? undefined : artUri(source)} />
}

const sliceAt = (length: number, i: number, total: number) => Math.round(i * length / total)

function Night({ name, items, page, total, side }: {
  name: string; items: readonly NightOrderItem[]; page: number; total: number; side: 'first' | 'other'
}) {
  const start = sliceAt(items.length, page, total)
  const list = items.slice(start, sliceAt(items.length, page + 1, total))
  return <section className={'night ' + side} style={{ '--symbol': Math.min(8.35, 202 / list.length) + 'mm' } as CSSProperties}>
    <h3>{name}</h3>
    <div className="night-list">
      {list.map((item, i) => (
        <div key={i} className={'step ' + (item.kind === 'character' ? item.team : 'marker')}>
          {marker(item)}
          <span>{item.kind === 'character' ? item.name : item.label}</span>
        </div>
      ))}
    </div>
  </section>
}

function Counts({ sheet }: { sheet: PrintableScript }) {
  const { t } = useStore()
  const { counts, labels, teensyville } = sheet
  const columns = counts.players.filter(n => !teensyville || n <= 6)
  return <div className="counts">
    <Rule name={labels.counts} />
    <table aria-label={labels.counts}>
      <thead><tr><th scope="col">{t('history.players')}</th>{columns.map(n => <th scope="col" key={n}>{n}</th>)}</tr></thead>
      <tbody>{counts.rows.map(row => (
        <tr key={row.team} className={row.team}>
          <th scope="row">{row.label}</th>
          {columns.map((n, i) => <td key={n}>{row.by[i]}</td>)}
        </tr>
      ))}</tbody>
    </table>
  </div>
}

// Keep each pair with its rule, and repeat the band if a group crosses a page.
function references({ teams, jinxes, djinn, labels, rules }: PrintableScript) {
  const rows = new Map(teams.flatMap(g => g.rows.map(r => [r.id, r] as const)))
  const refs: { label: string; team: string; content: ReactNode }[] = []
  const pairs = jinxes.filter(j => rows.has(j.a) && rows.has(j.b))
  if (pairs.length) {
    const label = labels.jinxes
    refs.push({ label, team: 'fabled', content: entry({ id: 'djinn', team: 'fabled', ...djinn }) })
    for (const j of pairs) {
      const a = rows.get(j.a)!
      const b = rows.get(j.b)!
      refs.push({ label, team: 'fabled', content: (
        <div className="entry jinx">
          <div className="pair">{portrait(a)}{portrait(b)}</div>
          <div className="text"><strong>{a.name} · {b.name}</strong><span>{ability(j.reason)}</span></div>
        </div>
      ) })
    }
  }
  for (const team of ['fabled', 'loric', 'traveller']) {
    const group = teams.find(g => g.team === team)
    if (!group) continue
    for (const row of group.rows) {
      if (row.id === 'djinn' && pairs.length) continue
      refs.push({ label: group.label, team, content: entry(row) })
      if (row.id === 'bootlegger') {
        for (const rule of rules) {
          if (rule.trim()) refs.push({ label: labels.rules, team, content: <div className="entry"><div className="text">{rule}</div></div> })
        }
      }
    }
  }
  return refs
}

function CoverArt({ design, image, logo }: Pick<PageProps, 'design' | 'image' | 'logo'>) {
  if (design === 'classic') return <img alt="" className="custom-art" src={image ?? logo} />
  const base = design === 'village' ? '/board/roofs.svg' : design === 'woodland' ? null :
    artUri(velvetArt[design === 'dial' ? 'midnight' : 'plum'])
  return <>
    {base && <img alt="" className="coverbase" src={base} />}
    <img alt="" className="coverart" src={'/print/' + design + '-cover.svg'} />
    {image ? <img alt="" className="custom-art" src={image} /> : <>
      <img alt="" className="coverart" src={'/print/' + design + '-motif.svg'} />
      {design === 'damask' && <img className="coverlogo" alt="" src={logo} />}
    </>}
  </>
}

export function PrintPages({ sheet, design, border, back, logo, image, onReady }: PageProps) {
  useHomebrew()
  useEvilCopies()
  const { title, author, labels, nightOrders } = sheet
  const container = useRef<HTMLDivElement>(null)
  const roles = sheet.teams.filter(g => ['townsfolk', 'outsider', 'minion', 'demon'].includes(g.team)).flatMap(g => g.rows)
  const refs = references(sheet)
  const longest = Math.max(nightOrders.first.length, nightOrders.other.length)
  const [fronts, setFronts] = useState(back === 'only' ? 0 : Math.max(1, Math.ceil(roles.length / 46)))
  const [aids, setAids] = useState(back === 'only' || back === 'aid' ? Math.max(1, Math.ceil(longest / 32), Math.ceil(refs.length / 20)) : 0)
  const count = fronts * (back === 'cover' ? 2 : 1) + aids
  const maximum = Math.max(longest, refs.length)
  useEffect(() => {
    const pages = container.current!
    let active = true
    // Do not enable Print until both the actual font metrics and the pictures are ready.
    void document.fonts.ready.then(async () => {
      if (!active) return
      const fit = fitPaper(pages)
      if (!fit.titles || (!fit.front && fronts >= roles.length) || (!fit.aid && aids >= maximum)) {
        onReady(-1)
        return
      }
      if (!fit.front) setFronts(fronts + 1)
      if (!fit.aid) setAids(aids + 1)
      if (!fit.front || !fit.aid) return
      await Promise.all(Array.from(pages.querySelectorAll('img'), img => prepareImage(img, logo)))
      if (active) onReady(count)
    }).catch(() => { if (active) onReady(-1) })
    return () => { active = false }
  }, [aids, count, fronts, logo, maximum, onReady, roles.length])

  const heading = (kind: string) => (
    <div className={kind}>
      <div className="over">Blood on the Clocktower</div>
      <h2>{title}</h2>
      {kind !== 'ident' && author && <div className="author">{author}</div>}
    </div>
  )
  const leaf = (kind: 'front' | 'aid' | 'cover', index: number, total: number, content: ReactNode) => (
    <div className="proof" key={kind + index}>
      <div className={'leaf ' + kind + ' ' + design}>
        {border === 'ornate' && <img alt="" className="frame" src={'/print/' + (design === 'classic' ? 'village' : design) + '-frame.svg'} />}
        {border === 'fine' && <div className="frame fine" />}
        {content}
        {kind === 'cover' ? <div className="imprint">{labels.credit}</div> :
          <footer><span>{labels.credit}</span>{total > 1 && <span>{index + 1} / {total}</span>}<b>* {labels.footnote}</b></footer>}
      </div>
    </div>
  )
  return <div ref={container} className="print-pages">
    {Array.from({ length: fronts }, (_, i) => (
      <Fragment key={i}>
        {leaf('front', i, fronts, <>
          <header>
            {design !== 'classic' && <img alt="" className="banner" src={'/print/' + design + '-heading.svg'} />}
            <div className="badge"><img alt="" src={logo} className="script-logo" /></div>
            {heading('titling')}
          </header>
          <Characters sheet={sheet} rows={roles.slice(boundary(roles, i, fronts), boundary(roles, i + 1, fronts))} />
        </>)}
        {back === 'cover' && leaf('cover', i, fronts, <>
          <CoverArt design={design} logo={logo} image={image} />
          {heading('covertitle')}
        </>)}
      </Fragment>
    ))}
    {Array.from({ length: aids }, (_, i) => {
      const batch = refs.slice(sliceAt(refs.length, i, aids), sliceAt(refs.length, i + 1, aids))
      const art = image ?? (design === 'classic' ? undefined : '/print/' + design + '-window.svg')
      return leaf('aid', i, aids, <div className="reverse">
        <Night items={nightOrders.first} page={i} total={aids} name={labels.firstNight} side="first" />
        <article className={'center' + (sheet.teensyville ? ' small-table' : '')}>
          {heading('ident')}
          {batch.length === 0 && <div className="signed"><img src={logo} alt="" />{author}</div>}
          <div className="illbox">
            {art && <img alt="" className="ill" src={art} />}
            {!image && design === 'damask' && <img alt="" className="crestlogo" src={logo} />}
          </div>
          <div className="visitors">
            {batch.map(({ label, team, content }, j) => <div className={team} key={j}>
              {label !== batch[j - 1]?.label && <Rule name={label} />}
              {content}
            </div>)}
          </div>
          <Counts sheet={sheet} />
        </article>
        <Night items={nightOrders.other} page={i} total={aids} name={labels.otherNights} side="other" />
      </div>)
    })}
  </div>
}
