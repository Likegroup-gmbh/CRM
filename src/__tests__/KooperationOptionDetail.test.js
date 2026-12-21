// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadKooperationenOhneRechnung } from '../core/form/data/FieldOptionsLoader.js';
import { baueKooperationOption, preisSuchtext } from '../core/form/data/kooperationOptionenLaden.js';
import { createFakeSupabase } from './fixtures/fakeSupabase.js';

// Rechnung anlegen: gleich benannte Kooperationen (Sabrina 517 / 1017 / 1717)
// unterscheiden sich in der Liste durch Tags und Preis, nicht erst auf der Rechnung.
describe('Kooperations-Optionen mit Tags und Preis', () => {
  const koop = (id, name, preis, tag) => ({
    id, name, kampagne_id: 'kamp1', creator_id: `c-${id}`, created_at: `2026-11-0${tag}T00:00:00Z`, einkaufspreis_netto: preis,
  });

  const tabellen = () => ({
    rechnung: [{ kooperation_id: 'k4', nettobetrag: 1800, nettobetrag_steuerfrei: 0, ksk_betrag: 0, ist_schlussrechnung: false }],
    kooperationen: [
      koop('k1', 'Sabrina 517', 1200, 1),
      koop('k2', 'Sabrina 1017', 2400, 2),
      koop('k3', 'Sabrina 1717', 850, 3),
      koop('k4', 'Anton Rinas', 3000, 4),
      koop('k5', 'Ohne Preis', 0, 5),
    ],
    kooperation_videos: [],
    kampagne: [{ id: 'kamp1', kampagnenname: 'Herbst', unternehmen_id: 'u1' }],
    kooperation_tags: [
      { kooperation_id: 'k1', kooperation_tag_typen: { name: 'Mobilfunk' } },
      { kooperation_id: 'k1', kooperation_tag_typen: { name: 'Reel' } },
      { kooperation_id: 'k2', kooperation_tag_typen: { name: 'Mobilfunk' } },
      { kooperation_id: 'k2', kooperation_tag_typen: { name: 'Story' } },
      { kooperation_id: 'k2', kooperation_tag_typen: { name: 'Interview' } },
    ],
  });

  beforeEach(() => {
    window.getAllowedUnternehmenIds = async () => null;
    window.supabase = createFakeSupabase({
      tabellen: tabellen(),
      rpc: { rechnung_sperren: ({ p_kooperation_ids }) => p_kooperation_ids.map((id) => ({ kooperation_id: id, sperre: null })) },
    });
  });

  afterEach(() => {
    delete window.supabase;
    delete window.getAllowedUnternehmenIds;
  });

  const lade = async () => {
    const options = await loadKooperationenOhneRechnung();
    return Object.fromEntries(options.map((o) => [o.value, o]));
  };

  it('behält das Label „Name — Kampagne“, weil es zum Rechnungsnamen wird', async () => {
    const o = await lade();
    expect(o.k1.label).toBe('Sabrina 517 — Herbst');
    expect(o.k1.detail.titel).toBe('Sabrina 517');
    expect(o.k1.detail.zusatz).toBe('Herbst');
  });

  it('trägt Tags und den Preis netto je Kooperation', async () => {
    const o = await lade();
    expect(o.k1.detail.tags).toEqual(['Mobilfunk', 'Reel']);
    expect(o.k1.detail.wert).toBe('1.200,00 €');
    expect(o.k1.detail.wertNotiz).toBe('netto');
    expect(o.k1.detail.feldText).toBe('1.200,00 € netto');
    expect(o.k2.detail.tags).toEqual(['Mobilfunk', 'Story', 'Interview']);
    expect(o.k3.detail.tags).toEqual([]);
    expect(o.k3.detail.wert).toBe('850,00 €');
  });

  it('zeigt bei Teilfakturierung den offenen Rest in Warnfarbe', async () => {
    const o = await lade();
    expect(o.k4.detail.wert).toBe('3.000,00 €');
    expect(o.k4.detail.wertNotiz).toBe('1.200,00 € offen');
    expect(o.k4.detail.wertTon).toBe('warnung');
    expect(o.k4.detail.hinweis).toBe('Bereits fakturiert: 1.800,00 € · Noch abrechenbar: 1.200,00 €');
  });

  it('zeigt ohne gepflegtes Soll einen leeren Preis statt einer Null', async () => {
    const o = await lade();
    expect(o.k5.detail.wert).toBeNull();
    expect(o.k5.detail.wertNotiz).toBe('kein Preis');
    expect(o.k5.detail.feldText).toBeUndefined();
  });

  it('macht Tags und Preis in allen Schreibweisen suchbar', async () => {
    const o = await lade();
    expect(o.k2.detail.suchtext.toLowerCase()).toContain('interview');
    const suche = o.k1.detail.suchtext;
    ['1200', '1200,00', '1.200,00'].forEach((s) => expect(suche).toContain(s));
  });

  it('baut ohne Abrechenbarkeits-Info keine Preis-Spalte (Bearbeiten-Modus)', () => {
    const option = baueKooperationOption({ koop: { id: 'k9', name: 'Alt', kampagne_id: 'kamp1' }, kampagneName: 'Herbst', tags: ['Q2'] });
    expect(option.detail.wert).toBeUndefined();
    expect(option.detail.tags).toEqual(['Q2']);
  });

  it('nummeriert gleiche Namen in derselben Kampagne wie bisher', () => {
    const option = baueKooperationOption({ koop: { id: 'k1', name: 'Sabrina', kampagne_id: 'kamp1' }, kampagneName: 'Herbst', nummer: 2 });
    expect(option.label).toBe('Sabrina (2. Kooperation) — Herbst');
    expect(option.detail.titel).toBe('Sabrina (2. Kooperation)');
  });

  it('preisSuchtext liefert nichts für Beträge ohne Preis', () => {
    expect(preisSuchtext(0)).toBe('');
    expect(preisSuchtext(null)).toBe('');
  });
});
