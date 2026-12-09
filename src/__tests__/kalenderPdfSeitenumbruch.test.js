import { describe, it, expect } from 'vitest';
import { VERSCHNITT_MAX, seitenAus } from '../modules/kalender-pdf/kalenderPdfSeiten.js';
import { MASSE } from '../modules/kalender-pdf/kalenderPdfStil.js';

const SEITE = MASSE.raster - MASSE.wochentage;
const KOPF = MASSE.tagKopf + 2 * MASSE.tagPad;
const masse = { hoehe: e => e.h, gap: 1 };

const liste = (n, hoehe = 10, von = 0) => Array.from({ length: n }, (_, i) => ({ id: von + i, h: hoehe }));
/** Woche mit `n[i]` Einträgen am Tag i (fehlende Tage leer), jeder Eintrag 10 mm plus 1 mm Abstand. */
const woche = (n = [], hoehe = 10) => Array.from({ length: 7 }, (_, i) => ({ iso: `t${i}`, eintraege: liste(n[i] || 0, hoehe) }));
const summe = (seite) => seite.hoehen.reduce((a, z) => a + z + MASSE.linie, 0);
const eintraegeVon = (seiten) => seiten.flatMap(s => s.zeilen.flatMap(z => z.tage.flatMap(t => t.eintraege)));
const zeilenVon = (seiten) => seiten.flatMap(s => s.zeilen);

describe('Kalender-PDF: Seitenumbruch', () => {
  it('passt der Monat auf eine Seite, füllt er sie, die volle Woche ist am höchsten', () => {
    const seiten = seitenAus([woche(), woche([0, 4]), woche(), woche(), woche([1])], masse);
    expect(seiten).toHaveLength(1);
    expect(summe(seiten[0])).toBeCloseTo(SEITE, 0);
    expect(seiten[0].hoehen[1]).toBe(Math.max(...seiten[0].hoehen));
    expect(seiten[0].hoehen[1] - seiten[0].hoehen[0]).toBeCloseTo(KOPF + 44 - MASSE.zeileMin, 1);
  });

  it('passt eine Woche nicht mehr, beginnt sie unten und läuft auf der nächsten Seite als Fortsetzung weiter', () => {
    const seiten = seitenAus([woche([6]), woche([0, 12])], masse);
    expect(seiten).toHaveLength(2);
    expect(seiten[0].zeilen).toHaveLength(2);
    expect(summe(seiten[0])).toBeCloseTo(SEITE, 0);
    const [vorne, hinten] = [seiten[0].zeilen[1], seiten[1].zeilen[0]];
    expect(vorne.tage[1].fortsetzung).toBe(false);
    expect(hinten.tage[1].fortsetzung).toBe(true);
    expect([...vorne.tage[1].eintraege, ...hinten.tage[1].eintraege].map(e => e.id)).toEqual(liste(12).map(e => e.id));
    expect(hinten.tage.map(t => t.tag.iso)).toEqual(woche().map(t => t.iso));
  });

  it('ist unten nur noch wenig frei, kommt die ganze Woche auf die nächste Seite', () => {
    const seiten = seitenAus([woche([10]), woche([3])], masse);
    expect(SEITE - (KOPF + 110 + MASSE.linie)).toBeLessThan(VERSCHNITT_MAX);
    expect(seiten).toHaveLength(2);
    expect(zeilenVon(seiten).every(z => z.tage.every(t => !t.fortsetzung))).toBe(true);
    expect(seiten[1].zeilen[0].tage[0].eintraege).toHaveLength(3);
  });

  it('die letzte von mehreren Seiten bleibt so hoch wie ihr Inhalt, die anderen füllen die Seite', () => {
    const seiten = seitenAus([woche([10]), woche([3])], masse);
    expect(summe(seiten[0])).toBeCloseTo(SEITE, 0);
    expect(seiten[1].hoehen).toEqual([Math.floor((KOPF + 33) * 100) / 100]);
  });

  it('volle Wochen hintereinander: jede Seite randvoll, kein Eintrag fehlt oder steht doppelt', () => {
    const seiten = seitenAus([woche([6]), woche([6]), woche([6]), woche([1])], masse);
    seiten.forEach(s => expect(summe(s)).toBeLessThanOrEqual(SEITE + 1e-6));
    const belegt = (s) => s.zeilen.reduce((a, z) => a + z.bedarf + MASSE.linie, 0);
    seiten.slice(0, -1).forEach(s => expect(belegt(s)).toBeGreaterThan(SEITE - VERSCHNITT_MAX));
    expect(eintraegeVon(seiten)).toHaveLength(19);
  });

  it('eine Woche höher als mehrere Seiten läuft über alle weiter, kein Eintrag geht verloren', () => {
    const seiten = seitenAus([woche([2, 30, 0, 14])], masse);
    const zeilen = zeilenVon(seiten);
    expect(seiten.length).toBeGreaterThan(2);
    expect(zeilen.map(z => z.tage[1].fortsetzung)).toEqual(zeilen.map((_, i) => i > 0));
    expect(zeilen.flatMap(z => z.tage[1].eintraege).map(e => e.id)).toEqual(liste(30).map(e => e.id));
    expect(eintraegeVon(seiten)).toHaveLength(46);
    seiten.forEach(s => expect(summe(s)).toBeLessThanOrEqual(SEITE + 1e-6));
  });

  it('ein Eintrag höher als die Seite steht trotzdem drin, ohne Endlosschleife', () => {
    const seiten = seitenAus([woche([1], 500)], masse);
    expect(seiten).toHaveLength(1);
    expect(eintraegeVon(seiten)).toHaveLength(1);
  });

  it('ohne Wochen eine leere Seite', () => {
    expect(seitenAus([], masse)).toEqual([{ zeilen: [], hoehen: [] }]);
  });
});
