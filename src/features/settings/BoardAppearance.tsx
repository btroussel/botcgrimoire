import { useId, useRef } from 'react'

import { boardColours, boardScenes } from '../../content'
import { BoardBackground } from '../../ui/BoardBackground'
import { IconButton } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { Section } from '../../ui/Section'
import { Switch } from '../../ui/Switch'
import { focusRing, font, motion, palette, radius, space, touch } from '../../ui/theme'
import { Velvet } from '../../ui/Velvet'
import type { SettingsView } from './useSettings'

export const BoardAppearance = ({ settings: s }: { readonly settings: SettingsView }) => {
  const { t } = s
  const sceneName = useId()
  const colourName = useId()
  const start = useRef<{ id: number; x: number; y: number } | null>(null)
  const reduced = useReducedMotion()
  const canAnimate = s.boardScene !== 'velvet' && !reduced
  const change = (step: number) => {
    const index = boardScenes.indexOf(s.boardScene)
    s.setBoardScene(boardScenes[(index + step + boardScenes.length) % boardScenes.length]!)
  }

  return (
    <div className="settings-appearance">
      <style href="settings-appearance" precedence="default">{css}</style>
      <div className="settings-panorama">
        <div className="settings-art" aria-hidden
          onPointerDown={e => {
            if (e.isPrimary && e.button === 0) {
              start.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
              e.currentTarget.setPointerCapture(e.pointerId)
            }
          }}
          onPointerCancel={() => { start.current = null }}
          onPointerUp={e => {
            const from = start.current
            if (from?.id !== e.pointerId) return
            start.current = null
            const dx = e.clientX - from.x
            if (Math.abs(dx) >= touch && Math.abs(dx) > 1.5 * Math.abs(e.clientY - from.y)) change(dx < 0 ? 1 : -1)
          }}>
          <BoardBackground key={s.boardScene} colour={s.boardColour} scene={s.boardScene} animate={canAnimate && s.boardMotion} />
        </div>
        <div className="settings-caption">
          <h2>{t('common.boardBackground')}</h2>
          <div aria-live="polite">{t(`common.scene_${s.boardScene}`)}</div>
        </div>
        <IconButton icon="back" label={t('common.scenePrevious')} onPress={() => change(-1)} />
        <IconButton icon="chevronRight" label={t('common.sceneNext')} onPress={() => change(1)} />
        <div className="settings-diamonds" role="radiogroup" aria-label={t('common.boardBackground')}>
          {boardScenes.map(scene => (
            <label key={scene} title={t(`common.scene_${scene}`)}>
              <input type="radio" name={sceneName} aria-label={t(`common.scene_${scene}`)}
                checked={s.boardScene === scene} onChange={() => s.setBoardScene(scene)} />
              <span />
            </label>
          ))}
        </div>
      </div>
      <Section label={t('common.grimoireStyle')}>
        <div className="settings-colours" role="radiogroup" aria-label={t('common.grimoireStyle')}>
          {boardColours.map(colour => (
            <label key={colour}>
              <input type="radio" name={colourName} checked={s.boardColour === colour} onChange={() => s.setBoardColour(colour)} />
              <span className="settings-cloth">
                <Velvet colour={colour} />
                {s.boardColour === colour && <Icon name="check" size={18} color={palette.text} />}
              </span>
              {t(`common.velvet_${colour}`)}
            </label>
          ))}
        </div>
      </Section>
      <Switch label={t('common.boardMotion')} checked={canAnimate && s.boardMotion} disabled={!canAnimate} onChange={s.setBoardMotion} />
    </div>
  )
}

