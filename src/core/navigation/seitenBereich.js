// seitenBereich.js
// Bereich der aktuellen Route am Seitenrahmen (.main-content[data-bereich]).
// Der Kampagnen-Flow (Liste, Kampagne, Produktion) und die Masterlisten stehen auf 24 px Seitenrand.
// Das CSS hängt deshalb an der Route und nicht am gerenderten Inhalt: Zwischen zwei Seiten ist der
// Inhalt kurz leer oder ein Spinner, die Topbar fiele dort auf ihre 16 px zurück und sprang danach wieder.

const BEREICHE = {
  kampagne: 'kampagne',
  produktion: 'kampagne',
  'creator-lists': 'masterliste'
};

/** Bereich zu einem Routen-Segment, null für Seiten ohne eigenen Seitenrand. */
export function bereichFuerSegment(segment) {
  return Object.hasOwn(BEREICHE, segment ?? '') ? BEREICHE[segment] : null;
}

/** Bereich der Route am Seitenrahmen setzen oder entfernen. */
export function setSeitenBereich(segment, root = document.querySelector('.main-content')) {
  if (!root) return;
  const bereich = bereichFuerSegment(segment);
  if (bereich) root.dataset.bereich = bereich;
  else delete root.dataset.bereich;
}
