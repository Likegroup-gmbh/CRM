// auswertungCpmZelle.js
// Anzeige des Ist-CPM nach Paper „Ist-CPM · Entwurf D · Wort + Skala ohne Ziel“: oben das Wort der
// Stufe in ihrer Farbe und der Wert, darunter fünf gleich breite Stufen. Nur die getroffene Stufe
// ist kräftig, der schwarze Punkt zeigt die Lage darin. Die Kennzahl „Kosten pro 1.000 Aufrufe“
// folgt „Ist-CPM · Kachel · Entwurf F · Tag im Kopf“: Skala über die volle Breite, Grenzen darunter,
// die Stufe als Status-Tag. Die Stufen kommen aus der Ampel der Kampagne (modell.cpmStufen).
// Die data-cpm-*-Attribute braucht auswertungAmpelMotion.js, um nach „Ampel anpassen“ an Ort und
// Stelle umzustellen. Optik in auswertung-cpm.css.

import { CPM_STUFEN, cpmPosition, cpmStufe } from './auswertungCpm.js';
import { LEER, esc, euro } from './auswertungFormat.js';

/** Skala in Pixeln wie im Entwurf: fünf Segmente à 32 px mit 2 px Abstand, Punkt 12 px. */
const SEGMENT = 32;
const LUECKE = 2;
const PUNKT = 12;
const BREITE = CPM_STUFEN.length * SEGMENT + (CPM_STUFEN.length - 1) * LUECKE;

/** Linke Kante des Punkts in der Zelle, in px. */
export function punktLinks(wert, stufen = CPM_STUFEN) {
  const { index, anteil } = cpmPosition(wert, stufen);
  const mitte = index * (SEGMENT + LUECKE) + anteil * SEGMENT;
  return Math.min(BREITE - PUNKT, Math.max(0, mitte - PUNKT / 2));
}

/**
 * Lage über die volle Breite: fünf Segmente mit flex 1 und vier Lücken à 2 px. CSS rechnet
 * (100 % − 8 px) × Anteil + Lücken davor, deshalb gehen beide Teile getrennt als Variable mit.
 */
export function kennzahlLage(wert, stufen = CPM_STUFEN) {
  const { index, anteil } = cpmPosition(wert, stufen);
  return { lage: (index + anteil) / stufen.length, luecken: index * LUECKE };
}

const lage = (anteil, luecken) => `--cpm-lage: ${anteil.toFixed(4)}; --cpm-luecken: ${luecken}px`;

const segmenteHtml = (stufen, stufe) => stufen.map(s => `<span class="auswertung-cpm__segment auswertung-cpm__segment--${s.key}${s === stufe ? ' auswertung-cpm__segment--aktiv' : ''}"></span>`).join('');

/** Nur die Skala (Segmente und Punkt), ohne Wort und Wert. */
export function renderCpmSkala(wert, stufen = CPM_STUFEN) {
  const stufe = cpmStufe(wert, stufen);
  if (!stufe) return '';
  return `<span class="auswertung-cpm__skala" aria-hidden="true">${segmenteHtml(stufen, stufe)}<span class="auswertung-cpm__punkt" data-cpm-punkt style="left: ${punktLinks(wert, stufen).toFixed(1)}px"></span></span>`;
}

/** Wort der Stufe in ihrer Farbe, leer ohne Wert. Der innere Span rollt beim Stufenwechsel. */
export function renderCpmWort(wert, stufen = CPM_STUFEN) {
  const stufe = cpmStufe(wert, stufen);
  return stufe ? `<span class="auswertung-cpm__wort auswertung-cpm__wort--${stufe.key}" data-cpm-wort><span>${esc(stufe.label)}</span></span>` : '';
}

/** Stufe als Status für den Gruppenkopf (KennzahlGruppen `status`), null ohne Wert. */
export function cpmStatus(wert, stufen = CPM_STUFEN) {
  const stufe = cpmStufe(wert, stufen);
  return stufe ? { text: stufe.label, ton: stufe.ton } : null;
}

