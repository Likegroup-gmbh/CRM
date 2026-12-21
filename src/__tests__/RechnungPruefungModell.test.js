import { describe, it, expect } from 'vitest';
import {
  bestaetigenSpalten, grundText, herkunftText, pruefZeilen, untertitel, zurueckweisenKnopf, zurueckweisenSpalten,
  zurueckweisGruende
} from '../modules/rechnung/rechnungPruefungModell.js';
import { istEingereicht, rechnungAktionenOptionen, rechnungMatchesStatusTab, STATUS_OPTIONS, STATUS_TABS } from '../modules/rechnung/rechnungStatus.js';

const werte = (over = {}) => ({
  rechnungsnummer: 'RE-2026-015',
  rechnungsdatum: '2026-12-09',
  nettobetrag: 800,
  ust_prozent: 0,
  zusatzkosten: 0,
  skonto: false,
  po_nummer: 'PO-Ernstings Family-2026-3-528',
  gelesen: { rechnungsnummer: 'RE-2026-015' },
  korrigiert: [],
  abgleich: { netto: 'passt', po: 'passt', marke: 'fehlt' },
  erwartet: { brand: "Ernsting's family", po: 'PO-Ernstings Family-2026-3-528', verguetungNetto: 800 },
  betraege: { nettobetrag: 800, zusatzkosten: 0, zusatzkosten_brutto: false, ust_prozent: 0, ust_betrag: 0, bruttobetrag: 800, skonto: false, skonto_betrag: 0, brutto_vor_skonto: 800, netto_nach_skonto: 800 },
  ...over,
});

describe('Rechnung prüfen: Inhalt des Drawers', () => {
  it('Zeilen wie im Entwurf, Brand fehlt ist markiert', () => {
    const z = pruefZeilen(werte());
    expect(z.map((x) => [x.label, x.wert, x.ok])).toEqual([
      ['Rechnungsnummer', 'RE-2026-015', true],
      ['Nettobetrag', '800,00\u00a0€', true],
      ['Umsatzsteuer', 'Keine, Hinweis nach § 19 UStG', true],
      ['PO-Nummer', 'PO-Ernstings Family-2026-3-528', true],
      ['Brand', 'Nicht gefunden', false],
    ]);
    expect(z[1].hinweis).toBe('Passt zur Vergütung im Vertrag');
  });

  it('nennt abweichende Vergütung und PO aus dem Vertrag', () => {
    const z = pruefZeilen(werte({ nettobetrag: 900, ust_prozent: 19, abgleich: { netto: 'abweichend', po: 'abweichend', marke: null } }));
    expect(z.find((x) => x.label === 'Nettobetrag')).toMatchObject({ ok: false, hinweis: 'Im Vertrag stehen 800,00\u00a0€' });
    expect(z.find((x) => x.label === 'PO-Nummer')).toMatchObject({ ok: false, hinweis: 'Im Vertrag steht PO-Ernstings Family-2026-3-528' });
    expect(z.find((x) => x.label === 'Umsatzsteuer').wert).toBe('19 %');
    expect(z.some((x) => x.label === 'Brand')).toBe(false);
  });

  it('zeigt Zusatzkosten und Skonto nur, wenn es sie gibt', () => {
    const z = pruefZeilen(werte({ zusatzkosten: 50, skonto: true }));
    expect(z.at(-1)).toMatchObject({ label: 'Zusatzkosten und Skonto', wert: '50,00\u00a0€ Zusatzkosten · 3 % Skonto' });
  });

  it('sagt, ob Liky gelesen und der Creator korrigiert hat', () => {
    expect(herkunftText(werte(), 'Julia')).toBe('Von Liky gelesen, Julia hat nichts korrigiert');
    expect(herkunftText(werte({ korrigiert: ['rechnungsdatum', 'nettobetrag', 'po_nummer'] }), 'Julia'))
      .toBe('Von Liky gelesen, Julia hat Rechnungsdatum, Nettobetrag und PO-Nummer korrigiert');
    expect(herkunftText(werte({ gelesen: null }), 'Julia')).toMatch(/nicht lesen, Julia hat die Angaben selbst eingetragen/);
  });

  it('wählt Gründe aus dem Abgleich vor', () => {
    expect(zurueckweisGruende(werte())).toEqual([
      { id: 'brand', text: 'Brand „Ernsting\'s family“ fehlt', gewaehlt: true },
      { id: 'po', text: 'PO-Nummer fehlt oder falsch', gewaehlt: false },
      { id: 'steuer', text: 'Steuernummer oder USt-ID fehlt', gewaehlt: false },
    ]);
    const ohneBrand = zurueckweisGruende(werte({ erwartet: {}, abgleich: { po: 'fehlt' } }));
    expect(ohneBrand.map((g) => [g.id, g.gewaehlt])).toEqual([['po', true], ['steuer', false]]);
  });

  it('Grundtext, Knopf und Untertitel', () => {
    expect(grundText(['Brand fehlt', 'PO-Nummer fehlt oder falsch'], '  Bitte neu  ')).toBe('Brand fehlt · PO-Nummer fehlt oder falsch · Bitte neu');
    expect(grundText([], '')).toBe('');
    expect([0, 1, 2].map(zurueckweisenKnopf)).toEqual(['Zurückweisen', 'Zurückweisen mit 1 Grund', 'Zurückweisen mit 2 Gründen']);
    expect(untertitel({ rechnung_nr: 'RE-2026-015', creator: { vorname: 'Julia', nachname: 'Lass' }, zahlungsziel: '2027-01-07' }))
      .toBe('RE-2026-015 · Julia Lass · Fällig am 07.01.2027');
  });
});

