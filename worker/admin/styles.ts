import grain from '../../assets/art/paper/grain.svg'
import rooftops from '../../assets/art/village/rooftops.svg'
import regular from '../../assets/fonts/AtkinsonHyperlegible_400Regular.woff2'
import bold from '../../assets/fonts/AtkinsonHyperlegible_700Bold.woff2'
import display from '../../assets/fonts/Grenze_600SemiBold.woff2'

// Only the private document needs these bytes. Keep them out of the Worker startup path.
const data = (type: string, bytes: ArrayBuffer) => `url("data:${type};base64,${btoa(String.fromCharCode(...new Uint8Array(bytes)))}")`

export const styles = () => `
@font-face { font-family: Atkinson; src: ${data('font/woff2', regular)}; }
@font-face { font-family: Atkinson; font-weight: 700; src: ${data('font/woff2', bold)}; }
@font-face { font-family: Grenze; font-weight: 600; src: ${data('font/woff2', display)}; }
:root {
  color-scheme: light dark;
  --grain: ${data('image/svg+xml', grain)};
  --village: ${data('image/svg+xml', rooftops)};
  --veil: #fff7e877; --paper: #f6ead5; --edge: #e6cfb0; --card: #fff7e8; --ink: #331c1e; --muted: #694c44;
  --wine: #801d30; --on-wine: #fff2dc; --line: #d7bfa6; --field: #a27a6c; --wash: #80203810;
  --ochre: #b15a17; --teal: #226e69; --error: #a32b20;
  --track: #eadcc7; --shadow: 0 2px 4px #4817250d; --gap: 18px; --pad: 22px;
}
@media (prefers-color-scheme: dark) {
  :root {
    --veil: #38212a77; --paper: #29151e; --edge: #1d0d15; --card: #38212a; --ink: #fff2dc; --muted: #dbc6bd;
    --wine: #ffb79b; --on-wine: #331c1e; --line: #65434a; --field: #ae887d; --wash: #ffe4cd12;
    --ochre: #efd071; --teal: #80d5c9; --error: #ff9688; --track: #54363e;
  }
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  margin: 0; color: var(--ink); background: var(--grain), linear-gradient(90deg, var(--edge), var(--paper) 16% 84%, var(--edge));
  font: 16px/1.35 Atkinson, system-ui, sans-serif; font-variant-numeric: tabular-nums;
}
h1, h2, h3, p { margin: 0; }
h1, h2 { font: 600 26px/1.1 Grenze, Georgia, serif; }
h3 { font-size: 15px; margin: 20px 0 8px; }
h3:first-child { margin-top: 0; }
.frame { max-width: 1344px; padding-inline: 32px; margin: auto; }
svg { flex: none; }
a, button, select, summary { cursor: pointer; touch-action: manipulation; }
a { color: inherit; text-decoration: none; }
button, select, input {
  min-width: 0; min-height: 44px; margin: 0; padding: 0 12px; color: inherit; background: transparent;
  border: 1px solid var(--field); border-radius: 6px; font: inherit;
}
button, summary, nav a, .tile h2, .controls, .band, .choices, .brand {
  display: flex; align-items: center; gap: 8px;
}
button, summary, nav a { min-height: 44px; justify-content: center; font-weight: 700; }
button:hover, summary:hover, select:hover, nav a:hover, tbody tr:hover { background-color: var(--wash); }
button:active, summary:active { opacity: .75; }
:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
header {
  background: var(--grain), var(--village) center bottom / auto 100% repeat-x, #431523;
  color: #fff2dc; --field: #ffdeb5a8; --wash: #ffffff19;
}
header .frame { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding-block: 17px 78px; }
.brand { gap: 14px; }
h1 { font-size: 38px; }
#sample { font-size: 13px; font-weight: 700; color: #ffda9d; border: 1px solid #ffc37988; border-radius: 5px; padding: 3px 8px; }
.controls { gap: 12px; }
.choices { gap: 0; border: 1px solid var(--field); border-radius: 7px; }
.choices button { flex: 1 0 auto; border: 0; padding-inline: 14px; font-size: 15px; }
.choices [aria-pressed=true] { background: var(--wine) var(--grain); color: var(--on-wine); }
header .choices [aria-pressed=true] { background-color: #fff2dc; color: #431523; }
header select, #refresh { background-color: #36101f80; }
select { appearance: none; padding-right: 28px; }
header select { width: 192px; padding-left: 38px; }
select option { color: var(--ink); background: var(--card); }
.language { display: flex; }
.language, .fields label { position: relative; }
.language::after, .fields label::after {
  content: ''; pointer-events: none; position: absolute; right: 12px; bottom: 20px;
  width: 6px; height: 6px; border: solid currentColor; border-width: 0 2px 2px 0; transform: rotate(45deg);
}
.language svg { position: absolute; left: 12px; align-self: center; pointer-events: none; }
#refresh { width: 44px; padding: 0; }
nav { position: sticky; z-index: 2; top: 0; background: var(--paper) var(--grain); border-bottom: 1px solid var(--line); }
nav .frame, .links, .status { display: flex; align-items: center; }
.links { gap: 28px; }
nav a { min-height: 54px; color: var(--muted); padding: 3px 2px 0; border-bottom: 3px solid transparent; }
nav a[aria-current] { color: var(--wine); border-color: currentColor; }
.status { margin-left: auto; gap: 16px; font-size: 14px; color: var(--muted); }
#period { color: var(--ink); font-weight: 700; }
#failed, .error { color: var(--error); overflow-wrap: anywhere; }
#failed { font-weight: 700; margin-bottom: 16px; }
#failed:not([hidden])[data-empty=true] ~ * { display: none; }
#refresh:disabled { opacity: .55; cursor: wait; }
main { padding-block: 24px 48px; }
:where(main, .group, :focus) { scroll-margin-top: 72px; }
.grid, .split, .totals, .fields { display: grid; gap: var(--gap); grid-template-columns: repeat(3, minmax(0, 1fr)); }
.grid + .grid, .totals + .grid { margin-top: var(--gap); }
.split, .halves { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.wide { grid-column: span 2; }
.full { grid-column: 1 / -1; }
.stack { display: grid; gap: var(--gap); align-content: start; }
.signs > div + div { margin-top: 20px; }
.card, .totals, .fields {
  background: linear-gradient(var(--veil), var(--veil)), var(--card) var(--grain); border: 1px solid var(--line); border-radius: 10px; box-shadow: var(--shadow);
  padding: var(--pad); min-width: 0;
}
.card h2 { margin-bottom: 16px; }
.card h2 small { font: 14px/1.4 Atkinson, sans-serif; color: var(--muted); }
.totals, .fields { grid-template-columns: repeat(6, minmax(0, 1fr)); }
.totals { gap: 0; padding: 18px 0; }
.tile { padding-inline: 20px; min-width: 0; overflow-wrap: anywhere; }
.tile + .tile { border-left: 1px solid var(--line); }
.tile h2 { font: 700 15px/1.35 Atkinson, sans-serif; }
.tile h2 svg, .band h2, #filters, .reset { color: var(--wine); }
.v { margin: 6px 0 4px; font-size: 35px; font-weight: 700; line-height: 1.1; }
.v.bad, .tag { color: var(--error); }
.d, .hint, .empty, .peak, summary { font-size: 14px; color: var(--muted); }
.tag { font-weight: 700; }
.hint { margin-top: 14px; }
.band { gap: 16px; margin: 26px 0 14px; }
.band h2 { font-size: 31px; order: -1; }
.band::before { content: ''; height: 1px; background: var(--field); flex: 1; }
#filters[aria-expanded=true] { background: var(--wash); border-color: var(--wine); }
summary { justify-content: start; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary::after { content: ''; width: 7px; height: 7px; border: solid currentColor; border-width: 0 2px 2px 0; transform: translateY(-2px) rotate(45deg); margin: 0 5px; }
details[open] > summary::after { transform: translateY(2px) rotate(225deg); }
.fields { margin-bottom: var(--gap); gap: 12px; align-items: end; }
.fields label, .search { font-size: 14px; font-weight: 700; }
.fields select { display: block; width: 100%; margin-top: 4px; font-size: 16px; font-weight: 400; padding-left: 8px; }
.fields p { grid-column: 1 / -2; align-self: center; font-size: 14px; color: var(--muted); }
.reset { font-size: 15px; }
.row { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) minmax(38px, auto); align-items: center; gap: 12px; padding: 5px 0; font-size: 15px; overflow-wrap: anywhere; }
.track, .bar { height: 8px; border-radius: 3px; background: var(--track); }
.bar { background: var(--wine); }
#card-winners .row:first-child .bar { background: #3278ac; }
#card-winners .row:nth-child(3) .bar { background: var(--field); }
.num, .n { text-align: right; font-weight: 700; }
.table { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 15px; }
td, th { padding: 10px 8px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
th { color: var(--muted); font-size: 14px; }
.code { font: 13px/1.5 ui-monospace, Menlo, monospace; overflow-wrap: anywhere; }
.message { overflow-wrap: anywhere; min-width: 14em; }
td .tag { margin-left: 6px; }
.figures { display: flex; flex-wrap: wrap; gap: 8px 28px; margin-bottom: 12px; }
.figures p { color: var(--muted); font-size: 14px; }
.figures strong { display: block; color: var(--ink); font-size: 23px; }
.search { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 12px; }
.search input { font: 16px Atkinson, sans-serif; max-width: 100%; }
#card-counters h2 { margin: 0; }
#card-features .row { grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) 42px; }
#card-characters .row, #card-colours .row { text-transform: capitalize; }
#card-languages .row { padding-block: 6px; }
.legend { display: flex; flex-wrap: wrap; gap: 6px 20px; font-size: 15px; }
.legend span { display: flex; align-items: center; gap: 7px; }
.legend span::before { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--series); }
.devices { --series: var(--teal); }
.started { --series: var(--ochre); }
.real { --series: var(--wine); }
.plot { height: 196px; margin: 24px 6px 0 36px; position: relative; }
.plot svg, .plot input { position: absolute; width: 100%; height: 100%; inset: 0; overflow: visible; }
.plot input { cursor: crosshair; opacity: 0; padding: 0; border: 0; }
.plot:focus-within { outline: 2px solid var(--ink); outline-offset: 4px; }
.plot polyline { stroke: var(--series); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; fill: none; }
.guide { position: absolute; width: 100%; border-top: 1px dashed var(--line); }
.guide span { position: absolute; right: calc(100% + 10px); transform: translateY(-50%); }
.axis, .guide { color: var(--muted); font-size: 13px; }
.axis { height: 18px; position: relative; margin: 10px 6px 0 36px; }
.axis span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.axis span:last-child { transform: translateX(-85%); }
.marker { position: absolute; height: 100%; border-left: 1px solid var(--ink); pointer-events: none; }
.marker span { position: absolute; width: 11px; height: 11px; background: var(--series); border-radius: 50%; border: 2px solid var(--card); transform: translate(-55%,-50%); }
.reading { position: absolute; top: 4px; left: 10px; padding: 10px 14px; background: var(--card); border: 1px solid var(--line); border-radius: 6px; box-shadow: var(--shadow); font-size: 14px; white-space: nowrap; }
.reading.left { right: 10px; left: auto; }
.reading p { display: flex; justify-content: space-between; gap: 12px; }
.cols { display: flex; align-items: end; gap: 4px; height: 108px; margin-top: 14px; border-bottom: 1px solid var(--line); }
.col { background: var(--wine); border-radius: 3px 3px 0 0; flex: 1; }
.cols + .axis { margin-inline: 0; }
.cols + .axis span:first-child { transform: none; }
.cols + .axis span:last-child { transform: translateX(-100%); }
@media (max-width: 1199px) {
  .frame { padding-inline: 24px; }
  .tile { padding-inline: 14px; }
  .links { gap: 18px; }
  .row { font-size: 14px; gap: 8px; }
  :root { --gap: 14px; --pad: 17px; }
}
@media (max-width: 1050px) {
  .totals, .fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .totals { padding: 0; }
  .tile { padding: 14px 18px; }
  .tile:nth-child(4) { border-left: 0; }
  .tile:nth-child(n+4) { border-top: 1px solid var(--line); }
  .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  #card-daily, #card-languages, #card-winners, #card-devices, .stack { grid-column: 1 / -1; }
  .stack { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  #card-languages .body, #card-winners .body { display: grid; column-gap: 24px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hint, #card-languages details { grid-column: 1 / -1; }
  .status { flex-direction: column; align-items: end; gap: 0; }
  h1 { font-size: 32px; }
  .controls { gap: 8px; }
  .choices button { padding-inline: 10px; }
}
@media (max-width: 900px) {
  .frame { padding-inline: 16px; }
  header .frame { flex-wrap: wrap; padding-block: 0; gap: 0; }
  header { background: none; color: var(--ink); --field: #a27a6c; --wash: #80203810; }
  .brand { margin: 0 -16px; width: calc(100% + 32px); padding: 12px 16px 70px; color: #fff2dc; background: var(--grain), var(--village) center bottom / auto 100% repeat-x, #431523; }
  .controls { width: 100%; padding-block: 12px; }
  header .choices [aria-pressed=true] { background-color: var(--wine); color: var(--on-wine); }
  #refresh, header select { background: transparent; }
  .language { flex: 1; min-width: 0; }
  header select { width: 100%; }
  .links { width: 100%; justify-content: space-between; gap: 0; }
  .status { flex-direction: row; justify-content: space-between; width: 100%; padding-block: 8px; border-top: 1px solid var(--line); }
  nav .frame { flex-wrap: wrap; }
  nav a { min-height: 46px; }
  main { padding-top: 16px; }
  :where(main, .group, :focus) { scroll-margin-top: 94px; }
  .band { gap: 10px; }
}
@media (max-width: 820px) {
  #card-errors tr { display: grid; gap: 6px; padding: 12px 0; border-top: 1px solid var(--line); }
  #card-errors thead { position: absolute; clip-path: inset(50%); width: 1px; overflow: hidden; }
  #card-errors td { display: grid; grid-template-columns: 72px 1fr; text-align: left; min-width: 0; padding: 0; border: 0; overflow-wrap: anywhere; }
  #card-errors td::before { content: attr(data-title); font: 700 14px Atkinson, sans-serif; color: var(--muted); }
}
@media (max-width: 720px) {
  :root { --gap: 12px; --pad: 16px; }
  .totals, .fields { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tile { padding: 12px; }
  .tile:nth-child(4) { border-left: 1px solid var(--line); }
  .tile:nth-child(odd) { border-left: 0; }
  .tile:nth-child(n+3) { border-top: 1px solid var(--line); }
  .v { font-size: 29px; margin: 2px 0; }
  .grid, .stack, .split, #card-languages .body, #card-winners .body { grid-template-columns: minmax(0, 1fr); }
  .wide { grid-column: 1; }
  .split { gap: 22px; }
  .band { flex-wrap: wrap; }
  .band .choices { flex-basis: 100%; }
  .fields p, .reset { grid-column: 1 / -1; }
  .row { font-size: 15px; }
  .plot { height: 170px; }
  .plot + .axis span:nth-child(even) { display: none; }
  .legend { gap: 6px 12px; font-size: 14px; }
  td, th { font-size: 14px; padding: 8px 4px; }
}
@media (max-width: 560px) {
  nav a { font-size: 14px; }
  nav svg, .language svg { display: none; }
  header select { padding-left: 8px; }
  .choices button { padding-inline: 8px; font-size: 14px; }
  .controls { gap: 6px; flex-wrap: wrap; padding-bottom: 0; }
  .controls .language { min-width: 136px; }
  .reading { top: -50px; left: 3px; font-size: 13px; padding: 6px; }
  .reading.left { right: 3px; }
  .reading p { gap: 6px; }
  .brand { justify-content: space-between; gap: 4px; }
  h1 { font-size: 28px; }
  .tile h2 { font-size: 14px; gap: 5px; }
  .tile svg { width: 17px; }
  .tile .d { font-size: 13px; }
}
@media (max-width: 440px) {
  .controls .choices { flex-basis: 100%; }
  .language svg { display: block; }
  header select { padding-left: 38px; }
}
@media (max-width: 400px) {
  #filters { font-size: 14px; padding-inline: 8px; }
  .fields select { font-size: 15px; padding-inline: 6px 21px; }
  .fields label::after { right: 9px; }
  .tile { padding-inline: 9px; }
  .tile h2 { font-size: 13px; }
  .row { font-size: 14px; }
  .status, nav a { font-size: 13px; }
  .frame { padding-inline: 12px; }
  .brand { margin-inline: -12px; width: calc(100% + 24px); padding-inline: 12px; }
}
@media (max-width: 350px) {
  .tile h2 svg { display: none; }
}
`
