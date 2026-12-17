import { describe, it, expect } from 'vitest';
import {
  CASTING_SPALTEN, MAX_EIGENE_SPALTEN, STANDARD_SPALTEN,
  eigenenWert, eigeneSpaltenBereinigen, spaltenBereinigen,
} from '../../supabase/functions/share-view/leser/spalten.ts';
import { mailAdresse, zeileBereinigen } from '../../supabase/functions/share-view/leser/zeile.ts';
import { listeBereinigen } from '../../supabase/functions/share-view/leser/liste.ts';

const COL_A = '11111111-1111-4111-8111-111111111111';
const COL_B = '22222222-2222-4222-8222-222222222222';

const ROH_ZEILE = {
  name: 'Lisa',
  instagram: 'lisa',
  tiktok: 'lisa.tt',
  follower_instagram: 1000,
  follower_tiktok: 200,
  engagement: 2.5,
  ort: 'Berlin',
  branchen: ['Food'],
  art: ['UGC'],
  sprachen: ['Deutsch'],
  mail: 'lisa@privat.de',
  telefon: '0170 123',
  eigene: { [COL_A]: 'Top', [COL_B]: 'GEHEIM' },
};

describe('share-view Leser: Spaltenauswahl', () => {
  it('nimmt nur bekannte Standardspalten, in fester Reihenfolge', () => {
    expect(spaltenBereinigen(['ml-col-mail', 'ml-col-ig', 'ml-col-preis', 42])).toEqual(['ml-col-ig', 'ml-col-mail']);
    expect(spaltenBereinigen([])).toEqual([]);
  });

  it('kein Array heißt: die DB kennt keine Auswahl, es gilt der alte Stand', () => {
    expect(spaltenBereinigen(undefined)).toBeNull();
    expect(spaltenBereinigen({ 'ml-col-ig': true })).toBeNull();
  });

  it('Casting bleibt bei den festen Spalten, ohne Creator Art, Sprachen, Mail und Telefon', () => {
    expect(CASTING_SPALTEN).toEqual(STANDARD_SPALTEN.slice(0, 7));
    for (const s of ['ml-col-art', 'ml-col-sprachen', 'ml-col-mail', 'ml-col-telefon']) {
      expect(CASTING_SPALTEN).not.toContain(s);
    }
  });

  it('prüft eigene Spalten: UUID, Typ, Name, Anker', () => {
    const eigene = eigeneSpaltenBereinigen([
      { id: COL_A.toUpperCase(), name: '  Notiz  ', typ: 'text', anker: 'ml-col-ort' },
      { id: COL_A, name: 'doppelt', typ: 'text', anker: null },
      { id: COL_B, name: 'x'.repeat(200), typ: 'link', anker: 'ml-col-preis' },
      { id: 'nicht-uuid', name: 'x', typ: 'text' },
      { id: '33333333-3333-4333-8333-333333333333', name: 'Upload', typ: 'upload' },
      { id: '44444444-4444-4444-8444-444444444444', name: '', typ: 'number', anker: 'ml-col-bild' },
      null,
    ]);
    expect(eigene).toEqual([
      { id: COL_A, name: 'Notiz', typ: 'text', anker: 'ml-col-ort' },
      { id: COL_B, name: 'x'.repeat(80), typ: 'link', anker: null },
      { id: '44444444-4444-4444-8444-444444444444', name: 'Spalte', typ: 'number', anker: 'ml-col-bild' },
    ]);
    expect(eigeneSpaltenBereinigen('x')).toEqual([]);
  });

  it('kappt die Zahl der eigenen Spalten', () => {
    const viele = Array.from({ length: MAX_EIGENE_SPALTEN + 5 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, name: `S${i}`, typ: 'text',
    }));
    expect(eigeneSpaltenBereinigen(viele)).toHaveLength(MAX_EIGENE_SPALTEN);
  });
});

describe('share-view Leser: Werte eigener Spalten', () => {
  it('lässt Links nur als http(s) ohne Zugangsdaten durch, ohne Schema gilt https', () => {
    expect(eigenenWert('link', 'www.lisa.de/portfolio')).toBe('https://www.lisa.de/portfolio');
    expect(eigenenWert('link', 'http://lisa.de')).toBe('http://lisa.de/');
    expect(eigenenWert('link', 'javascript:alert(1)')).toBeNull();
    expect(eigenenWert('link', 'data:text/html,x')).toBeNull();
    expect(eigenenWert('link', 'https://user:pw@lisa.de')).toBeNull();
    expect(eigenenWert('link', 'mailto:a@b.de')).toBeNull();
    expect(eigenenWert('link', 'keinlink')).toBeNull();
  });

  it('prüft Datum, Haken und Zahl, Text wird gekappt, Leeres ist null', () => {
    expect(eigenenWert('date', '2027-03-09')).toBe('2027-03-09');
    expect(eigenenWert('date', '09.03.2027')).toBeNull();
    expect(eigenenWert('date', '2027-13-45')).toBeNull();
    expect(eigenenWert('boolean', 'true')).toBe('true');
    expect(eigenenWert('boolean', 'false')).toBe('false');
    expect(eigenenWert('boolean', 'ja')).toBeNull();
    expect(eigenenWert('number', '1500,5')).toBe('1500,5');
    expect(eigenenWert('number', 'viel')).toBeNull();
    expect(eigenenWert('text', 'a'.repeat(3000))).toHaveLength(2000);
    expect(eigenenWert('dropdown', 'Offen')).toBe('Offen');
    expect(eigenenWert('text', '   ')).toBeNull();
    expect(eigenenWert('text', null)).toBeNull();
  });

  it('akzeptiert nur Adressen, die als mailto-Link taugen', () => {
    expect(mailAdresse(' lisa@privat.de ')).toBe('lisa@privat.de');
    expect(mailAdresse('o\'brien@x.de')).toBe('o\'brien@x.de');
    expect(mailAdresse('a@b.de?cc=evil@x.de')).toBeNull();
    expect(mailAdresse('a@b')).toBeNull();
    expect(mailAdresse('"a"@b.de')).toBeNull();
    expect(mailAdresse('a b@c.de')).toBeNull();
    expect(mailAdresse('')).toBeNull();
  });
});