/** Derselbe Tag als fertiges HTML, für Kacheln ohne Gruppenkopf. */
export function renderCpmStatus(wert, stufen = CPM_STUFEN) {
  const status = cpmStatus(wert, stufen);
  return status ? `<span class="status-badge kennzahl-gruppe__status kennzahl-gruppe__status--${status.ton}">${esc(status.text)}</span>` : '';
}

/** Index der Grenzen (0 bis 3), die die getroffene Stufe einfassen. */
export function aktiveGrenzen(stufen, stufe) {
  const aktiv = stufen.indexOf(stufe);
  return new Set([aktiv - 1, aktiv].filter(i => i >= 0 && i < stufen.length - 1));
}

function grenzenHtml(stufen, stufe) {
  const aktiv = aktiveGrenzen(stufen, stufe);
  return stufen.slice(0, -1).map((s, i) => {
    const klasse = aktiv.has(i) ? ' auswertung-cpm__grenze--aktiv' : '';
    return `<span class="auswertung-cpm__grenze${klasse}" data-cpm-grenze="${i}" style="${lage((i + 1) / stufen.length, i * LUECKE + LUECKE / 2)}"><span data-cpm-grenze-zahl>${s.bis}</span>\u00a0€</span>`;
  }).join('');
}

/** Skala über die volle Breite mit den Grenzen darunter, für die Kennzahl „Kosten pro 1.000 Aufrufe“. */
export function renderCpmKennzahl(wert, stufen = CPM_STUFEN) {
  const stufe = cpmStufe(wert, stufen);
  if (!stufe) return '';
  const { lage: anteil, luecken } = kennzahlLage(wert, stufen);
  return `
    <div class="auswertung-cpm-kennzahl" role="img" aria-label="${esc(cpmAriaLabel(wert, stufen))}" data-cpm-wert="${wert}">
      <span class="auswertung-cpm__skala auswertung-cpm__skala--voll" aria-hidden="true">${segmenteHtml(stufen, stufe)}<span class="auswertung-cpm__punkt" data-cpm-punkt style="${lage(anteil, luecken)}"></span></span>
      <span class="auswertung-cpm__grenzen" aria-hidden="true">${grenzenHtml(stufen, stufe)}</span>
    </div>`;
}

export const cpmAriaLabel = (wert, stufen = CPM_STUFEN) => {
  const stufe = cpmStufe(wert, stufen);
  return stufe ? `Ist-CPM ${euro(wert)}, ${stufe.label}` : 'Ist-CPM ohne Wert';
};

function rechenweg({ kosten, aufrufe, posts }) {
  const weg = `${euro(kosten)} Kosten ÷ ${aufrufe.toLocaleString('de-DE')} Aufrufe × 1.000`;
  return posts > 1 ? `${weg}, Kosten des Videos auf ${posts} Posts nach Aufrufen verteilt` : weg;
}

/**
 * Inhalt der Tabellenzelle eines Posts: Wort und Wert, darunter die Skala. Ohne Anteil „–“ mit
 * `leer` als Hinweis.
 * @param {{ cpm: number, video: { kosten: number, aufrufe: number, posts: number } }|null|undefined} anteil
 *   Eintrag aus kostenJePost
 * @param {{ leer?: string, stufen?: object[] }} [opts] - `stufen`: Ampel der Kampagne (modell.cpmStufen)
 */
export function renderCpmZelle(anteil, { leer = 'keine Kosten am Video', stufen = CPM_STUFEN } = {}) {
  const wert = anteil?.cpm;
  if (!cpmStufe(wert, stufen)) {
    return `<span class="auswertung-cpm auswertung-cpm--leer" title="${esc(leer)}">${LEER}</span>`;
  }
  const titel = rechenweg(anteil.video);
  return `
    <span class="auswertung-cpm" role="img" aria-label="${esc(cpmAriaLabel(wert, stufen))}" title="${esc(titel)}" data-cpm-wert="${wert}">
      <span class="auswertung-cpm__kopf">${renderCpmWort(wert, stufen)}<span class="auswertung-cpm__wert">${esc(euro(wert))}</span></span>
      ${renderCpmSkala(wert, stufen)}
    </span>`;
}
