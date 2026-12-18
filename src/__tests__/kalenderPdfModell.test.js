import { describe, it, expect } from 'vitest';
import { kalenderModell } from '../modules/kampagne/kampagneKalenderModell.js';
import {
  imZeitraum, kalenderPdfVm, kampagnenZeitraum, startAnker, verschiebeAnker, zeitraumTitel
} from '../modules/kalender-pdf/kalenderPdfModell.js';
import { LEA_BILD, PRODUKTIONEN, ROWS, ids } from './kampagneKalenderTestKit.js';

const modell = () => kalenderModell(ROWS, { produktionen: PRODUKTIONEN });
const tag = (vm, iso) => vm.wochen.flat().find(t => t.iso === iso);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('Kalender-PDF: View-Model', () => {
  it('Monat: Wochen ab Montag mit Füll-Tagen, Videos an ihrem Tag nach Creator sortiert', () => {
    const vm = kalenderPdfVm(modell(), { modus: 'monat', anker: '2026-11-20' });
    expect(vm.zeitraum).toBe('November 2026');
    expect(vm.wochen).toHaveLength(6);
    expect(vm.wochen[0][0]).toMatchObject({ iso: '2026-10-26', imZeitraum: false, eintraege: [] });
    expect(ids(tag(vm, '2026-11-05').eintraege)).toEqual(['v1', 'v2', 'v3']);
    expect(tag(vm, '2026-11-05').eintraege[0]).toMatchObject({
      creator: 'Lea', initial: 'L', bild: LEA_BILD, titel: 'Herbst-Look', format: 'Reel · UGC',
      produktion: 'Telekom Herbst', farbe: 0
    });
    expect(tag(vm, '2026-11-05').eintraege[1]).toMatchObject({ creator: 'Lea', bild: LEA_BILD, format: 'TikTok' });
    expect(tag(vm, '2026-11-05').eintraege[2]).toMatchObject({ creator: 'Max', bild: null, format: 'Unboxing' });
    expect(tag(vm, '2026-11-12').eintraege[0].farbe).toBe(1);
    expect(vm.zaehler).toBe('4 Videos');
    expect(vm.wochentage).toEqual(['MO', 'DI', 'MI', 'DO', 'FR', 'SA', 'SO']);
  });

  it('übernimmt die Profil-URL, ohne Account bleibt sie leer', () => {
    const rows = ROWS.map(r => (r.id === 'v1'
      ? { ...r, kooperation: { ...r.kooperation, creator: { ...r.kooperation.creator, instagram: 'lea.berg' } } }
      : r));
    const vm = kalenderPdfVm(kalenderModell(rows, { produktionen: PRODUKTIONEN }), { modus: 'monat', anker: '2026-11-20' });
    const tagEintraege = tag(vm, '2026-11-05').eintraege;
    expect(tagEintraege[0]).toMatchObject({ creator: 'Lea', instagramUrl: 'https://www.instagram.com/lea.berg/' });
    expect(tagEintraege[2].instagramUrl).toBe('');
  });

  it('Legende: nur Produktionen mit Videos im Zeitraum, mit deren Anzahl', () => {
    const vm = kalenderPdfVm(modell(), { anker: '2026-11-01' });
    expect(vm.produktionen.map(p => [p.kurz, p.anzahl, p.farbe])).toEqual([['Telekom Herbst', 3, 0], ['AOC Winter', 1, 1]]);
  });

  it('Woche: sieben Tage, Karten oder kompakt; im Monat immer kompakt', () => {
    const woche = kalenderPdfVm(modell(), { modus: 'woche', anker: '2026-11-12' });
    expect(woche.wochen).toHaveLength(1);
    expect(woche.wochen[0].map(t => t.iso)).toEqual(['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15']);
    expect(woche.dichte).toBe('karten');
    expect(woche.zeitraum).toMatch(/9\. Nov\. – 15\. Nov\. 2026/);
    expect(kalenderPdfVm(modell(), { modus: 'woche', dichte: 'kompakt' }).dichte).toBe('kompakt');
    expect(kalenderPdfVm(modell(), { modus: 'monat', dichte: 'karten' }).dichte).toBe('kompakt');
    expect(kalenderPdfVm(modell(), { modus: 'quatsch' }).modus).toBe('monat');
  });

  it('Suche und ausgeblendete Produktionen wirken wie im Kalender', () => {
    const ohneP1 = kalenderPdfVm(modell(), { anker: '2026-11-01', ausgeblendet: new Set(['p1']) });
    expect(ohneP1.wochen.flat().flatMap(t => ids(t.eintraege))).toEqual(['v5']);
    expect(ids(imZeitraum(modell(), { anker: '2026-11-01', suche: 'anna' }))).toEqual(['v5']);
  });

  it('leerer Zeitraum, Poster je Video, Kunde und Titel', () => {
    const leer = kalenderPdfVm(modell(), { anker: '2027-01-15' });
    expect(leer.zaehler).toBe('Keine Videos in diesem Zeitraum');
    expect(leer.titel).toBe('Kalender');
    const vm = kalenderPdfVm(modell(), {
      modus: 'woche', anker: '2026-11-05', titel: 'Herbst', kunde: { name: 'Telekom' }, posterUrls: new Map([['v1', 'https://x/p.jpg']])
    });
    expect(vm.kunde).toEqual({ name: 'Telekom', logoUrl: null });
    expect(tag(vm, '2026-11-05').eintraege.map(e => e.posterUrl)).toEqual(['https://x/p.jpg', null, null]);
  });

  it('Startzeitraum: der laufende mit Videos, sonst der nächste, sonst der letzte geplante', () => {
    expect(iso(startAnker(modell(), 'monat', new Date(2026, 10, 20)))).toBe('2026-11-20');
    expect(iso(startAnker(modell(), 'monat', new Date(2026, 9, 1)))).toBe('2026-11-05');
    expect(iso(startAnker(modell(), 'monat', new Date(2026, 11, 8)))).toBe('2026-11-12');
    expect(iso(startAnker(modell(), 'woche', new Date(2026, 10, 7)))).toBe('2026-11-07');
    expect(iso(startAnker(modell(), 'woche', new Date(2026, 10, 17)))).toBe('2026-11-12');
  });

  it('Zeitraum: ganze Monate am Stück, Videos nur aus [von, bis], Monat je Tag', () => {
    const rows = ROWS.map(r => (r.id === 'v5' ? { ...r, posting_datum: '2026-12-03' } : r));
    const m = kalenderModell(rows, { produktionen: PRODUKTIONEN });
    const vm = kalenderPdfVm(m, { modus: 'zeitraum', von: '2026-11-10', bis: '2026-12-03', dichte: 'karten' });
    expect(vm).toMatchObject({ modus: 'zeitraum', dichte: 'kompakt', zeitraum: '10.11.2026 bis 03.12.2026', zaehler: '1 Video' });
    expect(vm.wochen[0][0]).toMatchObject({ iso: '2026-10-26', monat: '', imZeitraum: false });
    expect(vm.wochen.at(-1)[6].iso).toBe('2027-01-03');
    expect(tag(vm, '2026-11-05')).toMatchObject({ monat: 'November 2026', imZeitraum: false, eintraege: [] });
    expect(tag(vm, '2026-12-01')).toMatchObject({ monat: 'Dezember 2026', ersterTag: true, imZeitraum: true });
    expect(ids(tag(vm, '2026-12-03').eintraege)).toEqual(['v5']);
    expect(tag(vm, '2026-12-31')).toMatchObject({ monat: 'Dezember 2026', imZeitraum: false });
    expect(tag(vm, '2027-01-01').monat).toBe('');
    expect(ids(imZeitraum(m, { modus: 'zeitraum', von: '2026-11-01', bis: '2026-11-30' }))).toEqual(['v1', 'v2', 'v3']);
  });

  it('Zeitraum: ungültig fällt auf den Monat zurück, die Spanne der Kampagne folgt Suche und Chips', () => {
    expect(kalenderPdfVm(modell(), { modus: 'zeitraum', von: '2026-12-01', bis: '2026-11-01', anker: '2026-11-20' }).modus).toBe('monat');
    expect(kampagnenZeitraum(modell())).toEqual({ von: '2026-11-05', bis: '2026-11-12' });
    expect(kampagnenZeitraum(modell(), { ausgeblendet: new Set(['p2']) })).toEqual({ von: '2026-11-05', bis: '2026-11-05' });
    expect(kampagnenZeitraum(modell(), { suche: 'niemand' })).toBeNull();
    expect(zeitraumTitel('monat', '2026-11-20', { von: '2026-11-01', bis: '2026-11-30' })).toBe('November 2026');
  });

  it('Zurück und Weiter springen um einen Monat bzw. eine Woche', () => {
    expect(iso(verschiebeAnker('2026-11-20', 'monat', 1))).toBe('2026-12-01');
    expect(iso(verschiebeAnker('2026-01-31', 'monat', -1))).toBe('2025-12-01');
    expect(iso(verschiebeAnker('2026-11-12', 'woche', 1))).toBe('2026-11-16');
    expect(iso(verschiebeAnker('2026-11-12', 'woche', -1))).toBe('2026-11-02');
  });
});
