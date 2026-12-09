// kalenderPdfStil.js
// Stylesheet des Kalender-PDF als String (ADR 0080), auf dem Rahmen aus pdfRahmen.js. Die Höhen
// in MASSE sind fest, weil die Vorlage daraus rechnet, wie viele Videos in eine Tageszelle passen;
// CSS und Vorlage lesen dieselben Zahlen. Die Zeilenhöhe setzt die Vorlage als --zeile am Raster.

import { PDF_RAHMEN_CSS } from '../report-pdf/pdfRahmen.js';

export const MASSE = {
  // Raster samt Wochentagszeile; Seite 189 mm innen minus Kopf, Titelzeile und Fuß
  raster: 141,
  wochentage: 5,
  linie: 0.3,
  tagPad: 1,
  tagKopf: 3.8,
  // Eintrag zweizeilig (Titel, Creator · Format) wie die Kompakt-Karte des Kalenders, einzeilig an vollen Tagen
  eintrag: 6.2,
  zeile: 3.4,
  eintragGap: 0.6,
  karte: 18.4,
  karteGap: 1.5,
  // Spalte der Seite „Weitere Videos“
  spalte: 150,
  listeTag: 6,
  listeZeile: 5.2
};

// Hex der Tokens aus PRODUKTION_FARBEN (variables.css) in derselben Reihenfolge: Chromium in der
// Function kennt die CSS-Variablen der App nicht
export const FARBEN = [
  { bg: '#fff5f9', dot: '#ff5396', text: '#b9094c' },
  { bg: '#ecfeff', dot: '#0e7490', text: '#0e7490' },
  { bg: '#f6f3ff', dot: '#a06aec', text: '#65379f' },
  { bg: '#fffbeb', dot: '#b45309', text: '#b45309' },
  { bg: '#eff6ff', dot: '#3b82f6', text: '#1d4ed8' },
  { bg: '#edf9f0', dot: '#04a668', text: '#01663e' },
  { bg: '#fff7ed', dot: '#f97316', text: '#c2410c' },
  { bg: '#fef2f2', dot: '#ef4444', text: '#b91c1c' }
];
export const OHNE_FARBE = { bg: '#fafafa', dot: '#a3a3a3', text: '#525252' };

const M = MASSE;
const ellipse = 'white-space: nowrap; overflow: hidden; text-overflow: ellipsis;';

