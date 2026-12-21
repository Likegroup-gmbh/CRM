// Creator-Dashboard · Rechnungen: Anzeige nach dem Lesen, gleich gerechnet wie Netlify.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import {
  abgleich, angabenZeilen, betragLesen, faelligAm, faelligkeit, leseHinweis, pruefePdf, vollstaendig
} from '../modules/creator-dashboard/dashboardRechnungenModell.js';

const require = createRequire(import.meta.url);
const regeln = require('../../netlify/functions/_shared/dashboard/rechnungRegeln.js');

const erwartet = { brand: 'Ernsting\'s family', po: 'PO-Ernstings Family-2026-3-528', verguetungNetto: 800 };
const werte = {
  rechnungsnummer: 'RE-2026-015', rechnungsdatum: '2026-12-08', nettobetrag: 800, ust_prozent: 0,
  zusatzkosten: 0, skonto: false, po_nummer: 'PO-Ernstings Family-2026-3-528'
};

describe('gleich gerechnet wie Netlify', () => {
  const daten = ['2026-12-08', '2026-12-11', '2026-12-31', '2027-02-26', '2028-02-28'];
  for (const datum of daten) {
    for (const opts of [{ tage: 30, skonto: false }, { tage: 60, skonto: false }, { tage: 30, skonto: true }, { tage: null, skonto: false }]) {
      it(`faelligAm ${datum} ${JSON.stringify(opts)}`, () => {
        expect(faelligAm(datum, opts)).toBe(regeln.faelligAm(datum, opts));
      });
    }
  }

  it('abgleich', () => {
    const faelle = [
      [werte, { marke_genannt: true }, erwartet],
      [{ ...werte, nettobetrag: 400, po_nummer: null }, { marke_genannt: false }, erwartet],
      [{ ...werte, po_nummer: 'PO-1' }, null, erwartet],
      [werte, null, {}],
    ];
    for (const [w, g, e] of faelle) expect(abgleich(w, g, e)).toEqual(regeln.abgleich(w, g, e));
  });
});

describe('angabenZeilen', () => {
  it('zeigt wie Paper: Vergütung passt, PO stimmt, Brand fehlt mit Neue PDF', () => {
    const zeilen = angabenZeilen(werte, { ...werte, marke_genannt: false }, erwartet);
    expect(zeilen.map((z) => z.label)).toEqual([
      'Rechnungsnummer', 'Rechnungsdatum', 'Nettobetrag', 'Umsatzsteuer', 'PO-Nummer', 'Brand', 'Zusatzkosten und Skonto'
    ]);
    const nach = Object.fromEntries(zeilen.map((z) => [z.key, z]));
    expect(nach.nettobetrag).toMatchObject({ wert: '800,00 €', hinweis: 'Passt zur Vergütung im Vertrag', aktion: 'korrigieren' });
    expect(nach.ust_prozent.wert).toBe('Keine, Hinweis nach § 19 UStG');
    expect(nach.po_nummer).toMatchObject({ hinweis: 'Stimmt mit dem Vertrag überein', aktion: null, ton: 'ok' });
    expect(nach.marke).toMatchObject({ wert: 'Nicht gefunden', aktion: 'neue_pdf', ton: 'warnung' });
    expect(nach.zusatz.wert).toBe('Keine');
    expect(leseHinweis(zeilen, false)).toBe('Liky hat 7 Angaben gelesen, eine fehlt. Prüf kurz und korrigier nur, was nicht stimmt.');
  });

  it('ohne Brand und PO im Vertrag gibt es keine Zeilen dafür', () => {
    const zeilen = angabenZeilen({ ...werte, po_nummer: null }, werte, {});
    expect(zeilen.map((z) => z.key)).toEqual(['rechnungsnummer', 'rechnungsdatum', 'nettobetrag', 'ust_prozent', 'zusatz']);
    expect(leseHinweis(zeilen, false)).toBeNull();
  });

  it('was Liky nicht gelesen hat, ist gelb und korrigierbar', () => {
    const leer = { rechnungsnummer: null, rechnungsdatum: null, nettobetrag: null, ust_prozent: null, zusatzkosten: 0, skonto: false, po_nummer: null };
    const zeilen = angabenZeilen(leer, null, {});
    expect(zeilen.filter((z) => z.ton === 'warnung').map((z) => z.key)).toEqual(['rechnungsnummer', 'rechnungsdatum', 'nettobetrag', 'ust_prozent']);
    expect(zeilen[0]).toMatchObject({ wert: 'Nicht gelesen', aktion: 'korrigieren' });
    expect(vollstaendig(leer)).toBe(false);
    expect(vollstaendig(werte)).toBe(true);
  });
});

describe('Eingaben', () => {
  it('liest deutsche Beträge', () => {
    expect(betragLesen('1.234,50 €')).toBe(1234.5);
    expect(betragLesen('800')).toBe(800);
    expect(betragLesen('abc')).toBeNull();
    expect(betragLesen('')).toBeNull();
  });

  it('prüft das PDF vor dem Hochladen', () => {
    expect(pruefePdf({ name: 'rechnung.pdf', size: 1000 })).toBeNull();
    expect(pruefePdf({ name: 'rechnung.jpg', size: 1000 })).toMatch(/PDF/);
    expect(pruefePdf({ name: 'rechnung.pdf', size: 11 * 1024 * 1024 })).toMatch(/10 MB/);
  });

  it('Fälligkeit mit und ohne Skonto', () => {
    expect(faelligkeit(werte, 30)).toMatchObject({ titel: 'Fällig am 07.01.2027', text: '30 Tage nach Rechnungsdatum, ohne Skonto' });
    expect(faelligkeit({ ...werte, skonto: true }, 30).text).toBe('7 Werktage nach Rechnungsdatum, mit 3 % Skonto');
    expect(faelligkeit(werte, null)).toBeNull();
  });
});
