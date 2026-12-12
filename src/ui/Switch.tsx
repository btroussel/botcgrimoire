// The row is the label and the whole row takes the tap. A native checkbox with the switch role
// underneath, so the keyboard, the screen reader and the form state are the browser's own and
// only the drawing is ours.
import { border, focusRing, hoverWash, motion, palette, radius, space, touch, type } from './theme'

export const Switch = ({ label, checked, onChange, disabled, surface = 'paper' }: {
  readonly surface?: 'paper' | 'felt'
  readonly label: string
  readonly checked: boolean
  readonly onChange: (checked: boolean) => void
  readonly disabled?: boolean
}) => (
  <>
    <style href="grimoire-switch" precedence="default">{css}</style>
    <label className="grimoire-switch" data-surface-colour={surface}>
      <span className="grimoire-switch-label">{label}</span>
      <input type="checkbox" role="switch" className="grimoire-switch-input" checked={checked} disabled={disabled}
        onChange={(event) => onChange(event.target.checked)} />
    </label>
  </>
)

const css = `
  .grimoire-switch {
    --label: ${palette.ink}; --track: ${palette.inkMuted}; --on: ${palette.wine}; --knob: ${palette.parchment};
    display: flex; align-items: center; gap: ${space.md}px; min-height: ${touch + space.sm}px;
    padding: ${space.xs}px ${space.md}px; cursor: pointer; border-radius: ${radius.control}px;
    background-color: transparent; border: 1px solid ${palette.fieldEdge};
    -webkit-tap-highlight-color: transparent;
    transition: background-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .grimoire-switch[data-surface-colour="felt"] {
    --label: ${palette.text}; --track: ${palette.muted}; --on: ${palette.accent}; --knob: ${palette.onAccent};
    border-color: transparent; padding: 0; min-height: ${touch}px;
  }
  .grimoire-switch:hover { background-color: ${hoverWash.paper}; }
  .grimoire-switch:has(.grimoire-switch-input:disabled) { cursor: default; opacity: 0.6; }
  .grimoire-switch-label {
    flex: 1; min-width: 0; overflow-wrap: anywhere; color: var(--label);
    font: ${type.text.strong.fontSize}px/${type.text.strong.lineHeight}px ${type.text.strong.fontFamily};
  }
  .grimoire-switch-input {
    appearance: none; -webkit-appearance: none; position: relative; flex: none; width: 46px; height: 28px; margin: 0; cursor: inherit;
    border-radius: 14px; border: ${border}px solid var(--track); background-color: transparent;
    transition: background-color ${motion.duration.mark}ms ${motion.css.ease}, border-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .grimoire-switch-input::before {
    content: ''; position: absolute; top: 2px; left: 2px; width: 20px; height: 20px; border-radius: 10px; background-color: var(--track);
    transition: transform ${motion.duration.mark}ms ${motion.css.ease}, background-color ${motion.duration.mark}ms ${motion.css.ease};
  }
  .grimoire-switch-input:checked { background-color: var(--on); border-color: var(--on); }
  .grimoire-switch-input:checked::before { transform: translateX(18px); background-color: var(--knob); }
  .grimoire-switch:has(.grimoire-switch-input:focus-visible) { outline: ${focusRing.width}px solid var(--label); outline-offset: ${focusRing.offset}px; }
  .grimoire-switch-input:focus-visible { outline: none; }
  @media (prefers-reduced-motion: reduce) {
    .grimoire-switch, .grimoire-switch-input, .grimoire-switch-input::before { transition: none; }
  }
`
