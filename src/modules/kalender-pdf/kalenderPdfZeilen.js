// kalenderPdfZeilen.js
// Wie hoch ein Eintrag des Kalender-PDF wird. Die Texte brechen um statt abgeschnitten zu werden, die
// Vorlage (reine Funktion ohne DOM, läuft auch in der Function) muss also vor dem Setzen wissen, wie
// viele Zeilen ein Name braucht, um die Wochenzeilen hoch genug zu machen und die Seiten umzubrechen
// (kalenderPdfSeiten.js). Gerechnet wird mit der Breite jedes Zeichens in Geist (kalenderPdfSchrift.js) und
// etwas Reserve: lieber eine Zeile zu viel als ein Eintrag, der nicht in die Zelle passt.

import { zeichenBreite } from './kalenderPdfSchrift.js';
import { MASSE as M } from './kalenderPdfStil.js';

const MM_JE_PT = 25.4 / 72;
// Reserve für Rundung und Kerning: eine Zeile gilt als voll, sobald 96 % ihrer Breite belegt sind
const RESERVE = 0.96;
// Chromium bricht nach Bindestrich und Gedankenstrich um, nicht nur am Leerzeichen
const NACH_STRICH = new Set(['-', '–', '—']);

const NBSP_PUNKT = '\u00a0· ';
const mm = (v) => Math.round(v * 100) / 100;
const zeilenHoehe = (pt, faktor) => pt * faktor * MM_JE_PT;

/** Schmale Tageszelle: Seite innen ohne die sechs Linien, geteilt durch sieben Tage. */
export const TAG_BREITE = (M.innen - 6 * M.linie) / 7;
const TAG_INNEN = TAG_BREITE - 2 * M.tagPadX;

/** Trenner „ · “ klebt am Wort davor, damit keine Zeile mit dem Punkt beginnt. */
export const punkte = (text) => String(text || '').replace(/ · /g, NBSP_PUNKT);

/**
 * Stücke zwischen zwei Umbruchstellen: Breite der Zeichen (mm), dahinter die Breite des Leerzeichens, das am
 * Zeilenende wegfällt. Der geschützte Leerraum vor dem Punkt ist keine Umbruchstelle.
 */
function stuecke(laeufe, emMm) {
  const liste = [];
  let offen = { zeichen: [], leer: 0 };
  const schliesse = () => {
    if (offen.zeichen.length || offen.leer) liste.push(offen);
    offen = { zeichen: [], leer: 0 };
  };
  laeufe.forEach(([text, gewicht]) => [...String(text || '')].forEach((z) => {
    if (/[ \t\n]/.test(z)) {
      if (offen.zeichen.length) offen.leer = zeichenBreite(' ', gewicht) * emMm;
      schliesse();
      return;
    }
    offen.zeichen.push(zeichenBreite(z, gewicht) * emMm);
    if (NACH_STRICH.has(z)) schliesse();
  }));
  schliesse();
  return liste.filter(s => s.zeichen.length).map(s => ({ ...s, breite: s.zeichen.reduce((a, b) => a + b, 0) }));
}

/**
 * Zeilen, die `text` in einer Spalte der Breite `breite` (mm) füllt, bei Schriftgröße `pt`, so wie Chromium
 * umbricht: Stück für Stück, was nicht mehr passt, beginnt die nächste Zeile; ein Stück breiter als die Spalte
 * bricht überall (overflow-wrap: anywhere). `text` ist ein String im Gewicht `gewicht` oder eine Folge von
 * Teilen `[text, gewicht]`, wenn eine Zeile verschiedene Gewichte mischt.
 */
export function zeilen(text, breite, pt, { gewicht = 400 } = {}) {
  const teile = stuecke(Array.isArray(text) ? text : [[text, gewicht]], pt * MM_JE_PT);
  if (!teile.length) return 0;
  const max = breite * RESERVE;
  let n = 1;
  let x = 0;
  const umbruch = () => {
    n += 1;
    x = 0;
  };
  teile.forEach((s) => {
    if (x > 0 && x + s.breite > max) umbruch();
    if (s.breite <= max) {
      x += s.breite + s.leer;
      return;
    }
    s.zeichen.forEach((w) => {
      if (x > 0 && x + w > max) umbruch();
      x += w;
    });
    x += s.leer;
  });
  return n;
}