// Crop the same scene the board paints. The rooftops sit at the foot of the drawing,
// the lanterns hang from its top and the dial stays centred under the caption.
const css = `
.settings-appearance { display: grid; gap: ${space.lg}px; container-type: inline-size; }
.settings-panorama {
  position: relative; overflow: hidden; isolation: isolate; border-radius: ${radius.tile}px;
  display: flex; justify-content: space-between; align-items: center; padding: 0 ${space.xs}px;
  height: clamp(208px, 64cqw, 252px); color: ${palette.text}; background: ${palette.felt};
}
.settings-art { position: absolute; inset: 0; touch-action: pan-y pinch-zoom; filter: brightness(1.13); }
.settings-art .board-scene { opacity: .985; }
.settings-art .board-scene::after { opacity: .63; }
.settings-art .board-scene[data-scene="roofs"] { top: auto; height: 243%; bottom: -27%; }
.settings-art .board-scene[data-scene="woodland"] { height: 351%; }
/* The near lantern must hang below the arrow even on a 320px phone. */
.settings-art .board-bough:not(.board-far) .board-lantern { min-height: 90px; }
.settings-art .board-scene[data-scene="dial"] { inset: -30% 0 -50%; }
.settings-art::after {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(#1b081e8c, transparent 43%, transparent 73%, #140814c9);
}
.settings-caption {
  position: absolute; inset: ${space.lg}px ${space.md}px auto; pointer-events: none; user-select: none;
  text-shadow: 0 2px 6px #160619, 0 1px 14px #160619; text-align: center;
  font: 31px/1.1 ${font.display.bold};
}
.settings-caption h2 {
  display: flex; align-items: center; justify-content: center; gap: 10px; margin: 0 0 ${space.xs}px;
  font: 12px/16px ${font.body.bold}; letter-spacing: 1.8px; text-transform: uppercase; color: #ffce82;
}
.settings-caption h2::before, .settings-caption h2::after {
  content: ''; width: clamp(12px, 50cqw - 122px, 42px); height: 1px; background: linear-gradient(to right, transparent, currentColor);
}
.settings-caption h2::after { transform: rotate(180deg); }
.settings-panorama [role="button"] { filter: drop-shadow(0 1px 4px #180819); }
.settings-diamonds { display: flex; position: absolute; bottom: 0; left: 50%; transform: translateX(-50%); }
.settings-appearance [role="radiogroup"] label {
  position: relative; display: flex; flex-direction: column; align-items: center;
  cursor: pointer; -webkit-tap-highlight-color: transparent; border-radius: ${radius.control}px;
}
.settings-appearance input[type="radio"] { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; z-index: 1; cursor: inherit; }
.settings-appearance [role="radiogroup"] label:has(:focus-visible) {
  outline: ${focusRing.width}px solid currentColor; outline-offset: -${focusRing.width}px;
}
.settings-diamonds label { width: ${touch}px; height: ${touch}px; justify-content: center; }
.settings-diamonds span {
  width: 9px; height: 9px; box-sizing: border-box; transform: rotate(45deg);
  border: 1px solid ${palette.muted}; background: #210f20af;
}
.settings-diamonds :checked + span {
  background: #ffda92; border-color: #ffda92; box-shadow: 0 0 0 2px #241022, 0 0 0 3px #ffda92;
}
.settings-colours { display: grid; grid-template-columns: repeat(4, 1fr); gap: ${space.xs}px; }
.settings-colours label {
  gap: ${space.sm}px; padding: ${space.xs}px 0; white-space: nowrap; text-align: center;
  color: ${palette.ink}; font: clamp(13px, 4.2cqw, 15px)/1.15 ${font.body.regular};
}
.settings-colours label:has(:checked) { color: ${palette.wine}; font-family: ${font.body.bold}; }
.settings-cloth {
  position: relative; overflow: hidden; pointer-events: none; width: ${touch}px; height: ${touch}px; border-radius: 50%;
  display: grid; place-items: center; box-shadow: 0 1px 2px #18080865;
}
.settings-cloth > div { filter: brightness(1.45); }
.settings-cloth::before {
  content: ''; position: absolute; inset: 0; z-index: 1;
  background: radial-gradient(ellipse at 30% 0%, #fff8e522, transparent 60%);
}
.settings-cloth svg { position: relative; }
.settings-colours :checked + span { box-shadow: 0 0 0 2px ${palette.parchment}, 0 0 0 4px ${palette.wine}; }
.settings-appearance .grimoire-switch { border: 0; border-top: 1px solid ${palette.parchmentShade}; border-radius: 0; padding: ${space.md}px 0 0; }
@media (hover: hover) {
  .settings-diamonds label:hover span { border-color: ${palette.text}; }
  .settings-colours label:hover { color: ${palette.wine}; }
}
@media (prefers-reduced-motion: no-preference) {
  .settings-art .board-scene { animation: settings-reveal ${motion.duration.tint}ms ${motion.css.ease}; }
}
@keyframes settings-reveal { from { opacity: 0; } }
`
