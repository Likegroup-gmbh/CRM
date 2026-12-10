// auswertungCpmZelle.js
// Anzeige des Ist-CPM nach Paper „Ist-CPM · Entwurf D · Wort + Skala ohne Ziel“: oben das Wort der
// Stufe in ihrer Farbe und der Wert, darunter fünf gleich breite Stufen. Nur die getroffene Stufe
// ist kräftig, der schwarze Punkt zeigt die Lage darin. Die Kennzahl „Kosten pro 1.000 Aufrufe“
// folgt „Ist-CPM · Kachel · Entwurf F · Tag im Kopf“: Skala über die volle Breite, Grenzen darunter,
// die Stufe als Status-Tag. Optik in auswertung-cpm.css.

import { CPM_STUFEN, cpmPosition, cpmStufe } from './auswertungCpm.js';
import { LEER, esc, euro } from './auswertungFormat.js';

/** Skala in Pixeln wie im Entwurf: fünf Segmente à 32 px mit 2 px Abstand, Punkt 12 px. */
const SEGMENT = 32;
const LUECKE = 2;
const PUNKT = 12;
const BREITE = CPM_STUFEN.length * SEGMENT + (CPM_STUFEN.length - 1) * LUECKE;

function punktLinks(wert) {
  const { index, anteil } = cpmPosition(wert);
  const mitte = index * (SEGMENT + LUECKE) + anteil * SEGMENT;
  return Math.min(BREITE - PUNKT, Math.max(0, mitte - PUNKT / 2));
}

/** Nur die Skala (Segmente und Punkt), ohne Wort und Wert. */
export function renderCpmSkala(wert) {
  const stufe = cpmStufe(wert);
  if (!stufe) return '';
  const segmente = CPM_STUFEN.map(s => `<span class="auswertung-cpm__segment auswertung-cpm__segment--${s.key}${s === stufe ? ' auswertung-cpm__segment--aktiv' : ''}"></span>`).join('');
  return `<span class="auswertung-cpm__skala" aria-hidden="true">${segmente}<span class="auswertung-cpm__punkt" style="left: ${punktLinks(wert).toFixed(1)}px"></span></span>`;
}

/** Wort der Stufe in ihrer Farbe, leer ohne Wert. */
export function renderCpmWort(wert) {
  const stufe = cpmStufe(wert);
  return stufe ? `<span class="auswertung-cpm__wort auswertung-cpm__wort--${stufe.key}">${esc(stufe.label)}</span>` : '';
}

/** Stufe als Status für den Gruppenkopf (KennzahlGruppen `status`), null ohne Wert. */
export function cpmStatus(wert) {
  const stufe = cpmStufe(wert);
  return stufe ? { text: stufe.label, ton: stufe.ton } : null;
}

/** Derselbe Tag als fertiges HTML, für Kacheln ohne Gruppenkopf. */
export function renderCpmStatus(wert) {
  const status = cpmStatus(wert);
  return status ? `<span class="status-badge kennzahl-gruppe__status kennzahl-gruppe__status--${status.ton}">${esc(status.text)}</span>` : '';
}

// Lage über die volle Breite: fünf Segmente mit flex 1 und vier Lücken à 2 px. CSS rechnet
// (100 % − 8 px) × Anteil + Lücken davor, deshalb gehen beide Teile getrennt als Variable mit.
const lage = (anteil, luecken) => `--cpm-lage: ${anteil.toFixed(4)}; --cpm-luecken: ${luecken}px`;

function grenzenHtml(stufe) {
  const aktiv = CPM_STUFEN.indexOf(stufe);
  return CPM_STUFEN.slice(0, -1).map((s, i) => {
    const nr = i + 1;
    const klasse = nr === aktiv || nr === aktiv + 1 ? ' auswertung-cpm__grenze--aktiv' : '';
    return `<span class="auswertung-cpm__grenze${klasse}" style="${lage(nr / CPM_STUFEN.length, i * LUECKE + LUECKE / 2)}">${s.bis}\u00a0€</span>`;
  }).join('');
}

/** Skala über die volle Breite mit den Grenzen darunter, für die Kennzahl „Kosten pro 1.000 Aufrufe“. */
export function renderCpmKennzahl(wert) {
  const stufe = cpmStufe(wert);
  if (!stufe) return '';
  const { index, anteil } = cpmPosition(wert);
  const segmente = CPM_STUFEN.map(s => `<span class="auswertung-cpm__segment auswertung-cpm__segment--${s.key}${s === stufe ? ' auswertung-cpm__segment--aktiv' : ''}"></span>`).join('');
  return `
    <div class="auswertung-cpm-kennzahl" role="img" aria-label="${esc(cpmAriaLabel(wert))}">
      <span class="auswertung-cpm__skala auswertung-cpm__skala--voll" aria-hidden="true">${segmente}<span class="auswertung-cpm__punkt" style="${lage((index + anteil) / CPM_STUFEN.length, index * LUECKE)}"></span></span>
      <span class="auswertung-cpm__grenzen" aria-hidden="true">${grenzenHtml(stufe)}</span>
    </div>`;
}

export const cpmAriaLabel = (wert) => {
  const stufe = cpmStufe(wert);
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
 * @param {{ leer?: string }} [opts]
 */
export function renderCpmZelle(anteil, { leer = 'keine Kosten am Video' } = {}) {
  const wert = anteil?.cpm;
  if (!cpmStufe(wert)) {
    return `<span class="auswertung-cpm auswertung-cpm--leer" title="${esc(leer)}">${LEER}</span>`;
  }
  const titel = rechenweg(anteil.video);
  return `
    <span class="auswertung-cpm" role="img" aria-label="${esc(cpmAriaLabel(wert))}" title="${esc(titel)}">
      <span class="auswertung-cpm__kopf">${renderCpmWort(wert)}<span class="auswertung-cpm__wert">${esc(euro(wert))}</span></span>
      ${renderCpmSkala(wert)}
    </span>`;
}
