import { describe, it, expect } from 'vitest';
import {
  TAG_BREITE, hoeheEintrag, hoeheKarte, passende, punkte, zeilen, zeilenBedarf, zeilenHoehen
} from '../modules/kalender-pdf/kalenderPdfZeilen.js';
import { MASSE } from '../modules/kalender-pdf/kalenderPdfStil.js';
import { eintrag } from './kalenderPdfTestKit.js';

const PLATZ = (n) => MASSE.raster - MASSE.wochentage - n * MASSE.linie;
const summe = (liste) => liste.reduce((a, b) => a + b, 0);

describe('Kalender-PDF: Zeilen schätzen', () => {
  it('Tageszelle ist ein Siebtel der Seite ohne die Linien', () => {
    expect(TAG_BREITE).toBeCloseTo(38.17, 2);
  });

  it('kurzer Text eine Zeile, langer bricht um, zu langes Wort bricht überall, leer null', () => {
    expect(zeilen('Anna Müller', 28, 6.2)).toBe(1);
    expect(zeilen('Maximilian von Eschenbach', 28, 6.2, { gewicht: 600 })).toBe(2);
    expect(zeilen('Get ready with me – Herbst-Edition für den Feierabend mit der ganzen Familie', 28, 6.2, { gewicht: 600 })).toBe(4);
    expect(zeilen('A'.repeat(100), 28, 6.2)).toBe(6);
    expect(zeilen('', 28, 6.2)).toBe(0);
    expect(zeilen('  ', 28, 6.2)).toBe(0);
    expect(zeilen(null, 28, 6.2)).toBe(0);
  });

  it('breitere Spalte, weniger Zeilen; größere Schrift, mehr Zeilen; halbfett ist breiter', () => {
    const text = 'Morgenroutine mit Produkt für den ganzen Tag';
    expect(zeilen(text, 120, 7)).toBeLessThan(zeilen(text, 28, 7));
    expect(zeilen(text, 28, 12)).toBeGreaterThan(zeilen(text, 28, 6));
    expect(zeilen('m'.repeat(60), 28, 6.2, { gewicht: 600 })).toBeGreaterThanOrEqual(zeilen('m'.repeat(60), 28, 6.2));
  });

  it('breite Buchstaben brauchen mehr Platz als schmale', () => {
    expect(zeilen('WWWWWWWWWWWWWWWW', 28, 6.2)).toBe(2);
    expect(zeilen('iiiiiiiiiiiiiiii', 28, 6.2)).toBe(1);
  });

  it('bricht nach dem Bindestrich um, nicht am geschützten Leerraum vor dem Punkt', () => {
    // „Eschenbach-“ passt noch hinter „Maximilian“, „Rothenburg“ muss in die nächste Zeile
    expect(zeilen('Maximilian Eschenbach-Rothenburg', 28, 6.2)).toBe(2);
    expect(zeilen('Eschenbach-Rothenburg-Lindenau-Hohenstein', 28, 6.2)).toBe(2);
    expect(zeilen(punkte('Kurz · Kurz · Kurz · Kurz · Kurz · Kurz · Kurz'), 28, 6.2)).toBe(2);
  });

  it('gemischte Gewichte in einer Zeile', () => {
    const teile = [['Food', 600], ['\u00a0· Reel Video', 400]];
    expect(zeilen(teile, 28, 6.2)).toBe(1);
    expect(zeilen(teile, 12, 6.2)).toBe(2);
  });

  it('der Trenner klebt am Wort davor', () => {
    expect(punkte('Reel · UGC · Video 1')).toBe('Reel\u00a0· UGC\u00a0· Video 1');
  });

  it('ein langer Name macht den Eintrag höher, die Karte nie niedriger als das Poster', () => {
    const lang = { creator: 'Maximilian von Eschenbach-Rothenburg', titel: 'Get ready with me – Herbst-Edition für den Feierabend', format: 'Reel · TikTok · UGC · Video 12' };
    expect(hoeheEintrag(eintrag(1, lang), {})).toBeGreaterThan(hoeheEintrag(eintrag(1), {}));
    expect(hoeheEintrag(eintrag(1), { mitProduktion: true })).toBeGreaterThanOrEqual(hoeheEintrag(eintrag(1), {}));
    expect(hoeheKarte(eintrag(1))).toBe(MASSE.karte);
    expect(hoeheKarte(eintrag(1, lang))).toBeGreaterThan(MASSE.karte);
  });
});

describe('Kalender-PDF: Platz verteilen', () => {
  it('passende: so viele Einträge wie in die freie Höhe gehen, in Reihenfolge', () => {
    const liste = Array.from({ length: 10 }, (_, i) => ({ h: 5 + i }));
    expect(passende(liste, e => e.h, 40, 1)).toBe(5);
    expect(passende(liste, e => e.h, 1000, 1)).toBe(10);
    expect(passende(liste, e => e.h, 5, 1)).toBe(0);
    expect(passende([], e => e.h, 100, 1)).toBe(0);
  });

  it('reicht der Platz, bekommt jede Woche ihren Bedarf plus gleichen Anteil des Rests', () => {
    const hoehen = zeilenHoehen([10, 15, 20, 10, 10, 10]);
    expect(summe(hoehen)).toBeCloseTo(PLATZ(6), 1);
    expect(hoehen[2] - hoehen[0]).toBeCloseTo(10, 1);
    expect(hoehen[1] - hoehen[0]).toBeCloseTo(5, 1);
  });

  it('ohne füllen bekommt jede Woche nur ihren Bedarf, leere mindestens zeileMin', () => {
    expect(zeilenHoehen([20, 5.8, 31.5], { fuellen: false })).toEqual([20, MASSE.zeileMin, 31.5]);
  });

  it('leere Wochen bleiben mindestens so hoch wie zeileMin, eine einzelne Woche bekommt alles', () => {
    expect(zeilenHoehen([5.8, 5.8, 5.8, 5.8, 5.8])[0]).toBeGreaterThanOrEqual(MASSE.zeileMin);
    expect(zeilenHoehen([5.8])[0]).toBeCloseTo(PLATZ(1), 1);
    expect(zeilenHoehen([])).toEqual([]);
  });

  it('Bedarf einer Woche: Kopf, Padding und der vollste Tag', () => {
    const woche = [{ eintraege: [] }, { eintraege: [eintrag(1), eintrag(2)] }, { eintraege: [eintrag(3)] }];
    const h = () => 10;
    expect(zeilenBedarf(woche, h, 1)).toBeCloseTo(MASSE.tagKopf + 2 * MASSE.tagPad + 22, 5);
    expect(zeilenBedarf([{ eintraege: [] }], h, 1)).toBeCloseTo(MASSE.tagKopf + 2 * MASSE.tagPad, 5);
  });
});
