import { describe, it, expect, vi } from 'vitest';
import { OHNE_PRODUKTION, PRODUKTION_FARBEN, formatText, formatTexte, formatVon, kalenderModell, kurzNamen, sichtbar, zaehlerText } from '../modules/kampagne/kampagneKalenderModell.js';
import { kalenderAusUrl, kalenderInUrl } from '../modules/kampagne/kampagneKalender.js';
import { PRODUKTIONEN, ROWS, ids } from './kampagneKalenderTestKit.js';

vi.mock('../core/icons/IconSystem.js', () => ({ icon: () => '<svg></svg>' }));

const modell = () => kalenderModell(ROWS, { produktionen: PRODUKTIONEN, dateien: new Map([['v1', { id: 'a1' }]]) });

describe('Kampagnen-Kalender: Modell', () => {
  it('färbt nach Reihenfolge der Produktionen und zählt nur vorhandene', () => {
    const { produktionen } = modell();
    expect(produktionen.map(p => [p.id, p.anzahl])).toEqual([['p1', 4], ['p2', 1], [null, 1]]);
    expect(produktionen[0].farbe).toBe(PRODUKTION_FARBEN[0]);
    expect(produktionen[1].farbe).toBe(PRODUKTION_FARBEN[1]);
    expect(produktionen[2].name).toBe(OHNE_PRODUKTION);
  });

  it('gewählte Farben überschreiben die Reihenfolge, ungültige fallen zurück', () => {
    const { produktionen } = kalenderModell(ROWS, { produktionen: PRODUKTIONEN, farben: { p1: 5, p2: 99 } });
    expect(produktionen[0].farbe).toBe(PRODUKTION_FARBEN[5]);
    expect(produktionen[1].farbe).toBe(PRODUKTION_FARBEN[1]);
  });

  it('die an der Produktion gespeicherte Farbe gilt, die der Sitzung schlägt sie, null heißt automatisch', () => {
    const gespeichert = PRODUKTIONEN.map(p => (p.id === 'p1' ? { ...p, farbe: 4 } : p));
    const farbe = (farben) => kalenderModell(ROWS, { produktionen: gespeichert, farben }).produktionen[0].farbe;
    expect(farbe(null)).toBe(PRODUKTION_FARBEN[4]);
    expect(farbe({ p1: 6 })).toBe(PRODUKTION_FARBEN[6]);
    expect(farbe({ p1: null })).toBe(PRODUKTION_FARBEN[0]);
    expect(farbe({ p2: 3 })).toBe(PRODUKTION_FARBEN[4]);
  });

  it('hängt Produktion, Format und Posterdatei an', () => {
    const v1 = modell().eintraege.find(e => e.id === 'v1');
    expect(v1.produktion.name).toBe('Telekom Herbst');
    expect(v1.format).toEqual({ label: 'Reel', icon: 'instagram' });
    expect(v1.datei).toEqual({ id: 'a1' });
  });

  it('kürzt den gemeinsamen Anfang der Produktionsnamen an einer Wortgrenze', () => {
    expect(kurzNamen(['Ninja Q4 Total Budget - Crispi', 'Ninja Q4 Total Budget- Slushi', 'Ninja Q4 Total Budget – PizzaOfen']))
      .toEqual(['Crispi', 'Slushi', 'PizzaOfen']);
    expect(kurzNamen(['Telekom Herbst', 'Telekom Hochzeit'])).toEqual(['Herbst', 'Hochzeit']);
    expect(kurzNamen(['Telekom', 'Telekom Winter'])).toEqual(['Telekom', 'Telekom Winter']);
    expect(kurzNamen(['Ninja Q4'])).toEqual(['Ninja Q4']);
    const p = kalenderModell(ROWS, { produktionen: [{ id: 'p1', name: 'AOC - Herbst' }, { id: 'p2', name: 'AOC - Winter' }] }).produktionen;
    expect(p.map(x => [x.name, x.kurz])).toEqual([['AOC - Herbst', 'Herbst'], ['AOC - Winter', 'Winter'], [OHNE_PRODUKTION, OHNE_PRODUKTION]]);
  });

  it('Format fürs Icon: erste Plattform, sonst erstes Format, sonst Content-Art', () => {
    expect(formatVon(['TikTok', 'Instagram Reel'])).toEqual({ label: 'TikTok', icon: 'tiktok' });
    expect(formatVon(['UGC', 'TikTok'])).toEqual({ label: 'TikTok', icon: 'tiktok' });
    expect(formatVon(['UGC'])).toEqual({ label: 'UGC', icon: null });
    expect(formatVon([], 'Unboxing')).toEqual({ label: 'Unboxing', icon: null });
    expect(formatVon(['Pinterest'])).toEqual({ label: 'Pinterest', icon: null });
    expect(formatVon(null, null)).toBeNull();
  });

  it('Etikett nennt alle Formate: erst die Plattformen kurz, dann der Typ, sonst Content-Art', () => {
    expect(formatTexte(['UGC', 'Instagram Reel'])).toEqual(['Reel', 'UGC']);
    expect(formatTexte(['Instagram Story', 'TikTok', 'Influencer', 'Partnership Ad', 'TikTok'])).toEqual(['Story', 'TikTok', 'Influencer', 'Partnership Ad']);
    expect(formatTexte([], 'Unboxing')).toEqual(['Unboxing']);
    expect(formatTexte(null, null)).toEqual([]);
    const v1 = modell().eintraege.find(e => e.id === 'v1');
    expect(v1.formate).toEqual(['Reel', 'UGC']);
    expect(formatText(v1)).toBe('Reel · UGC · Video 1');
    expect(formatText({ formate: [], label: 'Video 2' })).toBe('Video 2');
  });

  it('trennt geplant (nach Datum, dann Creator) und ohne Datum', () => {
    const { geplant, ohneDatum } = sichtbar(modell());
    expect(ids(geplant)).toEqual(['v1', 'v2', 'v3', 'v5']);
    expect(ids(ohneDatum)).toEqual(['v4', 'v6']);
  });

  it('blendet Produktionen aus und sucht im Produktionsnamen', () => {
    expect(ids(sichtbar(modell(), { ausgeblendet: new Set(['p1', null]) }).geplant)).toEqual(['v5']);
    const treffer = sichtbar(modell(), { suche: 'aoc' });
    expect(ids(treffer.geplant)).toEqual(['v5']);
    expect(treffer.ohneDatum).toEqual([]);
  });

  it('Zähler', () => {
    expect(zaehlerText(sichtbar(modell()))).toBe('6 Videos · 4 geplant · 2 ohne Datum');
    expect(zaehlerText({ geplant: [{}], ohneDatum: [] })).toBe('1 Video · 1 geplant · 0 ohne Datum');
  });
});

describe('Kampagnen-Kalender: URL', () => {
  it('liest Modus, Datum und Dichte, Unsinn fällt auf den Standard', () => {
    expect(kalenderAusUrl('?sicht=kalender&modus=woche&datum=2026-11-01&dichte=kompakt'))
      .toEqual({ modus: 'woche', datum: '2026-11-01', dichte: 'kompakt' });
    expect(kalenderAusUrl('?modus=x&datum=11.2026&dichte=gross')).toEqual({ modus: 'monat', datum: null, dichte: 'karten' });
  });

  it('schreibt nur Abweichungen vom Standard und lässt andere Parameter stehen', () => {
    expect(kalenderInUrl('?sicht=kalender', { modus: 'monat', datum: null, dichte: 'karten' })).toBe('?sicht=kalender');
    expect(kalenderInUrl('?sicht=kalender', { modus: 'woche', datum: '2026-11-01', dichte: 'kompakt' }))
      .toBe('?sicht=kalender&modus=woche&datum=2026-11-01&dichte=kompakt');
    expect(kalenderInUrl('?sicht=kalender&modus=woche&datum=2026-11-01', null)).toBe('?sicht=kalender');
  });
});
