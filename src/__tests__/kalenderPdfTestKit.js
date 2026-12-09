// Gemeinsame Fakes der Tests des Kalender-PDF: View-Model-Einträge und eine Woche wie kalenderPdfVm sie liefert.

import { kalenderPdfVm } from '../modules/kalender-pdf/kalenderPdfModell.js';

export const dom = (html) => new DOMParser().parseFromString(html, 'text/html');

/** Mindesthöhen der Wochenzeilen (mm) aus `--zeilen` am Raster, je Seite eine Liste. */
export const zeilenJeSeite = (html) => [...html.matchAll(/--zeilen: ([^"]+)"/g)]
  .map(m => [...m[1].matchAll(/minmax\(([\d.]+)mm, auto\)/g)].map(z => parseFloat(z[1])));

export function eintrag(i, extra = {}) {
  return {
    id: `v${i}`, titel: `Titel ${i}`, creator: `Creator ${i}`, initial: 'C', bild: null, format: 'Reel · Video 1',
    produktion: 'Food', farbe: 0, posterUrl: null, ...extra
  };
}

/** Eine Woche, am Mittwoch `n` Einträge. */
export function wochenVm(n, extra = {}) {
  const tage = Array.from({ length: 7 }, (_, i) => ({
    iso: `2026-11-${String(9 + i).padStart(2, '0')}`, tag: String(9 + i), kurz: `${9 + i}. Nov.`,
    datum: `Tag ${9 + i}`, imZeitraum: true, eintraege: i === 2 ? Array.from({ length: n }, (_, k) => eintrag(k)) : []
  }));
  return {
    titel: 'Herbst', untertitel: 'Alle Produktionen', kunde: null, modus: 'woche', dichte: 'karten',
    zeitraum: '9. Nov. – 15. Nov. 2026', zaehler: `${n} Videos`, wochentage: ['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO'],
    produktionen: [{ name: 'Herbst – Food', kurz: 'Food', farbe: 0, anzahl: n }], wochen: [tage], ...extra
  };
}

/** November 2026 ohne Videos, `eintraege` stehen in einem Tag (Standard: Mittwoch der zweiten Woche). */
export function monatsVm(eintraege, { woche = 1, tag = 2 } = {}) {
  const vm = kalenderPdfVm({ eintraege: [], produktionen: [] }, { modus: 'monat', anker: '2026-11-01' });
  vm.wochen[woche][tag].eintraege = eintraege;
  return vm;
}
