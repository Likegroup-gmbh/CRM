// kalenderPdfStil.js
// Stylesheet des Kalender-PDF als String (ADR 0080), auf dem Rahmen aus pdfRahmen.js. Die Maße in
// MASSE sind fest, weil die Vorlage daraus schätzt, wie hoch eine Wochenzeile wird und wo die Seite
// umbricht (kalenderPdfZeilen.js, kalenderPdfSeiten.js); CSS und Vorlage lesen dieselben Zahlen. Texte werden nie abgeschnitten, sie
// brechen um, die Höhe eines Eintrags folgt dem Text, die der Wochenzeilen dem Bedarf der Woche (--zeilen am Raster).

import { PDF_RAHMEN_CSS } from '../report-pdf/pdfRahmen.js';

export const MASSE = {
  // Seite 297 mm minus 2 × 14 mm Rand
  innen: 269,
  // Raster samt Wochentagszeile; Seite 189 mm innen minus Kopf, Titelzeile und Fuß
  raster: 141,
  wochentage: 5,
  // Niedrigste Wochenzeile, damit auch eine leere Woche ihre Tageszahlen lesbar zeigt
  zeileMin: 10,
  linie: 0.3,
  tagPad: 1,
  tagPadX: 1.2,
  tagKopf: 3.8,
  // Eintrag wie die Kompakt-Karte des Kalenders: Avatar mit Profilbild, daneben Titel, Creator, Plattform · Typ
  eintragPt: 6.2,
  eintragZeile: 1.2,
  eintragPadX: 1.2,
  eintragPadY: 0.9,
  eintragGap: 0.6,
  avatar: 4.2,
  avatarGap: 1.2,
  // Karte der Wochenansicht: Poster mit Profilbild des Creators, daneben der Text; mindestens so hoch wie das Poster
  karte: 18.4,
  karteGap: 1.5,
  kartePad: 1.2,
  karteText: 1.5,
  kartePt: 6.3,
  karteZeile: 1.25,
  poster: 9,
  produktionPunkt: 2.6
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
const umbruch = 'min-width: 0; overflow-wrap: anywhere;';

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
  grid-template-rows: ${M.wochentage}mm var(--zeilen);
  gap: ${M.linie}mm;
  border-radius: 1.5mm;
  overflow: hidden;
  background: var(--linie);
}
.kp-wt {
  display: flex;
  align-items: center;
  padding: 0 ${M.tagPadX}mm;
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
  padding: ${M.tagPad}mm ${M.tagPadX}mm;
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
.kp-forts {
  min-width: 0;
  padding: 0.3mm 1.2mm;
  border-radius: 1.5mm;
  background: var(--grund);
  font-size: 5.8pt;
  font-weight: 600;
  color: var(--leise);
  ${ellipse}
}

/* Avatar: der Anfangsbuchstabe liegt unter dem Profilbild und bleibt stehen, wenn es nicht lädt */
.kp-avatar {
  position: relative;
  flex: none;
  width: ${M.avatar}mm;
  height: ${M.avatar}mm;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  background: #fff;
  font-size: 5.5pt;
  font-weight: 600;
  color: var(--kp-text);
}
.kp-avatar__bild { position: absolute; inset: 0; background: center / cover no-repeat; }

/* Eintrag: Titel, Creator, darunter Produktion · Plattform · Typ, alles umbrechend */
.kp-eintrag {
  flex: none;
  display: flex;
  align-items: flex-start;
  gap: ${M.avatarGap}mm;
  padding: ${M.eintragPadY}mm ${M.eintragPadX}mm;
  border-radius: 0.8mm;
  background: var(--kp-bg);
  font-size: ${M.eintragPt}pt;
  line-height: ${M.eintragZeile};
}
.kp-eintrag__text { flex: 1; ${umbruch} display: flex; flex-direction: column; }
.kp-eintrag__titel { ${umbruch} font-weight: 600; }
.kp-eintrag__titel.is-leer { font-weight: 400; color: var(--leise); }
.kp-eintrag__creator { ${umbruch} font-weight: 500; color: #404040; }
.kp-eintrag__creator a,
.kp-karte__creator a { color: inherit; text-decoration: underline; }
.kp-eintrag__format { ${umbruch} color: var(--leise); }
.kp-eintrag__produktion { font-weight: 600; color: var(--kp-text); }

/* Karte der Wochenansicht: Poster, Profilbild des Creators unten rechts darauf */
.kp-karte {
  flex: none;
  min-height: ${M.karte}mm;
  display: flex;
  gap: ${M.karteText}mm;
  padding: ${M.kartePad}mm;
  border-radius: 1.2mm;
  background: var(--kp-bg);
  overflow: hidden;
}
.kp-karte__medien { position: relative; flex: none; width: ${M.poster}mm; height: ${M.karte - 2 * M.kartePad}mm; }
.kp-karte__poster {
  width: 100%;
  height: 100%;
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
.kp-karte .kp-avatar--bubble {
  position: absolute;
  right: -1.1mm;
  bottom: -1mm;
  border: 0.5mm solid var(--kp-bg);
}
.kp-karte__text { flex: 1; ${umbruch} display: flex; flex-direction: column; font-size: ${M.kartePt}pt; line-height: ${M.karteZeile}; }
.kp-karte__titel { ${umbruch} font-weight: 600; }
.kp-karte__titel.is-leer { font-weight: 400; color: var(--leise); }
.kp-karte__creator { ${umbruch} font-weight: 500; }
.kp-karte__format { ${umbruch} color: var(--leise); }
.kp-karte__produktion {
  margin-top: auto;
  display: flex;
  align-items: flex-start;
  gap: 1mm;
  min-width: 0;
  font-weight: 600;
  color: var(--kp-text);
}
.kp-karte__produktion .kp-dot { margin-top: 0.8mm; }
.kp-karte__produktion span:last-child { ${umbruch} }
`;
