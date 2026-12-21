// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { loadKooperationenOhneRechnung } from '../core/form/data/FieldOptionsLoader.js';
import { createFakeSupabase } from './fixtures/fakeSupabase.js';

// Der Selektor bietet nur Kooperationen an, die rechnung_sperren freigibt
// (unterschriebener Vertrag, Anlieferung bei Dashboard-Kooperationen).
describe('Rechnungs-Selektor mit Rechnungssperre', () => {
  const koop = (id) => ({ id, name: `Koop ${id}`, kampagne_id: 'kamp1', creator_id: `c-${id}`, created_at: '2026-11-01T00:00:00Z', einkaufspreis_netto: 500 });

  const tabellen = () => ({
    rechnung: [],
    kooperationen: [koop('k1'), koop('k2'), koop('k3'), koop('k4')],
    kooperation_videos: [],
    kampagne: [{ id: 'kamp1', kampagnenname: 'Herbst', unternehmen_id: 'u1' }],
    kooperation_tags: [],
  });

  const sperren = { k2: 'vertrag', k3: 'anlieferung' };
  const rpc = {
    rechnung_sperren: ({ p_kooperation_ids }) =>
      p_kooperation_ids.map((id) => ({ kooperation_id: id, sperre: sperren[id] || null })),
  };

  beforeEach(() => {
    window.getAllowedUnternehmenIds = async () => null;
  });

  afterEach(() => {
    delete window.supabase;
    delete window.getAllowedUnternehmenIds;
  });

  it('blendet gesperrte Kooperationen aus', async () => {
    window.supabase = createFakeSupabase({ tabellen: tabellen(), rpc });
    const options = await loadKooperationenOhneRechnung();
    expect(options.map((o) => o.value).sort()).toEqual(['k1', 'k4']);
  });

  it('zeigt nichts an, wenn die Sperre nicht gelesen werden kann', async () => {
    window.supabase = createFakeSupabase({ tabellen: tabellen() });
    expect(await loadKooperationenOhneRechnung()).toEqual([]);
  });

  it('bleibt nutzbar, wenn die Videos nicht geladen werden koennen', async () => {
    const fake = createFakeSupabase({ tabellen: tabellen(), rpc });
    const kaputt = {
      select: () => kaputt,
      order: () => kaputt,
      range: () => kaputt,
      then: (res, rej) => Promise.resolve({ data: null, error: { message: 'down' } }).then(res, rej),
    };
    window.supabase = { from: (t) => (t === 'kooperation_videos' ? kaputt : fake.from(t)), rpc: fake.rpc };
    const options = await loadKooperationenOhneRechnung();
    expect(options.map((o) => o.value).sort()).toEqual(['k1', 'k4']);
  });
});
