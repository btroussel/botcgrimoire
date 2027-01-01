import { font, palette as p } from '../../ui/theme'

// The modal owns the print stylesheet only while open. Its ancestors normally clip a
// viewport-sized layer. Let the physical pages flow out of that layer on paper.
export const previewStyle = `
@page { size: A4 portrait; margin: 0; }
@media print {
  html, body, body :has(#print-preview), #print-preview, .print-main, .print-workspace, .print-bed, .print-pages {
    display: block !important; position: static !important; width: 210mm !important; height: auto !important;
    padding: 0 !important; margin: 0 !important; background: white !important; transform: none !important;
  }
  body > :not(:has(#print-preview)), .print-bar, .print-options, .print-info { display: none !important; }
  .print-pages, .print-pages * { visibility: visible !important; }
  .print-pages .proof { width: 210mm; height: 296.8mm; break-inside: avoid; }
  .print-pages .proof + .proof { break-before: page; }
  .print-pages .leaf, .print-pages img { overflow: hidden !important; }
}
@media screen {
  #print-preview {
    position: absolute; inset: 0; display: flex; flex-direction: column; background: ${p.masthead};
    font: 16px/1.3 ${font.body.regular}; color: ${p.ink}; -webkit-text-size-adjust: 100%;
  }
  .print-bar {
    display: flex; align-items: center; padding: calc(8px + env(safe-area-inset-top)) calc(18px + env(safe-area-inset-right)) 8px calc(8px + env(safe-area-inset-left));
    position: relative; gap: 8px;
    color: ${p.text}; border-bottom: 1px solid ${p.fieldEdge};
  }
  .print-bar h1 { position: relative; margin: 0; flex: 1; font: 26px/1.1 ${font.display.semibold}; overflow-wrap: anywhere; }
  .print-main { display: flex; flex: 1; min-height: 0; }
  .print-options { position: relative; isolation: isolate; width: 278px; padding: 0 0 env(safe-area-inset-bottom) env(safe-area-inset-left); overflow: auto; background-color: ${p.parchment}; }
  .print-options .paper-texture { z-index: -1; }
  .print-fields { display: grid; padding: 12px 18px 0; }
  .print-fields fieldset { display: grid; min-width: 0; margin: 0; padding: 0 0 10px; border: 0; }
  .print-fields fieldset + fieldset { border-top: 1px solid ${p.parchmentShade}; }
  .print-fields legend {
    float: left; width: 100%; padding: 6px 0; color: ${p.wine}; font: 21px/1.1 ${font.display.semibold};
  }
  .print-fields label {
    display: flex; gap: 10px; align-items: center; min-height: 44px; padding: 3px 8px;
    cursor: pointer; border-radius: 6px; touch-action: manipulation; box-sizing: border-box;
  }
  .print-fields label:hover { background: ${p.paperInset}; }
  .print-fields label:has(:checked) { background: ${p.paperPressed}; font-family: ${font.body.bold}; color: ${p.wine}; }
  .print-fields label:has(:focus-visible) { outline: 2px solid ${p.ink}; }
  .print-fields label span { flex: 1; overflow-wrap: anywhere; }
  .print-fields input { order: 2; width: 16px; height: 16px; margin: 0; accent-color: ${p.wine}; cursor: pointer; }
  .print-fields .sample { display: block; width: 58px; height: 34px; object-fit: cover; object-position: 89% center; border-radius: 4px; }
  .print-fields .plain { display: grid; place-items: center; background: #fff; box-shadow: inset 0 0 0 1px ${p.parchmentShade}; }
  .print-uploads { display: flex; align-items: flex-start; flex-direction: column; margin: 0 14px; padding: 6px 0 12px; border-top: 1px solid ${p.parchmentShade}; }
  .print-uploads > div { max-width: 100%; }
  .print-options [role=alert] { color: ${p.danger}; margin: 0 18px 12px; }
  .print-workspace { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; background-color: #ded5c9;
    padding-right: env(safe-area-inset-right); }
  .print-info { display: flex; justify-content: center; gap: 4px 18px; padding: 14px 12px 0; flex-wrap: wrap; text-align: center; color: ${p.inkMuted}; font-size: 15px; }
  .print-info { max-height: 25%; overflow: auto; overflow-wrap: anywhere; }
  .print-info b { font: 15px/1.3 ${font.body.bold}; color: ${p.ink}; }
  .print-bed { flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; }
  .print-pages { display: grid; width: max-content; margin: auto; gap: 16px; padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); grid-template-columns: repeat(var(--columns), var(--pw)); }
  .print-bed[data-ready=false] .print-pages { visibility: hidden; }
  .print-pages .proof { position: relative; width: var(--pw); aspect-ratio: 210 / 296.8; overflow: hidden; box-shadow: 0 3px 12px #37192325, 0 1px 3px #37192333; }
  .print-pages .leaf { transform: scale(var(--zoom)); transform-origin: top left; }
  .print-pages.measuring .leaf { transform: none; }
  @media (max-width: 767px) {
    .print-bar { padding: calc(5px + env(safe-area-inset-top)) calc(8px + env(safe-area-inset-right)) 5px calc(2px + env(safe-area-inset-left)); gap: 1px; }
    .print-bar h1 { font-size: 20px; }
    .print-main { flex-direction: column; }
    .print-options { width: auto; max-height: 46%; padding: 0 env(safe-area-inset-right) 0 env(safe-area-inset-left); }
    .print-workspace { padding-left: env(safe-area-inset-left); }
    .print-fields { grid-template-columns: 1fr 1fr 1.18fr; gap: 6px; padding: 9px 10px 0; }
    .print-fields label { min-width: 0; gap: 3px; align-items: stretch; flex-direction: column; padding: 0; color: ${p.wine}; font: 14px/1.2 ${font.body.bold}; }
    .print-fields select { width: 100%; height: 44px; font: 14px ${font.body.regular}; color: ${p.ink}; border: 1px solid ${p.fieldEdge}; border-radius: 6px; background: ${p.paperInset}; }
    .print-uploads { flex-direction: row; align-items: center; justify-content: center; margin: 0; padding: 2px 6px; border: 0; }
    .print-uploads > div { max-width: 50%; }
    .print-info { font-size: 13px; padding: 8px 6px 0; gap: 4px 12px; }
    .print-info b { font-size: 13px; }
  }
}
`
