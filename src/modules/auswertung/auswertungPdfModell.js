// auswertungPdfModell.js
// Was „PDF-Export“ der Auswertung druckt: das Modell so, wie der Report es gerade zeigt (Ebene,
// Kategorie, Filter der Post-Tabelle), dazu Kopf und Zusammenfassung fürs Popover. Rein ohne DOM.
// Anders als die Kacheln im Report rechnen die Kennzahlen des PDF mit dem Filter: ein PDF für zwei
// Creator nennt deren Zahlen. Der Ist-CPM nutzt die Kostenanteile der Ebene wie die Kategorien.

import { berechneKennzahlen } from './auswertungKennzahlen.js';
import { istCpm } from './auswertungCpm.js';
import { KATEGORIEN, STANDARD_KATEGORIE, modellDerKategorie } from './auswertungKategorien.js';
import { FILTER, filterLage, passtZumFilter } from './auswertungFilter.js';

/**
 * @param {object} modell - baueModell der Ebene
 * @param {{ kategorie?: string, filter?: object }} sicht - aus dem Zustand des Reports
 */
export function pdfModell(modell, { kategorie = STANDARD_KATEGORIE, filter } = {}) {
  const m = modellDerKategorie(modell, kategorie);
  const lage = filterLage(m, filter);
  if (!lage.aktiv) return m;
  const posts = m.posts.filter(p => passtZumFilter({ einheit: m.einheitenById.get(p.einheitId), post: p }, lage.filter));
  return { ...m, posts, kennzahlen: berechneKennzahlen(posts, { cpm: istCpm(posts, m.kostenAnteile) }) };
}

/** „Creator: Lena Hoffmann · Plattform: 2 von 3“, ohne aktiven Filter „–“. */
export function filterText(modell, { kategorie = STANDARD_KATEGORIE, filter } = {}) {
  const lage = filterLage(modellDerKategorie(modell, kategorie), filter);
  if (!lage.aktiv) return '–';
  return FILTER.filter(f => lage.filter[f.key].length).map((f) => {
    const gewaehlt = lage.filter[f.key];
    const optionen = lage.optionen[f.key];
    const wert = gewaehlt.length === 1
      ? optionen.find(o => o.value === gewaehlt[0])?.label || gewaehlt[0]
      : `${gewaehlt.length} von ${optionen.length}`;
    return `${f.label}: ${wert}`;
  }).join(' · ');
}

export const kategorieLabel = (kategorie) => KATEGORIEN.find(k => k.value === kategorie)?.label || 'Gesamt';

/**
 * Titel und Untertitel des Deckblatts. Kampagne: ihr Name, sonst Produktion (und Linie) mit dem
 * Kampagnennamen darunter. Eine Kategorie steht im Untertitel.
 * @param {object} modell - baueModell
 * @param {{ kampagne?: { kampagnenname?: string }|null, kategorie?: string }} kontext
 * @returns {{ titel: string, untertitel: string }}
 */
export function pdfKopf(modell, { kampagne = null, kategorie = STANDARD_KATEGORIE } = {}) {
  const name = kampagne?.kampagnenname || '';
  const kat = kategorie === STANDARD_KATEGORIE ? '' : kategorieLabel(kategorie);
  if (modell?.kampagne) return { titel: name || 'Kampagne', untertitel: ['Gesamte Kampagne', kat].filter(Boolean).join(' · ') };
  return { titel: modell?.titel || 'Report', untertitel: [name, kat].filter(Boolean).join(' · ') };
}
