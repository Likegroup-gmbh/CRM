import { describe, expect, it } from 'vitest';
import { FEHLER, datumGueltig, handleNormalisieren, stammdatenPruefen } from '../../supabase/functions/_shared/stammdaten/pruefen.ts';
import { feldAnzeige } from '../../supabase/functions/_shared/stammdaten/felder.ts';

const HEUTE = new Date('2026-12-21T12:00:00Z');

describe('stammdatenPruefen', () => {
  it('prüft und speichert nur übergebene Spalten, leerer Text wird leer', () => {
    const { werte, fehler } = stammdatenPruefen({ telefonnummer: '  +49 170 1234567 ', lieferadresse_stadt: '  ' }, HEUTE);
    expect(fehler).toEqual({});
    expect(werte).toEqual({ telefonnummer: '+49 170 1234567', lieferadresse_stadt: null });
  });

  it('verlangt eine gültige E-Mail, auch wenn sie geleert wurde', () => {
    expect(stammdatenPruefen({ mail: 'julia@' }, HEUTE).fehler).toEqual({ mail: FEHLER.mail });
    expect(stammdatenPruefen({ mail: '' }, HEUTE).fehler).toEqual({ mail: FEHLER.mail });
    expect(stammdatenPruefen({ mail: 'julia@beispiel.de' }, HEUTE).fehler).toEqual({});
  });

  it('markiert Telefon, PLZ, Datum und Handles einzeln', () => {
    const { fehler } = stammdatenPruefen({
      telefonnummer: '12ab',
      lieferadresse_plz: '1',
      geburtsdatum: '2030-01-01',
      instagram: 'mit leerzeichen',
    }, HEUTE);
    expect(Object.keys(fehler).sort()).toEqual(['geburtsdatum', 'instagram', 'lieferadresse_plz', 'telefonnummer']);
  });

  it('leert die Beschreibung, wenn Kinder oder Haustier nicht Ja ist', () => {
    const { werte } = stammdatenPruefen({ hat_kinder: false, kinder_beschreibung: '3 und 5', hat_haustier: true, haustier_beschreibung: 'Hund' }, HEUTE);
    expect(werte.kinder_beschreibung).toBeNull();
    expect(werte.haustier_beschreibung).toBe('Hund');
  });

  it('schickt bei gleicher Rechnungsadresse nur den Schalter mit, ohne Fehler der versteckten Felder', () => {
    const { werte, fehler } = stammdatenPruefen({ rechnungsadresse_abweichend: false, rechnungsadresse_plz: 'x', rechnungsadresse_stadt: 'Köln' }, HEUTE);
    expect(werte).toEqual({ rechnungsadresse_abweichend: false });
    expect(fehler).toEqual({});
  });

  it('ignoriert Spalten, die nicht zu den Stammdaten gehören', () => {
    expect(stammdatenPruefen({ vorname: 'X', rolle: 'admin' }, HEUTE).werte).toEqual({});
  });
});

describe('handleNormalisieren und datumGueltig', () => {
  it('macht aus @, Profil-Links und Resten den reinen Namen', () => {
    expect(handleNormalisieren('@sport.doc.frizzi')).toBe('sport.doc.frizzi');
    expect(handleNormalisieren('https://www.instagram.com/julia_lass/?hl=de')).toBe('julia_lass');
    expect(handleNormalisieren('tiktok.com/@julia')).toBe('julia');
    expect(handleNormalisieren('  ')).toBeNull();
  });

  it('kennt echte Kalendertage zwischen 1900 und heute', () => {
    expect(datumGueltig('1994-02-28', HEUTE)).toBe(true);
    expect(datumGueltig('1994-02-30', HEUTE)).toBe(false);
    expect(datumGueltig('1899-12-31', HEUTE)).toBe(false);
    expect(datumGueltig('31.12.1990', HEUTE)).toBe(false);
  });
});

describe('feldAnzeige im Änderungsprotokoll', () => {
  it('zeigt Adressen in einer Zeile, das Land nur außerhalb Deutschlands', () => {
    const w = { lieferadresse_strasse: 'Musterstraße', lieferadresse_hausnummer: '12', lieferadresse_plz: '50667', lieferadresse_stadt: 'Köln', lieferadresse_land: 'Deutschland' };
    expect(feldAnzeige('lieferadresse', w)).toBe('Musterstraße 12, 50667 Köln');
    expect(feldAnzeige('lieferadresse', { ...w, lieferadresse_land: 'Österreich' })).toBe('Musterstraße 12, 50667 Köln, Österreich');
  });

  it('zeigt die Rechnungsadresse als „Gleich wie Lieferadresse“, solange sie nicht abweicht', () => {
    expect(feldAnzeige('rechnungsadresse', { rechnungsadresse_abweichend: false, rechnungsadresse_stadt: 'Bonn' })).toBe('Gleich wie Lieferadresse');
  });

  it('zeigt Ja/Nein mit Beschreibung, Listen, Datum und Handles', () => {
    expect(feldAnzeige('haustier', { hat_haustier: true, haustier_beschreibung: 'Hund (Labrador, 4 Jahre)' })).toBe('Ja · Hund (Labrador, 4 Jahre)');
    expect(feldAnzeige('kinder', { hat_kinder: false, kinder_beschreibung: null })).toBe('Nein');
    expect(feldAnzeige('kinder', { hat_kinder: null })).toBe('—');
    expect(feldAnzeige('besitz', [{ id: '1', name: 'Balkon' }, { id: '2', name: 'Fahrrad' }])).toBe('Balkon, Fahrrad');
    expect(feldAnzeige('besitz', [])).toBe('—');
    expect(feldAnzeige('geburtsdatum', { geburtsdatum: '1994-02-03' })).toBe('03.02.1994');
    expect(feldAnzeige('instagram', { instagram: 'julia' })).toBe('@julia');
  });
});