const titelText = (e) => e.titel || 'Ohne Titel';

/**
 * Dritte Zeile eines Eintrags so, wie eintragHtml sie setzt: Produktion halbfett (nur wenn das PDF mehrere
 * zeigt), dahinter Plattform · Typ · Video-Nr. normal.
 */
const extraTeile = (e, { mitProduktion = false } = {}) => {
  const format = punkte(e.format);
  if (!mitProduktion) return [[format, 400]];
  return [[e.produktion, 600], [format ? `${NBSP_PUNKT}${format}` : '', 400]];
};

/** Höhe eines Eintrags (Titel, Creator, Extra) neben dem Avatar, samt Padding. */
export function hoeheEintrag(e, opts) {
  const breite = TAG_INNEN - 2 * M.eintragPadX - M.avatar - M.avatarGap;
  const n = zeilen(titelText(e), breite, M.eintragPt, { gewicht: 600 })
    + zeilen(e.creator, breite, M.eintragPt, { gewicht: 500 })
    + zeilen(extraTeile(e, opts), breite, M.eintragPt);
  return mm(2 * M.eintragPadY + n * zeilenHoehe(M.eintragPt, M.eintragZeile));
}

/** Höhe einer Karte der Wochenansicht: Text neben dem Poster, mindestens so hoch wie das Poster. */
export function hoeheKarte(e) {
  const breite = TAG_INNEN - 2 * M.kartePad - M.poster - M.karteText;
  const n = zeilen(titelText(e), breite, M.kartePt, { gewicht: 600 })
    + zeilen(e.creator, breite, M.kartePt, { gewicht: 500 })
    + zeilen(punkte(e.format), breite, M.kartePt)
    + Math.max(1, zeilen(e.produktion, breite - M.produktionPunkt, M.kartePt, { gewicht: 600 }));
  return mm(Math.max(M.karte, 2 * M.kartePad + n * zeilenHoehe(M.kartePt, M.karteZeile)));
}

const floor2 = (v) => Math.floor(v * 100) / 100;

/**
 * Höhe jeder Wochenzeile einer Seite in mm bei gegebenem Bedarf (Kopf, Padding und die Einträge des vollsten
 * Tages). Jede Zeile bekommt ihren Bedarf, leere mindestens `zeileMin`; mit `fuellen` verteilt sich der übrige
 * Platz der Seite gleich auf alle Zeilen. Dass der Bedarf auf die Seite passt, sorgt der Umbruch (kalenderPdfSeiten.js).
 */
export function zeilenHoehen(bedarfe, { fuellen = true } = {}) {
  const n = bedarfe.length;
  if (!n) return [];
  const platz = M.raster - M.wochentage - n * M.linie;
  const wunsch = bedarfe.map(b => Math.max(b, Math.min(M.zeileMin, platz / n)));
  const summe = wunsch.reduce((a, b) => a + b, 0);
  const extra = fuellen ? Math.max(0, platz - summe) / n : 0;
  return wunsch.map(w => floor2(w + extra));
}

/** Bedarf einer Wochenzeile in mm: Tageskopf, Padding und alle Einträge des vollsten Tages. */
export function zeilenBedarf(woche, hoehe, gap) {
  const inhalt = woche.map(tag => (tag.eintraege || []).reduce((summe, e) => summe + gap + hoehe(e), 0));
  return M.tagKopf + 2 * M.tagPad + Math.max(0, ...inhalt);
}

/** Wie viele der Einträge in `frei` mm passen, in Reihenfolge, mit `gap` dazwischen (und vor dem ersten). */
export function passende(eintraege, hoehe, frei, gap) {
  let belegt = 0;
  let n = 0;
  for (const e of eintraege) {
    belegt += gap + hoehe(e);
    if (belegt > frei) break;
    n += 1;
  }
  return n;
}