describe('Rechnung prüfen: Speichern', () => {
  const jetzt = new Date('2026-12-21T10:00:00Z');

  it('Bestätigen übernimmt die Beträge, setzt Gestellt am und Offen', () => {
    const s = bestaetigenSpalten({ eingereicht_werte: werte() }, { benutzerId: 'b1', land: 'Deutschland', videoanzahl: 6 }, jetzt);
    expect(s).toMatchObject({
      nettobetrag: 800, bruttobetrag: 800, ust_prozent: 0, gestellt_am: '2026-12-09', status: 'Offen',
      land: 'Deutschland', videoanzahl: 6, bestaetigt_am: jetzt.toISOString(), bestaetigt_von: 'b1',
    });
  });

  it('Bestätigen lässt Land und Videos stehen, wenn sie schon gesetzt sind', () => {
    const s = bestaetigenSpalten({ land: 'Österreich', videoanzahl: 2, eingereicht_werte: werte() }, { land: 'Deutschland', videoanzahl: 6 }, jetzt);
    expect(s).not.toHaveProperty('land');
    expect(s).not.toHaveProperty('videoanzahl');
  });

  it('Bestätigen ohne Beträge bricht ab', () => {
    expect(() => bestaetigenSpalten({ eingereicht_werte: werte({ betraege: null }) }, {}, jetzt)).toThrow(/Beträge/);
  });

  it('Zurückweisen setzt Status und Grund', () => {
    expect(zurueckweisenSpalten('PO fehlt', 'b1', jetzt)).toEqual({
      status: 'Zurückgewiesen', zurueckgewiesen_grund: 'PO fehlt', zurueckgewiesen_am: jetzt.toISOString(), zurueckgewiesen_von: 'b1',
    });
  });
});

describe('Rechnungsstatus Zur Prüfung und Zurückgewiesen', () => {
  it('sind Filter-Tabs, aber keine Optionen für Status ändern', () => {
    expect(STATUS_TABS.map((t) => t.id)).toEqual(expect.arrayContaining(['Zur Prüfung', 'Zurückgewiesen']));
    expect(STATUS_OPTIONS.map((o) => o.id)).not.toContain('Zur Prüfung');
    expect(rechnungMatchesStatusTab({ status: 'Zur Prüfung' }, 'Zur Prüfung')).toBe(true);
  });

  it('eingereichte Rechnungen bekommen nur Ansehen, Herunterladen, Löschen', () => {
    expect(istEingereicht({ status: 'Zurückgewiesen' })).toBe(true);
    expect(istEingereicht({ status: 'Offen' })).toBe(false);
    expect(rechnungAktionenOptionen({ status: 'Zur Prüfung' })).toEqual({ onlyActions: ['view', 'download', 'delete'] });
    expect(rechnungAktionenOptionen({ status: 'Bezahlt' }, { isAdmin: false })).toMatchObject({ restrictToPaid: true });
  });
});
