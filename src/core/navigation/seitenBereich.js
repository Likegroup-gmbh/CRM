// seitenBereich.js
// Bereich der aktuellen Route am Seitenrahmen (.main-content[data-bereich]).
// Der Kampagnen-Flow (Liste, Kampagne, Produktion) steht auf 24 px Seitenrand. Das CSS hängt
// deshalb an der Route und nicht am gerenderten Inhalt: Zwischen zwei Seiten ist der Inhalt
// kurz leer oder ein Spinner, die Topbar fiele dort auf ihre 16 px zurück und sprang danach wieder.

const KAMPAGNEN_FLOW = new Set(['kampagne', 'produktion']);

/** Bereich zu einem Routen-Segment, null für Seiten außerhalb des Kampagnen-Flows. */
export function bereichFuerSegment(segment) {
  return KAMPAGNEN_FLOW.has(segment) ? 'kampagne' : null;
}

/** Bereich der Route am Seitenrahmen setzen oder entfernen. */
export function setSeitenBereich(segment, root = document.querySelector('.main-content')) {
  if (!root) return;
  const bereich = bereichFuerSegment(segment);
  if (bereich) root.dataset.bereich = bereich;
  else delete root.dataset.bereich;
}