describe('share-view Leser: Zeilen folgen der Spaltenauswahl', () => {
  const auswahl = (spalten, eigene = []) => ({ spalten: new Set(spalten), eigene: new Map(eigene) });

  it('lässt Felder ausgeblendeter Spalten nie durch, auch wenn die Rohzeile sie trägt', () => {
    const zeile = zeileBereinigen(ROH_ZEILE, false, auswahl(['ml-col-ig', 'ml-col-engagement']));
    expect(zeile).toEqual({
      name: 'Lisa',
      instagram: { handle: 'lisa', url: 'https://www.instagram.com/lisa/' },
      tiktok: null,
      followerInstagram: null,
      followerTiktok: null,
      engagement: 2.5,
      ort: null,
      branchen: [],
      profilbild: null,
    });
    expect(JSON.stringify(zeile)).not.toMatch(/privat\.de|0170|Berlin|Food|UGC|Deutsch|GEHEIM/);
  });

  it('gibt Creator Art, Sprachen, Mail und Telefon nur mit sichtbarer Spalte heraus', () => {
    const zeile = zeileBereinigen(ROH_ZEILE, false, auswahl(['ml-col-art', 'ml-col-sprachen', 'ml-col-mail', 'ml-col-telefon']));
    expect(zeile).toMatchObject({ art: ['UGC'], sprachen: ['Deutsch'], mail: 'lisa@privat.de', telefon: '0170 123' });
  });

  it('ohne Auswahl gelten die festen Spalten des Castings: keine Kontaktdaten', () => {
    const zeile = zeileBereinigen(ROH_ZEILE);
    expect(zeile.ort).toBe('Berlin');
    expect(zeile).not.toHaveProperty('mail');
    expect(zeile).not.toHaveProperty('telefon');
    expect(zeile).not.toHaveProperty('art');
    expect(zeile).not.toHaveProperty('eigene');
  });

  it('nimmt von den eigenen Werten nur die der übergebenen Spalten, geprüft nach Typ', () => {
    const roh = { ...ROH_ZEILE, eigene: { [COL_A]: 'javascript:alert(1)', [COL_B]: 'GEHEIM', fremd: 'x' } };
    const zeile = zeileBereinigen(roh, false, auswahl([], [[COL_A, 'link']]));
    expect(zeile.eigene).toEqual({});
    const gut = zeileBereinigen(ROH_ZEILE, false, auswahl([], [[COL_A, 'text']]));
    expect(gut.eigene).toEqual({ [COL_A]: 'Top' });
  });

  it('wirft ungültige Mail-Adressen weg, statt sie durchzureichen', () => {
    const zeile = zeileBereinigen({ ...ROH_ZEILE, mail: 'x@y.de?bcc=z@z.de' }, false, auswahl(['ml-col-mail']));
    expect(zeile.mail).toBeNull();
  });
});

describe('share-view Leser: Masterliste mit Spaltenauswahl', () => {
  const roh = {
    titel: 'Food Q1',
    spalten: ['ml-col-ig', 'ml-col-ort', 'ml-col-mail', 'ml-col-preis'],
    eigene: [{ id: COL_A, name: 'Notiz', typ: 'text', anker: 'ml-col-ort' }],
    zeilen: [ROH_ZEILE],
    geheim: 'x',
  };

  it('übernimmt Spalten, eigene Spalten und nur deren Felder', () => {
    const liste = listeBereinigen('creator_list', roh);
    expect(liste.spalten).toEqual(['ml-col-ig', 'ml-col-ort', 'ml-col-mail']);
    expect(liste.eigene).toEqual([{ id: COL_A, name: 'Notiz', typ: 'text', anker: 'ml-col-ort' }]);
    expect(liste.zeilen[0]).toMatchObject({ ort: 'Berlin', mail: 'lisa@privat.de', eigene: { [COL_A]: 'Top' } });
    expect(liste.zeilen[0].tiktok).toBeNull();
    expect(liste.zeilen[0]).not.toHaveProperty('telefon');
    expect(liste).not.toHaveProperty('geheim');
  });

  it('ohne spalten in der Antwort bleibt alles beim Alten (keine neuen Schlüssel)', () => {
    const liste = listeBereinigen('creator_list', { titel: 'x', zeilen: [ROH_ZEILE] });
    expect(Object.keys(liste).sort()).toEqual(['art', 'beschreibung', 'titel', 'unternehmen', 'zeilen']);
    expect(liste.zeilen[0]).not.toHaveProperty('mail');
  });

  it('Casting ignoriert eine mitgeschickte Spaltenauswahl', () => {
    const liste = listeBereinigen('sourcing', { ...roh, zeilen: [ROH_ZEILE] });
    expect(liste).not.toHaveProperty('spalten');
    expect(liste).not.toHaveProperty('eigene');
    expect(liste.zeilen[0]).not.toHaveProperty('mail');
    expect(liste.zeilen[0].tiktok).not.toBeNull();
  });
});
