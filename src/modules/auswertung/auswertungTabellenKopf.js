// auswertungTabellenKopf.js
// Spalten und Kopf der Post-Tabelle sowie die Zeile unter „Posts“ (Stand bzw. Kennzahlen der
// gefilterten Posts). Die Spalte „Ist-CPM“ steht nur mit Preis-Sicht da, als letzte und nicht
// sortierbar.

import { renderSortHeaderCell } from '../../core/list/sortableHeader.js';
import { berechneKennzahlen } from './auswertungKennzahlen.js';
import { gefilterteZeilen, offeneZeilen } from './auswertungGruppen.js';
import { filterLage } from './auswertungFilter.js';
import { exakt, kompakt, sekunden } from './auswertungFormat.js';

const SPALTEN = [
  { label: '#', className: 'auswertung-tabelle__rang' },
  { label: 'Creator' },
  { label: 'Post' },
  { label: 'Plattform' },
  { label: 'Gepostet', field: 'gepostet' },
  { label: 'Aufrufe', field: 'aufrufe', className: 'auswertung-zahl' },
  { label: 'Likes', field: 'likes', className: 'auswertung-zahl' },
  { label: 'Kommentare', field: 'comments', className: 'auswertung-zahl' },
  { label: 'Betrachter', field: 'reach', className: 'auswertung-zahl' },
  { label: 'Interaktionen', field: 'interaktionen', className: 'auswertung-zahl' },
  { label: 'Ø Wiedergabe', field: 'wiedergabe', className: 'auswertung-zahl' },
  { label: 'Link-Klicks', field: 'linkClicks', className: 'auswertung-zahl' },
  { label: 'Sticker-Taps', field: 'stickerTaps', className: 'auswertung-zahl' }
];

export const spaltenAnzahl = ({ zeigeKosten = false } = {}) => SPALTEN.length + (zeigeKosten ? 1 : 0);

const CPM_KOPF = '<th class="auswertung-tabelle__cpm" title="Kosten des Videos ÷ Aufrufe × 1.000">Ist-CPM</th>';

export function renderTabellenKopf(sort, { zeigeKosten = false } = {}) {
  return `<tr>${SPALTEN.map(c => renderSortHeaderCell(c, sort)).join('')}${zeigeKosten ? CPM_KOPF : ''}</tr>`;
}

/**
 * Ohne Filter der Stand der Ebene, mit Filter dazu Aufrufe, Interaktionen und Ø Wiedergabe
 * der gefilterten bestätigten Posts, gerechnet wie die Kacheln.
 */
export function tabellenSub(modell, { team = false, filter } = {}) {
  const lage = filterLage(modell, filter);
  const ohneZahlen = (zeilen) => zeilen.filter(z => z.status !== 'optional').length;
  if (!lage.aktiv) {
    const ohne = ohneZahlen(team ? offeneZeilen(modell) : []);
    return [`${exakt(modell.fortschritt.bestaetigt)} ausgewertet`, ohne ? `${exakt(ohne)} ohne Zahlen` : '']
      .filter(Boolean).join(' · ');
  }
  const { bestaetigt, offen } = gefilterteZeilen(modell, { team, filter: lage.filter });
  const k = berechneKennzahlen(bestaetigt);
  const ohne = ohneZahlen(offen);
  return [
    `${exakt(bestaetigt.length)} von ${exakt(modell.fortschritt.bestaetigt)} ausgewertet`,
    k.aufrufe != null ? `${kompakt(k.aufrufe)} Aufrufe` : '',
    k.interaktionen != null ? `${kompakt(k.interaktionen)} Interaktionen` : '',
    k.wiedergabe != null ? `Ø ${sekunden(k.wiedergabe)} Wiedergabe` : '',
    ohne ? `${exakt(ohne)} ohne Zahlen` : ''
  ].filter(Boolean).join(' · ');
}
