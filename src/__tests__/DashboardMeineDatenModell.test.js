import { describe, expect, it } from 'vitest';
import {
  besitzHinzufuegen, datumAusEingabe, datumFuerEingabe, geaenderteFelder, hatAenderungen,
  speichernNutzlast, vorschlaege, zustandAus,
} from '../modules/creator-dashboard/dashboardMeineDatenModell.js';
import { eintragZeilen, gruppenText } from '../modules/creator/creatorAenderungsprotokoll.js';

const DATEN = {
  werte: {
    mail: 'julia@beispiel.de',
    telefonnummer: '+49 170 1234567',
    lieferadresse_strasse: 'Musterstraße',
    lieferadresse_plz: '50667',
    rechnungsadresse_abweichend: null,
    rechnungsadresse_stadt: 'Bonn',
    hat_haustier: true,
    haustier_beschreibung: 'Hund',
    instagram: 'julia',
  },
  branchen: ['b1', 'b2'],
  besitz: ['s1'],
};

const OPTIONEN = [
  { id: 's1', name: 'Balkon' },
  { id: 's2', name: 'Fahrrad' },
  { id: 's3', name: 'Thermomix', eigener: true },
];

function mit(start, aenderung) {
  return { ...start, ...aenderung, werte: { ...start.werte, ...(aenderung.werte || {}) } };
}

describe('Meine Daten: Zustand und Änderungen', () => {
  it('startet ohne Änderungen, eine fehlende Rechnungsadresse heißt „gleich“', () => {
    const start = zustandAus(DATEN);
    expect(start.werte.rechnungsadresse_abweichend).toBe(false);
    expect(hatAenderungen(start, mit(start, {}))).toBe(false);
  });

  it('zählt eine Adresse als ein Feld und schickt alle ihre Spalten mit', () => {
    const start = zustandAus(DATEN);
    const jetzt = mit(start, { werte: { lieferadresse_plz: '50668' } });
    expect(geaenderteFelder(start, jetzt)).toEqual(['lieferadresse']);
    const { werte } = speichernNutzlast(start, jetzt);
    expect(Object.keys(werte)).toEqual([
      'lieferadresse_strasse', 'lieferadresse_hausnummer', 'lieferadresse_plz', 'lieferadresse_stadt', 'lieferadresse_land',
    ]);
    expect(werte.lieferadresse_plz).toBe('50668');
  });

  it('ignoriert Eingaben in der versteckten Rechnungsadresse', () => {
    const start = zustandAus(DATEN);
    expect(hatAenderungen(start, mit(start, { werte: { rechnungsadresse_stadt: 'Köln' } }))).toBe(false);
    const abweichend = mit(start, { werte: { rechnungsadresse_abweichend: true } });
    expect(geaenderteFelder(start, abweichend)).toEqual(['rechnungsadresse']);
  });

  it('erkennt geänderte Listen unabhängig von der Reihenfolge', () => {
    const start = zustandAus(DATEN);
    expect(hatAenderungen(start, mit(start, { branchen: ['b2', 'b1'] }))).toBe(false);
    const jetzt = mit(start, { branchen: ['b1'] });
    expect(speichernNutzlast(start, jetzt)).toEqual({ werte: {}, branchen: ['b1'] });
  });

  it('nimmt neuen Besitz als eigenen Eintrag auf und nutzt vorhandene Namen', () => {
    const start = zustandAus(DATEN);
    const neu = besitzHinzufuegen(start, OPTIONEN, '  Siebträger   Maschine ');
    expect(neu.besitzNeu).toEqual(['Siebträger Maschine']);
    expect(speichernNutzlast(start, neu)).toEqual({ werte: {}, besitz: ['s1'], besitzNeu: ['Siebträger Maschine'] });
    expect(besitzHinzufuegen(start, OPTIONEN, 'fahrrad').besitz).toEqual(['s1', 's2']);
    expect(besitzHinzufuegen(neu, OPTIONEN, 'siebträger maschine')).toBe(neu);
  });

  it('schlägt nur nicht gewählte, passende Einträge vor', () => {
    expect(vorschlaege(OPTIONEN, ['s1'], 'r').map((o) => o.id)).toEqual(['s2', 's3']);
  });

  it('wandelt das Geburtsdatum zwischen TT.MM.JJJJ und ISO', () => {
    expect(datumFuerEingabe('1994-02-03')).toBe('03.02.1994');
    expect(datumAusEingabe('3.2.1994')).toBe('1994-02-03');
    expect(datumAusEingabe('')).toBeNull();
    expect(datumAusEingabe('irgendwann')).toBe('irgendwann');
  });
});

describe('Änderungsprotokoll im CRM', () => {
  it('ordnet die Felder eines Eintrags fest und beschreibt die Gruppe', () => {
    const eintrag = {
      von_name: 'Julia Lass',
      quelle: 'dashboard',
      felder: {
        besitz: { alt: [{ id: 's1', name: 'Balkon' }], neu: [{ id: 's1', name: 'Balkon' }, { id: 's2', name: 'Fahrrad' }] },
        telefon: { alt: { telefonnummer: '+49 1' }, neu: { telefonnummer: '+49 2' } },
      },
    };
    const zeilen = eintragZeilen(eintrag);
    expect(zeilen.map((z) => z.label)).toEqual(['Telefon', 'Besitz']);
    expect(zeilen[1]).toMatchObject({ alt: 'Balkon', neu: 'Balkon, Fahrrad' });
    expect(gruppenText(eintrag, zeilen.length)).toBe('Julia Lass · Creator-Dashboard · 2 Felder');
    expect(gruppenText({ von_name: 'Oliver', quelle: 'crm' }, 1)).toBe('Oliver · CRM · 1 Feld');
  });
});
