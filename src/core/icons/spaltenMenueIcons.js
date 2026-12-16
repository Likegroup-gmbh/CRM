// spaltenMenueIcons.js
// Hugeicons des Spalten-Menüs (Paper „10 · Kooperationen · Eigene Spalte hinzufügen (Flow)“).
// 24x24, Stroke 1.5. Einbindung in iconDefs.js per Spread.

const RUND = 'stroke-linecap="round" stroke-linejoin="round"';

export const SPALTEN_MENUE_ICON_DEFS = {
  // drag-drop-vertical
  griff: {
    viewBox: '0 0 24 24',
    body: `<path ${RUND} stroke-width="3" d="M8 6H8.00635M8 12H8.00635M8 18H8.00635M15.9937 6H16M15.9937 12H16M15.9937 18H16" />`
  },
  // arrow-left-01
  zurueck: {
    viewBox: '0 0 24 24',
    body: `<path ${RUND} d="M15 6C15 6 9 10.419 9 12C9 13.581 15 18 15 18" />`
  },
  // cancel-01
  entfernen: {
    viewBox: '0 0 24 24',
    body: `<path ${RUND} d="M19 5L5 19M5 5L19 19" />`
  }
};
