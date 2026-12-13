// Measure the same A4 boxes we print. A scale on their parent is only for the screen.
const mm = 96 / 25.4
const bounds = (el: Element) => el.getBoundingClientRect()
const all = (root: Element, selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector))
const child = (root: Element, selector: string) => root.querySelector<HTMLElement>(selector)!

function fitTitle(title: HTMLElement, height: number) {
  const name = child(title, 'h2')
  const over = child(title, '.over')
  const author = title.querySelector<HTMLElement>('.author')
  over.hidden = false
  name.style.fontSize = ''
  if (author) author.style.fontSize = ''
  const fits = () => bounds(title).height <= height * mm && title.scrollWidth <= title.clientWidth + 1
  if (fits()) return true
  const initial = parseFloat(getComputedStyle(name).fontSize) * .75
  let ceiling = Math.floor(initial)
  for (const min of [17, 10]) {
    if (fits()) return true
    let hi = ceiling
    let lo = min
    let best = -1
    let applied = -1
    if (hi >= lo) {
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        name.style.fontSize = mid + 'pt'
        applied = mid
        if (fits()) { best = mid; lo = mid + 1 }
        else hi = mid - 1
      }
      if (best !== -1) {
        if (applied !== best) name.style.fontSize = best + 'pt'
        return true
      }
      if (applied !== min) name.style.fontSize = min + 'pt'
      ceiling = min
    }
    if (fits()) return true
    over.hidden = true
  }
  if (author) author.style.fontSize = '8.1pt'
  return fits()
}

function fitCharacters(page: HTMLElement) {
  const area = child(page, '.main-roles')
  const strip = page.querySelector('aside')
  area.style.top = strip ? (39.6 * mm + bounds(strip).height) + 'px' : ''
  const sections = all(area, '.cluster')
  if (!sections.length) return true
  const space = bounds(area).height
  const count = all(area, '.entry').length
  const lines = sections.reduce((n, section) => n + child(section, '.roles').childElementCount, 0)
  // Put the name and ability on one line before reducing the type further.
  for (const inline of [false, true]) {
    page.classList.toggle('inline', inline)
    const start = inline ? 96 : count < 17 ? 125 : 101
    const min = inline ? 81 : 89
    const measure = (tenths: number): boolean => {
      const size = tenths / 10
      page.style.setProperty('--gap', '0px')
      page.style.setProperty('--body', size + 'pt')
      page.style.setProperty('--pic', Math.max(9.7, (inline ? 1.19 : 1.32) * size) + 'mm')
      const used = sections.reduce((n, section) => n + bounds(section).height, 0)
      if (used > space - 5) return false
      page.style.setProperty('--gap', Math.min(11 * mm, (space - used - 5) / lines) + 'px')
      if (bounds(sections[sections.length - 1]!).bottom <= bounds(area).bottom) return true
      page.style.setProperty('--gap', '0px')
      return false
    }
    if (measure(start)) return true
    let lo = min, hi = start - 1, best = -1, last = start
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      last = mid
      if (measure(mid)) { best = mid; lo = mid + 1 }
      else hi = mid - 1
    }
    if (best !== -1) {
      if (last !== best) measure(best)
      return true
    }
    if (last !== min) measure(min)
  }
  return false
}

function fitReferences(page: HTMLElement) {
  const centre = child(page, '.center')
  const box = child(centre, '.illbox')
  const table = child(centre, 'table')
  const limit = bounds(child(page, '.reverse')).bottom + .5
  box.hidden = false
  for (const size of [9.5, 9, 8.5, 8.1]) {
    centre.style.setProperty('--ref', size + 'pt')
    centre.style.setProperty('--port', size * 1.1 + 'mm')
    centre.style.setProperty('--pad', Math.max(.5, (size - 8.1) * 1.3) + 'mm')
    centre.style.setProperty('--head', (size - 1.6) + 'mm')
    if (bounds(table).bottom <= limit && bounds(box).height > 31 * mm) break
  }
  if (bounds(box).height < 11 * mm) box.hidden = true
  return all(page, 'table, .night-list').every(el => bounds(el).bottom <= limit)
}

// Night orders and references may need more sheets even when the roles fit on one.
export function fitPaper(root: HTMLElement) {
  root.classList.add('measuring')
  try {
    const titles = all(root, '.titling, .ident, .covertitle').every(el =>
      fitTitle(el, el.classList.contains('titling') ? 21 : el.classList.contains('ident') ? 27 : 49))
    const front = all(root, '.front').every(fitCharacters)
    const aid = all(root, '.aid').every(fitReferences)
    return { titles, front, aid }
  } finally {
    root.classList.remove('measuring')
  }
}

// The same boundary ends one page and starts the next. Prefer a nearby change of team.
export function boundary(rows: readonly { readonly team: string }[], page: number, pages: number) {
  const at = Math.round(page * rows.length / pages)
  if (page > 0 && page < pages && rows.length / pages >= 12) {
    for (const delta of [0, 1, -1, 2, -2]) {
      const i = at + delta
      if (rows[i]?.team !== rows[i - 1]?.team) return i
    }
  }
  return at
}
