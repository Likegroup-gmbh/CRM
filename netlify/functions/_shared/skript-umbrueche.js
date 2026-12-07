// skript-umbrueche.js
// Zeilenumbrueche beim Skript-Upload (ADR 0073). Ein Absatz der Datei wird eine
// Leerzeile, ausser ein Label wie **Voiceover:** steht davor oder zwei
// Listenzeilen folgen aufeinander. Dann reicht ein Zeilenumbruch, damit Label
// und Text bzw. die Liste zusammenbleiben.
// Eine Quelle fuer den Word-Import (ESM-Import in src/modules/skripte/upload/liesDocx.js)
// und die Liky-Ausgabe beim PDF-Upload.

const LABEL_MAX = 60;

function letzteZeile(text) {
  const zeilen = String(text || '').split('\n');
  return zeilen[zeilen.length - 1];
}

function ersteZeile(text) {
  return String(text || '').split('\n')[0];
}

function ohneMarker(zeile) {
  return String(zeile || '').replace(/\*+/g, '').trim();
}

/** Kurze Zeile, die mit Doppelpunkt endet: **Voiceover:**, ***Text Overlay:***, B-Roll (ca. 5 Sek.): */
function istLabel(zeile) {
  const text = ohneMarker(zeile);
  return text.length > 1 && text.length <= LABEL_MAX && text.endsWith(':');
}

function istListenzeile(zeile) {
  return /^(\d+[.)]|[-–•])\s/.test(ohneMarker(zeile));
}

/** Trenner zwischen zwei Absaetzen. Steht an der Naht schon ein Umbruch, kommt nur einer dazu. */
function absatzTrenner(vorher, nachher) {
  if (vorher.endsWith('\n') || nachher.startsWith('\n')) return '\n';
  const zeile = letzteZeile(vorher);
  if (istLabel(zeile)) return '\n';
  if (istListenzeile(zeile) && istListenzeile(ersteZeile(nachher))) return '\n';
  return '\n\n';
}

/**
 * Liky-Ausgabe vereinheitlichen: hoechstens eine Leerzeile zwischen zwei
 * Absaetzen, keine Leerzeile nach einem Label und zwischen Listenzeilen.
 */
function ordneUmbrueche(text) {
  const absaetze = String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .split(/\n[ \t]*\n+/)
    .map((absatz) => absatz.replace(/^\n+|\n+$/g, ''))
    .filter((absatz) => absatz.trim());
  let out = '';
  for (const absatz of absaetze) {
    out += out ? absatzTrenner(out, absatz) + absatz : absatz;
  }
  return out.trim();
}

module.exports = { absatzTrenner, ordneUmbrueche, istLabel, istListenzeile };
