// Creator-Dashboard · Rechnungen: Sperrgrund, Zustand je Rechnung, Angaben zum Abschreiben (Edge Function).
import { describe, it, expect } from 'vitest';
import {
  gebuchterContentText, kanalHandle, rechnungsAngaben, rechnungZeile, rechnungZustand, sperreAnsicht, zahlungsTage
} from '../../supabase/functions/creator-dashboard/rechnungAnsicht.ts';

describe('sperreAnsicht', () => {
  it('unterscheidet einen Vertrag Zur Prüfung von einem fehlenden Vertrag', () => {
    expect(sperreAnsicht('vertrag', 'pruefung')).toBe('vertrag_pruefung');
    expect(sperreAnsicht('vertrag', 'unterschreiben')).toBe('vertrag');
    expect(sperreAnsicht('vertrag', null)).toBe('vertrag');
    expect(sperreAnsicht('anlieferung', 'unterschrieben')).toBe('anlieferung');
    expect(sperreAnsicht(null, 'unterschrieben')).toBeNull();
  });
});

describe('rechnungZustand', () => {
  it('zeigt Offen, Rückfrage und Qonto als Angenommen', () => {
    expect(rechnungZustand('Zur Prüfung')).toBe('pruefung');
    expect(rechnungZustand('Zurückgewiesen')).toBe('zurueckgewiesen');
    expect(rechnungZustand('Bezahlt')).toBe('bezahlt');
    for (const s of ['Offen', 'Rückfrage', 'An Qonto gesendet', 'Marc an Qonto gesendet', null]) {
      expect(rechnungZustand(s)).toBe('angenommen');
    }
  });
});

describe('rechnungZeile', () => {
  it('nimmt Datum und Betrag vor dem Bestätigen aus den eingereichten Werten', () => {
    const z = rechnungZeile({
      id: 'r1', rechnung_nr: 'RE-2026-016', gestellt_am: null, nettobetrag: null, status: 'Zur Prüfung',
      eingereicht_werte: { rechnungsdatum: '2026-12-12', betraege: { nettobetrag: 1200 } },
      zurueckgewiesen_grund: null, created_at: null
    });
    expect(z).toEqual({ id: 'r1', nummer: 'RE-2026-016', datum: '2026-12-12', betrag: 1200, zustand: 'pruefung', grund: null });
  });

  it('zeigt den Grund nur bei Zurückgewiesen', () => {
    const basis = { id: 'r', rechnung_nr: 'X', gestellt_am: '2026-10-14', nettobetrag: '800', eingereicht_werte: null, created_at: null };
    expect(rechnungZeile({ ...basis, status: 'Zurückgewiesen', zurueckgewiesen_grund: 'PO-Nummer fehlt.' }).grund).toBe('PO-Nummer fehlt.');
    expect(rechnungZeile({ ...basis, status: 'Offen', zurueckgewiesen_grund: 'alt' }).grund).toBeNull();
    expect(rechnungZeile({ ...basis, status: 'Offen', zurueckgewiesen_grund: null }).betrag).toBe(800);
  });
});

describe('Angaben zum Abschreiben', () => {
  it('macht aus Profil-Links einen Kanalnamen', () => {
    expect(kanalHandle('https://www.instagram.com/xmichelledenise/')).toBe('@xmichelledenise');
    expect(kanalHandle('https://www.tiktok.com/@julia.l?lang=de')).toBe('@julia.l');
    expect(kanalHandle('@juliakatharinalass')).toBe('@juliakatharinalass');
    expect(kanalHandle('  ')).toBeNull();
  });

  it('schreibt den gebuchten Content aus', () => {
    expect(gebuchterContentText([{ art: 'UGC-Video', anzahl: 4 }], true)).toBe('4 UGC-Videos inkl. Rohmaterial');
    expect(gebuchterContentText([{ art: 'Reel', anzahl: 1 }, { art: 'Story', anzahl: 3 }], false)).toBe('1 Reel und 3 Storys');
    expect(gebuchterContentText([], true)).toBeNull();
  });

  it('liest das Zahlungsziel in Tagen', () => {
    expect(zahlungsTage('30_tage')).toBe(30);
    expect(zahlungsTage(null)).toBeNull();
  });

  it('lässt fehlende Werte weg und zeigt Agentur und Creator nur mit Management', () => {
    const ohne = rechnungsAngaben({ brand: null, po: 'PO-1', gebucht: null, kanal: '@a', agentur: null, creatorName: 'Julia Lass' });
    expect(ohne.map((a) => a.label)).toEqual(['Empfänger', 'Adresse', 'PO-Nummer', 'Kanalname']);
    expect(ohne[1].wert).toBe('Jakob-Latscha-Straße 3, 60314 Frankfurt am Main');
    const mit = rechnungsAngaben({ brand: 'Ernsting\'s family', po: null, gebucht: null, kanal: null, agentur: 'Agentur X', creatorName: 'Julia Lass' });
    expect(mit.map((a) => a.label)).toEqual(['Empfänger', 'Adresse', 'Agentur', 'Creator', 'Brand']);
  });
});
