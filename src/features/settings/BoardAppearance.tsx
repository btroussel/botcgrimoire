import { useId, useRef } from 'react'

import { boardColours, boardScenes } from '../../content'
import { BoardBackground } from '../../ui/BoardBackground'
import { IconButton } from '../../ui/Button'
import { Icon } from '../../ui/icons'
import { useReducedMotion } from '../../ui/motion'
import { Section, SectionTitle } from '../../ui/Section'
import { Switch } from '../../ui/Switch'
import { focusRing, font, motion, palette, radius, space, touch } from '../../ui/theme'
import { Token } from '../../ui/Token'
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
      <div className="settings-caption">
        <SectionTitle label={t('common.boardBackground')} />
        <span aria-live="polite">{t(`common.scene_${s.boardScene}`)}</span>
      </div>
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
        {/* Show contrast against the cloth without revealing anything from a live game. */}
        {s.boardScene === 'velvet' && (
          <div className="settings-sample" aria-hidden>
            <Token size={72} character="ravenkeeper" />
            <Token size={84} character="imp" />
            <Token size={72} character="fortuneteller" />
          </div>
        )}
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
// the lanterns hang from its top and the dial stays centred between the arrows.
const css = `
.settings-appearance { display: grid; gap: ${space.md}px; min-width: 0; container-type: inline-size; }
.settings-caption { display: flex; align-items: center; gap: ${space.md}px; }
.settings-caption > :first-child { flex: 1; }
.settings-caption > span { font: 15px/20px ${font.body.bold}; color: ${palette.inkMuted}; text-align: right; }
.settings-panorama {
  position: relative; overflow: hidden; isolation: isolate; border-radius: ${radius.tile}px;
  display: flex; justify-content: space-between; align-items: center; padding: 0 ${space.xs}px;
  height: clamp(144px, 46cqw, 216px); color: ${palette.text}; background: ${palette.felt};
}
.settings-art { position: absolute; inset: 0; touch-action: pan-y pinch-zoom; filter: brightness(1.13); }
.settings-art .board-scene { opacity: .985; }
.settings-art .board-scene::after { opacity: .63; }
.settings-art .board-scene[data-scene="roofs"] { top: auto; height: 243%; bottom: -20%; }
.settings-art .board-scene[data-scene="woodland"] { height: 351%; }
/* The near lantern must hang below the arrow even on a 320px phone. */
.settings-art .board-bough:not(.board-far) .board-lantern { min-height: 90px; }
.settings-art .board-scene[data-scene="dial"] { inset: -30% 0 -50%; }
.settings-art::after {
  content: ''; position: absolute; inset: 0;
  background: linear-gradient(transparent 62%, #140814bb);
}
.settings-sample {
  display: flex; align-items: center; pointer-events: none; position: absolute;
  left: 50%; top: calc(50% - 13px); transform: translate(-50%, -50%);
}
.settings-sample > :first-child { transform: rotate(-16deg); }
.settings-sample > :last-child { transform: rotate(16deg); }
.settings-sample > :nth-child(2) { z-index: 1; margin: 0 -12px; transform: translateY(7px); }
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
  background: ${palette.text}; border-color: ${palette.text}; box-shadow: 0 0 0 2px #241022, 0 0 0 3px ${palette.text};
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
.settings-cloth > div { transform: scale(8); filter: brightness(1.35); }
.settings-cloth svg { position: relative; }
.settings-colours :checked + span { box-shadow: 0 0 0 2px ${palette.parchment}, 0 0 0 4px ${palette.wine}; }
.settings-appearance .grimoire-switch { border-top: 1px solid ${palette.parchmentShade}; border-radius: 0; min-height: 52px; }
@media (hover: hover) {
  .settings-diamonds label:hover span { border-color: ${palette.text}; }
  .settings-colours label:hover { color: ${palette.wine}; }
}
@media (prefers-reduced-motion: no-preference) {
  .settings-art .board-scene { animation: settings-reveal ${motion.duration.tint}ms ${motion.css.ease}; }
}
@keyframes settings-reveal { from { opacity: 0; } }
`