export const KALENDER_PDF_CSS = `${PDF_RAHMEN_CSS}
.kp-titelzeile {
  flex: none;
  height: 14mm;
  margin-bottom: 4mm;
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 8mm;
}
.kp-titel { margin-top: 2mm; font-size: 18pt; line-height: 1.1; font-weight: 700; white-space: nowrap; }
.kp-legende {
  min-width: 0;
  max-height: 14mm;
  overflow: hidden;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-content: flex-end;
  align-items: center;
  gap: 1.5mm;
}
.kp-chip {
  display: inline-flex;
  align-items: center;
  gap: 1.2mm;
  height: 5mm;
  padding: 0 2mm;
  border: 0.3mm solid var(--linie);
  border-radius: 2.5mm;
  background: #fff;
  font-size: 6.5pt;
}
.kp-chip__name { font-weight: 600; }
.kp-chip__zahl, .kp-zaehler { color: var(--leise); }
.kp-zaehler { margin-left: 1.5mm; font-size: 7pt; white-space: nowrap; }
.kp-dot { flex: none; width: 1.6mm; height: 1.6mm; border-radius: 50%; background: var(--kp-dot); }

/* Raster: die Linien sind die Lücken über dem grauen Grund */
.kp-raster {
  flex: none;
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  grid-template-rows: ${M.wochentage}mm;
  grid-auto-rows: var(--zeile);
  gap: ${M.linie}mm;
  border-radius: 1.5mm;
  overflow: hidden;
  background: var(--linie);
}
.kp-wt {
  display: flex;
  align-items: center;
  padding: 0 ${M.tagPad + 0.2}mm;
  background: #fff;
  font-size: 6.5pt;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--leise);
}
.kp-tag {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: ${M.eintragGap}mm;
  padding: ${M.tagPad}mm ${M.tagPad + 0.2}mm;
  overflow: hidden;
  background: #fff;
}
.kp-raster--karten .kp-tag { gap: ${M.karteGap}mm; }
.kp-tag.is-aussen { background: #fafafa; }
.kp-tag__kopf {
  flex: none;
  height: ${M.tagKopf}mm;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1mm;
  font-size: 7.5pt;
  font-weight: 600;
}
.kp-tag.is-aussen .kp-tag__kopf { color: #a3a3a3; }
.kp-mehr {
  min-width: 0;
  padding: 0.3mm 1.2mm;
  border-radius: 1.5mm;
  background: var(--grund);
  font-size: 5.8pt;
  font-weight: 600;
  color: var(--leise);
  ${ellipse}
}

.kp-eintrag {
  flex: none;
  height: ${M.eintrag}mm;
  display: flex;
  align-items: center;
  gap: 1.2mm;
  padding: 0 1.2mm;
  border-radius: 0.8mm;
  background: var(--kp-bg);
  font-size: 6.2pt;
  line-height: 1.2;
}
.kp-avatar {
  flex: none;
  width: 3.8mm;
  height: 3.8mm;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: #fff;
  font-size: 5.5pt;
  font-weight: 600;
  color: var(--kp-text);
}
.kp-eintrag__text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.kp-eintrag__titel { min-width: 0; font-weight: 600; ${ellipse} }
.kp-eintrag__titel.is-leer { font-weight: 400; color: var(--leise); }
.kp-eintrag__meta { min-width: 0; display: flex; color: #404040; white-space: nowrap; }
.kp-eintrag__meta > span { min-width: 0; ${ellipse} }
.kp-eintrag__meta > span + span::before { content: '\\00a0·\\00a0'; color: var(--leise); font-weight: 400; }
/* Gekürzt wird nur das Hintere; Produktion und Creator vorne bleiben bis zu ihrer Höchstbreite stehen */
.kp-eintrag__produktion { flex: 0 0 auto; max-width: 55%; font-weight: 600; color: var(--kp-text); }
.kp-eintrag__creator { flex: 0 1 auto; }
.kp-eintrag__creator:not(:last-child) { flex: 0 0 auto; max-width: 70%; }
.kp-eintrag__format { flex: 0 1 auto; color: var(--leise); }
.kp-eintrag--zeile { height: ${M.zeile}mm; gap: 1mm; padding: 0 1mm; }
.kp-eintrag--zeile .kp-eintrag__titel { flex: 0 1 auto; }
.kp-eintrag--zeile .kp-eintrag__meta { flex: 0 0 auto; max-width: 45%; }
.kp-eintrag--zeile .kp-eintrag__produktion { max-width: none; }
.kp-eintrag--zeile .kp-eintrag__creator { color: var(--leise); }

.kp-karte {
  flex: none;
  height: ${M.karte}mm;
  display: flex;
  gap: 1.5mm;
  padding: 1.2mm;
  border-radius: 1.2mm;
  background: var(--kp-bg);
  overflow: hidden;
}
.kp-karte__poster {
  flex: none;
  width: 9mm;
  height: ${M.karte - 2.4}mm;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 0.8mm;
  background: #fff;
  font-size: 9pt;
  font-weight: 700;
  color: var(--kp-dot);
}
.kp-karte__poster img { display: block; width: 100%; height: 100%; object-fit: cover; }
.kp-karte__text { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 6.3pt; line-height: 1.25; }
.kp-karte__titel {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  font-weight: 600;
}
.kp-karte__titel.is-leer { font-weight: 400; color: var(--leise); }
.kp-karte__creator, .kp-karte__format, .kp-karte__produktion span:last-child { ${ellipse} }
.kp-karte__format { color: var(--leise); }
.kp-karte__produktion {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 1mm;
  min-width: 0;
  font-weight: 600;
  color: var(--kp-text);
}

/* Seite „Weitere Videos“: Tage, die im Raster nicht ganz Platz hatten */
.kp-weitere .rp-label { flex: none; margin-bottom: 5mm; }
.kp-spalten { flex: none; height: ${M.spalte}mm; display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; }
.kp-spalte { min-width: 0; }
.kp-liste-tag {
  height: ${M.listeTag}mm;
  display: flex;
  align-items: flex-end;
  gap: 1.5mm;
  padding-bottom: 1mm;
  border-bottom: 0.3mm solid var(--linie);
  font-size: 7pt;
  font-weight: 700;
}
.kp-liste-tag span { font-weight: 400; color: var(--leise); }
.kp-liste-zeile {
  height: ${M.listeZeile}mm;
  display: flex;
  align-items: center;
  gap: 2mm;
  border-bottom: 0.2mm solid var(--linie);
  font-size: 7pt;
}
.kp-liste-zeile__titel { flex: 1; min-width: 0; font-weight: 600; ${ellipse} }
.kp-liste-zeile__titel.is-leer { font-weight: 400; color: var(--leise); }
.kp-liste-zeile__creator { flex: 0 0 32mm; ${ellipse} }
.kp-liste-zeile__format { flex: 0 0 20mm; color: var(--leise); ${ellipse} }
.kp-liste-zeile__produktion { flex: 0 1 auto; max-width: 30mm; font-weight: 600; color: var(--kp-text); ${ellipse} }
`;
