import { useId } from 'react'

import { boardColours, themes } from '../../content'
import { Icon } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { BellTower, Fireflies, Lantern, Scenery, Starlight } from '../../ui/Scenery'
import { SectionTitle } from '../../ui/Section'
import { Switch } from '../../ui/Switch'
import { font, motion, space } from '../../ui/theme'
import { Village } from '../../ui/Village'
import type { SettingsView } from './useSettings'

export function BoardAppearance({ settings }: { readonly settings: SettingsView }) {
  const name = useId()
  const reduced = useReducedMotion()
  const { t, boardColour, setBoardColour, boardMotion, setBoardMotion } = settings
  const title = t('common.grimoireStyle')
  return (
    <section className="theme-selection">
      <style href="theme-selection" precedence="default">{css}</style>
      <SectionTitle label={title} />
      <p>{t('common.themeHint')}</p>
      <div role="radiogroup" className="theme-list" aria-label={title}>
        {boardColours.map(colour => (
          <label key={colour} data-landscape={themes[colour]}>
            <input type="radio" name={name} value={colour} checked={boardColour === colour} onChange={() => setBoardColour(colour)} />
            <Scenery className="theme-art">
              {themes[colour] === 'village' && <Village cover />}
              {themes[colour] === 'belfry' && <><Starlight /><BellTower /></>}
              {themes[colour] === 'woodland' && <><Lantern /><Lantern far /><Fireflies /></>}
            </Scenery>
            <span className="theme-mark" aria-hidden>
              {boardColour === colour && <Icon name="check" size={18} color="currentColor" />}
            </span>
            <span className="theme-name">{t(`common.theme_${themes[colour]}`)}</span>
          </label>
        ))}
      </div>
      <Switch label={t('common.boardMotion')} checked={!reduced && boardMotion} disabled={reduced} onChange={setBoardMotion} />
    </section>
  )
}

// Keep each panorama in its own colours. The shadow protects the name and the
// check on the left, while the skyline fills the remaining width.
const css = `
.theme-selection { display: grid; min-width: 0; gap: ${space.md}px; container-type: inline-size; align-content: start; }
.theme-selection p { margin: -5px 0 2px; color: var(--inkMuted); font: 15px/1.3 ${font.body.regular}; text-wrap: balance; }
.theme-list { display: grid; gap: 14px; }
.theme-list label {
  position: relative; display: flex; align-items: center; gap: clamp(9px, 3cqw, 16px);
  min-height: clamp(86px, 26cqw, 116px); box-sizing: border-box; padding: 14px 40% 14px 5%;
  color: #fff3d8; background: var(--shade); overflow: hidden; border-radius: 8px; isolation: isolate;
  cursor: pointer; box-shadow: 0 2px 5px #18092345;
}
.theme-list input {
  position: absolute; inset: 0; margin: 0; width: 100%; height: 100%;
  opacity: 0; cursor: inherit; z-index: 1; -webkit-tap-highlight-color: transparent;
}
.theme-list label::after {
  content: ''; position: absolute; inset: 4px; border: 1px solid #ffdc988c;
  border-radius: 5px; pointer-events: none;
}
.theme-list label:has(:checked) { outline: 2px solid var(--wine); outline-offset: 2px; }
.theme-list label:has(:checked)::after { border-color: #ffe3a0; }
.theme-list label:has(:focus-visible) { outline: 3px solid var(--ink); outline-offset: 4px; }
.theme-mark {
  display: grid; place-items: center; width: 22px; height: 22px; flex: none; border-radius: 50%;
  box-shadow: 0 0 0 1px #35162399; border: 1px solid #ffe3a7ae; color: var(--shade);
}
.theme-list :checked ~ .theme-mark { background: #ffe3a7; }
.theme-name { font: clamp(22px,7cqw,30px)/1.07 ${font.display.semibold}; text-shadow: 0 2px 4px #100713; overflow-wrap: anywhere; }
.theme-art::before, .theme-art::after, .theme-list label::before {
  content: ''; position: absolute; inset: 0; pointer-events: none;
}
.theme-list label::before { z-index: -1; background: linear-gradient(90deg, var(--shade) 2%, transparent 76%),
  linear-gradient(90deg, var(--shade) 16%, transparent 62%); }
.theme-art { z-index: -2; transition: filter ${motion.duration.tint}ms ease; }
@media (hover: hover) { .theme-list label:hover .theme-art { filter: brightness(1.16); } }
@media (prefers-reduced-motion: reduce) { .theme-art { transition: none; } }
[data-landscape=village] { --shade: #3b0d1f; }
/* The clock at x = 340 is 145 units right of the panorama's centre. */
.theme-art .village-panorama {
  inset: -3% auto auto calc(73% - 145 * 115cqh / 266); width: 160%; height: 115%; translate: -50% 0;
}
[data-landscape=belfry] { --shade: #101531; }
[data-landscape=belfry] .theme-art {
  background: url(/board/stars.svg) left top/330px, url(/board/hills.svg) center bottom / 100% 58% no-repeat,
    linear-gradient(#101831,#474d81 40%,#e89279 79%);
}
.theme-art .bell-tower { left: 76%; top: -4%; width: 154cqh; }
[data-landscape=belfry] .theme-art::after {
  background: url(/board/street.svg) calc(76cqw - 105px) bottom / 210px 32% repeat-x;
}
[data-landscape=woodland] { --shade: #06241f; }
[data-landscape=woodland] .theme-art {
  background: url(/board/firs.svg) center bottom/100% 85% no-repeat, url(/board/stars.svg) center/308px,
    radial-gradient(ellipse at 74% 62%,#bc9750,#205245 42%,#071619);
}
[data-landscape=woodland] .theme-art::before {
  background: url(/board/woodland.svg) center top / 100% 210% no-repeat;
  filter: hue-rotate(172deg) saturate(.72); opacity: .76;
}
.theme-art .lamp { left: 70%; --length: 54%; --light-width: 94cqh; }
.theme-art .lamp.far { left: 87%; --length: 38%; --light-width: 65cqh; }
.theme-art .fireflies { left: 54%; }
`
