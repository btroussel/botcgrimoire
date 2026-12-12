import { font, palette } from '../../ui/theme'

// Physical sizes apply both on paper and in the scaled preview. Leave 8.5 mm outside the frame.
export const printPaper = `
.print-pages * { box-sizing: border-box; }
.print-pages .leaf {
  --wine: #651c2b; --brass: #a16b35; --gold: #ffd58e; --line: #be9263;
  position: relative; width: 210mm; height: 296.8mm; overflow: hidden;
  color: #151315; background: white; font: 9.5pt/1.1 ${font.body.regular};
  overflow-wrap: anywhere; -webkit-print-color-adjust: exact; print-color-adjust: exact;
}
.print-pages .dial { --wine: #193d58; --brass: #945c30; --gold: #ffd58a; --line: #b18f57; }
.print-pages .damask { --wine: #532242; --brass: #91602b; --gold: #ffd893; --line: #ad824b; }
.print-pages .woodland { --wine: #11514d; --brass: #8f5c2c; --gold: #ffe3a2; --line: #af9058; }
.print-pages .classic { --wine: #241e19; --brass: #795435; --line: #a59486; --gold: #795435; }
.print-pages .frame, .print-pages .coverart, .print-pages .coverbase {
  position: absolute; inset: 8.5mm; width: 193mm; height: 279.8mm; pointer-events: none;
}
.print-pages .coverbase { object-fit: fill; }
.print-pages .frame { z-index: 1; }
.print-pages .fine { border: .28mm solid var(--brass); }
.print-pages .cover:not(.classic) .frame { filter: brightness(0) invert(93%) sepia(24%) saturate(651%); }
.print-pages .over { font: 7.5pt/1.2 ${font.body.bold}; letter-spacing: .62mm; color: var(--gold); text-transform: uppercase; }
.print-pages h2 { margin: 0; font: 29pt/1.04 ${font.display.bold}; text-wrap: balance; }
.print-pages header {
  position: absolute; left: 15.5mm; right: 15.5mm; top: 14.5mm; height: 24mm;
  display: flex; align-items: center; padding-left: 4mm; gap: 4mm; color: #fff4d9;
}
.print-pages .banner { position: absolute; width: 100%; height: 100%; inset: 0; }
.print-pages .badge {
  height: 20mm; width: 20mm; position: relative; display: grid; place-items: center; flex: none;
  background: #fff5da; border: .42mm solid var(--gold); outline: .18mm solid var(--gold);
  outline-offset: .43mm; border-radius: 4mm 1mm;
}
.print-pages .classic header { padding: 0; color: var(--wine); }
.print-pages .classic .badge { background: white; border: none; outline: none; }
.print-pages .classic .titling { width: auto; }
.print-pages .classic .over { display: none; }
.print-pages .script-logo { width: 18mm; height: 18mm; object-fit: contain; }
.print-pages .titling { position: relative; width: 89mm; }
.print-pages .titling h2 { line-height: .98; }
.print-pages .author { font-size: 8.5pt; letter-spacing: .09mm; margin-top: .7mm; }
.print-pages aside {
  position: absolute; top: 39.6mm; left: 16mm; right: 16mm;
  display: flex; flex-wrap: wrap; justify-content: center; gap: .45mm 5mm;
}
.print-pages aside span { display: inline-flex; align-items: center; gap: 1mm; font: 8.6pt ${font.body.bold}; color: #734015; max-width: 100%; }
.print-pages aside .portrait { width: 6.3mm; height: 6.3mm; }
.print-pages .main-roles, .print-pages .reverse { position: absolute; left: 16mm; right: 16mm; top: 40mm; bottom: 23mm; }
.print-pages .main-roles { display: flex; flex-direction: column; justify-content: center; }
.print-pages .cluster { flex: none; }
.print-pages .rule { min-height: 8.1mm; display: flex; gap: 3mm; align-items: center; }
.print-pages .rule i { border-top: .23mm solid var(--line); flex: 1; }
.print-pages h3 { margin: 0; font: 13pt/1.24 ${font.display.semibold}; text-transform: uppercase; letter-spacing: .55mm; text-align: center; }
.print-pages .townsfolk, .print-pages .outsider { --team: #005f8f; }
.print-pages .minion, .print-pages .demon { --team: #8b1616; }
.print-pages .traveller { --team: ${palette.teamOnPaper.traveller}; }
.print-pages .fabled { --team: ${palette.teamOnPaper.fabled}; }
.print-pages .loric { --team: ${palette.teamOnPaper.loric}; }
.print-pages .rule h3, .print-pages .text strong, .print-pages tbody tr { color: var(--team); }
.print-pages .columns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 6mm; }
.print-pages .roles { display: flex; flex-direction: column; }
.print-pages .entry { display: flex; align-items: center; gap: 2.1mm; flex: 1 0 auto; padding-block: calc(.61mm + var(--gap) * .5); }
.print-pages .portrait { display: block; width: var(--pic); height: var(--pic); flex: none; object-fit: contain; }
.print-pages .text { min-width: 0; font: var(--body)/1.09 ${font.body.regular}; letter-spacing: -.006em; }
.print-pages .text strong { display: block; font: calc(var(--body) * 1.3)/1 ${font.display.semibold}; margin-bottom: .3mm; letter-spacing: .02mm; }
.print-pages b, .print-pages th, .print-pages td { font-family: ${font.body.bold}; font-weight: normal; }
.print-pages .inline .text strong { display: inline; line-height: .95; margin: 0 1.6mm 0 0; }
.print-pages .inline .text strong:after {
  content: ''; display: inline-block; width: .74mm; height: .74mm;
  margin-left: 1.5mm; transform: translateY(-.58mm) rotate(45deg); background: var(--line);
}
.print-pages footer {
  position: absolute; bottom: 14mm; left: 16mm; right: 16mm; border-top: .2mm solid var(--line);
  padding: 1.5mm 1mm 0; display: flex; align-items: center; gap: 3mm; justify-content: space-between;
  font: 7.6pt/1.15 ${font.body.regular}; color: #544e4a;
}
.print-pages footer b { color: var(--wine); }

.print-pages .reverse {
  top: 15.5mm; display: grid; grid-template-columns: 40.5mm minmax(0, 1fr) 40.5mm;
  grid-template-rows: minmax(0, 1fr); gap: 4mm; bottom: 24mm;
}
.print-pages .night, .print-pages .center { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.print-pages .first { border-right: .24mm solid var(--line); padding-right: 3mm; }
.print-pages .other { border-left: .24mm solid var(--line); padding-left: 3mm; }
.print-pages .night h3 {
  flex: none; font-size: 12pt; letter-spacing: .28mm; color: var(--wine);
  border-bottom: .5mm double var(--brass); min-height: 9.2mm; padding-block: 1.2mm;
}
.print-pages .night-list { display: flex; flex-direction: column; justify-content: space-between; padding-block: 4mm 3mm; flex: 1 0 auto; }
.print-pages .step { display: flex; flex: none; min-height: calc(var(--symbol) + .38mm); align-items: center; gap: 1.2mm; font: 8.6pt/1.1 ${font.body.bold}; color: var(--team, var(--wine)); }
.print-pages .step img { width: var(--symbol); height: var(--symbol); object-fit: contain; flex: none; }
.print-pages .step span { min-width: 0; }
.print-pages .center > * { flex: none; }
.print-pages .ident { text-align: center; padding-top: .45mm; }
.print-pages .ident .over { font-size: 7.3pt; color: var(--brass); }
.print-pages .ident h2 { color: var(--wine); font-size: 24pt; margin-top: .9mm; }
.print-pages .signed { display: flex; flex-direction: column; align-items: center; margin-top: 12mm; gap: 4mm; color: var(--wine); font-size: 11pt; }
.print-pages .signed img { width: 37mm; height: 32mm; object-fit: contain; }
.print-pages .center .illbox { position: relative; min-height: 0; flex: 1 0 0; margin: 3mm 0; }
.print-pages .ill { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
.print-pages .crestlogo { width: 24%; height: 34%; object-fit: contain; position: absolute; left: 50%; top: 51%; transform: translate(-50%, -50%); max-height: 20mm; }
.print-pages .visitors { --body: var(--ref); --pic: var(--port); }
.print-pages .visitors .rule { min-height: var(--head); }
.print-pages .visitors .entry { padding-block: var(--pad); }
.print-pages .visitors .text strong { margin-bottom: .55mm; }
.print-pages .pair { display: flex; align-items: center; }
.print-pages .pair img { width: calc(var(--port) * .86); height: calc(var(--port) * .86); }
.print-pages .jinx .text strong { font-size: calc(var(--body) * 1.18); }
.print-pages .counts { --team: var(--wine); margin-top: 4mm; }
.print-pages .counts .rule { margin-bottom: 1.8mm; }
.print-pages table { width: 100%; border-block: .63mm double var(--brass); border-spacing: 0; font: 9pt/1.16 ${font.body.regular}; }
.print-pages thead { color: var(--wine); }
.print-pages th, .print-pages td { text-align: center; padding: 1.16mm .2mm; }
.print-pages th:first-child { text-align: left; padding-left: .6mm; }
.print-pages thead th { border-bottom: .21mm solid var(--line); }
.print-pages tbody td { width: 6.65%; min-width: 2.35ch; }
.print-pages td:nth-child(even), .print-pages th:nth-child(even) { background: #f8f3eb; }
.print-pages .small-table .counts { width: 64mm; align-self: center; }
.print-pages .small-table tbody td { width: 23%; }

.print-pages .covertitle, .print-pages .imprint {
  text-align: center; position: absolute; left: 28mm; right: 28mm; color: #fff1cf; top: 168mm;
}
.print-pages .village .covertitle { top: 128mm; }
.print-pages .dial .covertitle { top: 186mm; }
.print-pages .damask .covertitle { top: 160mm; left: 31mm; right: 31mm; }
.print-pages .woodland .covertitle { top: 115mm; }
.print-pages .classic .covertitle, .print-pages .classic .imprint { color: var(--wine); }
.print-pages .covertitle .over { font-size: 12pt; letter-spacing: 1.3mm; }
.print-pages .covertitle h2 { font-size: 52pt; margin-top: 3mm; }
.print-pages .covertitle .author { font-size: 13pt; margin-top: 3mm; }
.print-pages .imprint { top: auto; bottom: 23mm; font-size: 8pt; line-height: 1.35; letter-spacing: .12mm; }
.print-pages .damask .imprint { bottom: 39mm; }
.print-pages .coverlogo { position: absolute; left: 50%; top: 107mm; transform: translate(-50%, -50%); width: 45mm; height: 45mm; object-fit: contain; }
.print-pages .custom-art { position: absolute; top: 36mm; left: 34mm; width: 142mm; height: 121mm; object-fit: contain; }
.print-pages .village .custom-art { height: 82mm; }
.print-pages .damask .custom-art { height: 110mm; }
.print-pages .woodland .custom-art { top: 34mm; height: 70mm; }
`
