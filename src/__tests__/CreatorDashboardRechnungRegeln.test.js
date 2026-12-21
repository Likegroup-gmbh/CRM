// Creator-Dashboard · Rechnungen: Regeln beim Lesen und Einreichen (Netlify, ohne I/O).
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { berechneRechnungFromInputs } from '../core/form/logic/events/rechnungBetraege.js';

const require = createRequire(import.meta.url);
const {
  pruefePdf, faelligAm, betraege, werteAusGelesen, pruefeWerte, korrigiert, abgleich
} = require('../../netlify/functions/_shared/dashboard/rechnungRegeln.js');
const { normalizeExtractFields, DASHBOARD_FELDER, ERLAUBTE_FELDER } = require('../../netlify/functions/_shared/rechnung-extract.js');

describe('pruefePdf', () => {
  it('nimmt nur PDFs bis 10 MB', () => {
    expect(pruefePdf('RE-15.PDF', 1000).name).toBe('RE-15.PDF');
    expect(() => pruefePdf('rechnung.png', 1000)).toThrow(/PDF/);
    expect(() => pruefePdf('rechnung.pdf', 0)).toThrow(/leer/);
    expect(() => pruefePdf('rechnung.pdf', 10 * 1024 * 1024 + 1)).toThrow(/10 MB/);
  });
});

describe('faelligAm', () => {
  it('rechnet das Zahlungsziel ab Rechnungsdatum', () => {
    expect(faelligAm('2026-12-08', { tage: 30, skonto: false })).toBe('2027-01-07');
    expect(faelligAm('2026-12-08', { tage: null, skonto: false })).toBeNull();
  });

  it('mit Skonto 7 Werktage, Wochenenden zählen nicht', () => {
    // Freitag 11.12.2026 + 7 Werktage = Mittwoch 22.12.2026
    expect(faelligAm('2026-12-11', { tage: 30, skonto: true })).toBe('2026-12-22');
    expect(faelligAm('2026-12-07', { tage: null, skonto: true })).toBe('2026-12-16');
  });
});

describe('betraege', () => {
  const formular = ({ netto, zusatz, ust, skonto }) => {
    const feld = (value) => ({ value: String(value) });
    const aus = {};
    const out = (k) => { aus[k] = { value: '' }; return aus[k]; };
    berechneRechnungFromInputs({
      nettoInput: feld(netto), zusatzInput: feld(zusatz), kskInput: feld(0), nettoSteuerfreiInput: feld(0),
      skontoToggle: { checked: skonto }, ustAktivToggle: { checked: ust > 0 }, ustProzentInput: feld(ust),
      zusatzBruttoToggle: { checked: false },
      nettoGesamtInput: out('netto_gesamt'), bruttoVorSkontoInput: out('brutto_vor_skonto'),
      skontoBetragInput: out('skonto_betrag'), nettoNachSkontoInput: out('netto_nach_skonto'),
      ustBetragInput: out('ust_betrag'), bruttoInput: out('bruttobetrag')
    });
    return Object.fromEntries(Object.entries(aus).map(([k, v]) => [k, Number(v.value)]));
  };

  for (const fall of [
    { netto: 1200, zusatz: 0, ust: 19, skonto: false },
    { netto: 800, zusatz: 45.5, ust: 19, skonto: true },
    { netto: 650, zusatz: 0, ust: 0, skonto: false },
    { netto: 999.99, zusatz: 12.34, ust: 7, skonto: true }
  ]) {
    it(`rechnet wie das Rechnungsformular (${JSON.stringify(fall)})`, () => {
      const b = betraege({ nettobetrag: fall.netto, zusatzkosten: fall.zusatz, ust_prozent: fall.ust, skonto: fall.skonto });
      const f = formular(fall);
      for (const k of ['brutto_vor_skonto', 'skonto_betrag', 'netto_nach_skonto', 'ust_betrag', 'bruttobetrag']) {
        expect(b[k]).toBeCloseTo(f[k], 2);
      }
    });
  }
});

describe('Liky-Felder', () => {
  it('lässt PO-Nummer und Brand nur im Dashboard durch', () => {
    const roh = { po_nummer: { value: ' PO-1 ' }, marke_genannt: { value: false }, rechnungsnummer: { value: 'RE-1' } };
    expect(normalizeExtractFields(roh, DASHBOARD_FELDER)).toMatchObject({ po_nummer: { value: 'PO-1' }, marke_genannt: { value: false } });
    expect(Object.keys(normalizeExtractFields(roh, ERLAUBTE_FELDER))).toEqual(['rechnungsnummer']);
  });

  it('macht aus § 19 eine Umsatzsteuer von 0 und aus Skonto ein Ja', () => {
    const w = werteAusGelesen({
      rechnungsnummer: { value: 'RE-2026-015' }, gestellt_am: { value: '2026-12-08' }, nettobetrag: { value: 800 },
      ust_ausgewiesen: { value: false }, ust_prozent: { value: 19 }, skonto_prozent: { value: 3 }
    });
    expect(w).toMatchObject({ rechnungsnummer: 'RE-2026-015', ust_prozent: 0, skonto: true, zusatzkosten: 0, po_nummer: null });
  });
});

describe('pruefeWerte und korrigiert', () => {
  const gueltig = { rechnungsnummer: 'RE-1', rechnungsdatum: '2026-12-08', nettobetrag: '800', ust_prozent: 19, zusatzkosten: '', skonto: false, po_nummer: '' };

  it('verlangt Nummer, Datum, Nettobetrag und Umsatzsteuer', () => {
    expect(pruefeWerte(gueltig)).toEqual({ ...gueltig, nettobetrag: 800, zusatzkosten: 0, po_nummer: null });
    expect(() => pruefeWerte({ ...gueltig, rechnungsnummer: ' ' })).toThrow(/Rechnungsnummer/);
    expect(() => pruefeWerte({ ...gueltig, rechnungsdatum: '08.12.2026' })).toThrow(/Rechnungsdatum/);
    expect(() => pruefeWerte({ ...gueltig, nettobetrag: 0 })).toThrow(/Nettobetrag/);
    expect(() => pruefeWerte({ ...gueltig, ust_prozent: null })).toThrow(/Umsatzsteuer/);
  });

  it('merkt sich, was der Creator geändert hat', () => {
    const gelesen = { ...pruefeWerte(gueltig), marke_genannt: true };
    expect(korrigiert({ ...pruefeWerte(gueltig), rechnungsdatum: '2026-12-09' }, gelesen)).toEqual(['rechnungsdatum']);
    expect(korrigiert(pruefeWerte(gueltig), null)).toEqual([]);
  });
});

describe('abgleich', () => {
  const erwartet = { brand: 'Ernsting\'s family', po: 'PO-Ernstings Family-2026-3-528', verguetungNetto: 800 };

  it('vergleicht Vergütung, PO-Nummer und Brand', () => {
    expect(abgleich({ nettobetrag: 800, po_nummer: 'po-ernstings family-2026-3-528' }, { marke_genannt: true }, erwartet))
      .toEqual({ netto: 'passt', po: 'passt', marke: 'gefunden' });
    expect(abgleich({ nettobetrag: 400, po_nummer: null }, { marke_genannt: false }, erwartet))
      .toEqual({ netto: 'abweichend', po: 'fehlt', marke: 'fehlt' });
    expect(abgleich({ nettobetrag: 800, po_nummer: 'PO-1' }, null, {})).toEqual({ netto: null, po: null, marke: null });
  });
});
