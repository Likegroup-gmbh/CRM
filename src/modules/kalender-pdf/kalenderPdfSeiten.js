// kalenderPdfSeiten.js
// Seitenumbruch des Kalender-PDF: jedes Video steht in seiner Tageszelle, eine Wochenzeile wird so hoch wie ihr
// vollster Tag. Passt eine Woche nicht mehr ganz auf die Seite, beginnt sie dort und ihre Tage laufen auf der
// nächsten Seite als „Fortsetzung“ weiter; nur wenn unten höchstens `VERSCHNITT_MAX` frei ist, kommt die ganze
// Woche auf die nächste Seite. Jede Seite hat ihre Wochentagszeile. Alle Seiten bis auf die letzte füllen ihre
// Höhe aus; die letzte von mehreren bleibt so hoch wie ihr Inhalt. Reine Funktion ohne DOM.

import { MASSE as M } from './kalenderPdfStil.js';
import { passende, zeilenBedarf, zeilenHoehen } from './kalenderPdfZeilen.js';

/** Höhe der Wochenzeilen einer Seite samt ihrer Linien: das Raster ohne die Wochentagszeile. */
const SEITE = M.raster - M.wochentage;
/** So viel Platz (mm) darf unten frei bleiben, bevor eine Woche geteilt statt ganz umbrochen wird. */
export const VERSCHNITT_MAX = SEITE / 4;

const hatEintraege = (tage) => tage.some(t => t.eintraege.length);

/**
 * Teilt eine Wochenzeile an der Höhe `frei` (mm, ohne Linie): vorne, was je Tag hineinpasst, hinten der Rest als
 * Fortsetzung. Mit `mindestens` steht vorne je Tag mindestens ein Eintrag, damit eine leere Seite immer weiterkommt.
 */
function teilen(tage, frei, { hoehe, gap }, mindestens) {
  const platz = frei - M.tagKopf - 2 * M.tagPad;
  const n = tage.map(t => Math.max(mindestens ? 1 : 0, passende(t.eintraege, hoehe, platz, gap)));
  return [
    tage.map((t, i) => ({ ...t, eintraege: t.eintraege.slice(0, n[i]) })),
    tage.map((t, i) => ({ ...t, eintraege: t.eintraege.slice(n[i]), fortsetzung: true }))
  ];
}

/**
 * @param {object[][]} wochen - Wochen mit Tagen wie kalenderPdfVm sie liefert
 * @param {{ hoehe: (e: object) => number, gap: number }} masse - Höhe eines Eintrags und Abstand dazwischen
 * @returns {{ zeilen: { tage: { tag: object, eintraege: object[], fortsetzung: boolean }[], bedarf: number }[],
 *   hoehen: number[] }[]} Seiten mit ihren Wochenzeilen und deren Höhe in mm, mindestens eine
 */
export function seitenAus(wochen, masse) {
  const bedarf = (tage) => zeilenBedarf(tage, masse.hoehe, masse.gap);
  const seiten = [[]];
  let frei = SEITE;
  const setze = (tage) => {
    const b = bedarf(tage);
    seiten[seiten.length - 1].push({ tage, bedarf: b });
    frei -= Math.max(b, M.zeileMin) + M.linie;
  };
  const neueSeite = () => {
    seiten.push([]);
    frei = SEITE;
  };

  const offen = wochen.map(w => w.map(tag => ({ tag, eintraege: tag.eintraege || [], fortsetzung: false })));
  while (offen.length) {
    const tage = offen.shift();
    if (Math.max(bedarf(tage), M.zeileMin) + M.linie <= frei) {
      setze(tage);
      continue;
    }
    const leer = !seiten[seiten.length - 1].length;
    const [vorne, hinten] = teilen(tage, frei - M.linie, masse, leer);
    if (leer || (frei > VERSCHNITT_MAX && hatEintraege(vorne))) {
      setze(vorne);
      if (hatEintraege(hinten)) offen.unshift(hinten);
    } else {
      offen.unshift(tage);
    }
    neueSeite();
  }
  if (seiten.length > 1 && !seiten[seiten.length - 1].length) seiten.pop();

  return seiten.map((zeilen, i) => ({
    zeilen,
    hoehen: zeilenHoehen(zeilen.map(z => z.bedarf), { fuellen: seiten.length === 1 || i < seiten.length - 1 })
  }));
}
