// zugangIcons.js
// Icons aus Paper „09 · Dashboard-Zugang“: Filter-Knopf über Tabellen und „Zugang widerrufen“.
// 24x24, Stroke 1.5. Einbindung in iconDefs.js per Spread.

const RUND = 'stroke-linecap="round" stroke-linejoin="round"';

export const ZUGANG_ICON_DEFS = {
  'filter-linien': { viewBox: '0 0 24 24', body: `<path ${RUND} d="M4 6h16M7 12h10M10 18h4" />` },
  'no-symbol': {
    viewBox: '0 0 24 24',
    body: `<path ${RUND} d="M18.364 18.364A9 9 0 0 0 5.636 5.636m12.728 12.728A9 9 0 0 1 5.636 5.636m12.728 12.728L5.636 5.636" />`
  }
};
