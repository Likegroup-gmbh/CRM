// dashboardSkriptStelle.js
// Stellen im gelesenen Skript: markierter Text wird zum Zitat einer Rückfrage, ein Klick auf die
// Rückfrage hebt die Stelle wieder hervor (wie Kommentare in Word). Die Hervorhebung läuft über die
// CSS Custom Highlight API, das DOM des Skripts bleibt unverändert.

export const HIGHLIGHT = 'cdash-rueckfrage';

const ohneLeerraum = (s) => String(s || '').replace(/\s+/g, '');

/**
 * Position eines Zitats in einer Folge von Textstücken, Leerraum zählt nicht mit
 * (zwischen Absätzen steht im DOM keiner, im markierten Text schon).
 * @returns {{ start: { i: number, offset: number }, ende: { i: number, offset: number } } | null}
 */
export function stelleIn(texte, zitat) {
  const gesucht = ohneLeerraum(zitat);
  if (!gesucht) return null;
  const positionen = [];
  let flach = '';
  texte.forEach((text, i) => {
    for (let o = 0; o < text.length; o++) {
      if (/\s/.test(text[o])) continue;
      flach += text[o];
      positionen.push({ i, offset: o });
    }
  });
  const treffer = flach.indexOf(gesucht);
  if (treffer < 0) return null;
  const letzte = positionen[treffer + gesucht.length - 1];
  return { start: positionen[treffer], ende: { i: letzte.i, offset: letzte.offset + 1 } };
}

function textKnoten(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const knoten = [];
  while (walker.nextNode()) knoten.push(walker.currentNode);
  return knoten;
}

/** Range des Zitats, zuerst im passenden Abschnitt, sonst im ganzen Skript. */
export function findeStelle(root, { zitat, sektion, istVisuell }) {
  const bereiche = [];
  if (sektion) {
    const sel = `[data-sektion="${sektion}"]${istVisuell ? '[data-visuell]' : ':not([data-visuell])'}`;
    bereiche.push(...root.querySelectorAll(sel));
  }
  bereiche.push(root);
  for (const bereich of bereiche) {
    const knoten = textKnoten(bereich);
    const pos = stelleIn(knoten.map((k) => k.data), zitat);
    if (!pos) continue;
    const range = document.createRange();
    range.setStart(knoten[pos.start.i], pos.start.offset);
    range.setEnd(knoten[pos.ende.i], pos.ende.offset);
    return range;
  }
  return null;
}

/** Markierter Text im Skript als Zitat samt Abschnitt, sonst null. */
export function markierteStelle(root) {
  const sel = window.getSelection?.();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const zitat = sel.toString().replace(/\s+/g, ' ').trim();
  if (zitat.length < 2) return null;
  const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const block = startEl?.closest('[data-sektion]');
  return {
    zitat,
    sektion: block?.dataset.sektion || null,
    istVisuell: Boolean(block?.hasAttribute('data-visuell')),
    range: range.cloneRange(),
  };
}

export function hebeHervor(range) {
  if (!globalThis.CSS?.highlights || typeof globalThis.Highlight !== 'function') return false;
  if (range) CSS.highlights.set(HIGHLIGHT, new Highlight(range));
  else CSS.highlights.delete(HIGHLIGHT);
  return true;
}

export function zeigeStelle(range) {
  const el = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const box = range.getBoundingClientRect();
  if (box.top < 80 || box.bottom > window.innerHeight - 40) el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
