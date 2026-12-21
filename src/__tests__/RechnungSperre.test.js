import { describe, it, expect } from 'vitest';
import { ladeRechnungSperren, pruefeRechnungSperre, sperreAusFehler, SPERRE_TEXT } from '../core/budget/rechnungSperre.js';
import { createFakeSupabase } from './fixtures/fakeSupabase.js';

// Die Sperre kommt aus rechnung_sperren; das CRM fragt dieselbe Funktion wie Dashboard und Trigger.
describe('Rechnungssperre im CRM', () => {
  const sperren = { k2: 'vertrag', k3: 'anlieferung' };
  const supabase = () => createFakeSupabase({
    rpc: {
      rechnung_sperren: ({ p_kooperation_ids }) =>
        p_kooperation_ids.map((id) => ({ kooperation_id: id, sperre: sperren[id] || null })),
    },
  });

  it('liefert nur gesperrte Kooperationen mit Grund', async () => {
    const m = await ladeRechnungSperren(supabase(), ['k1', 'k2', 'k3', 'k2', null]);
    expect([...m.entries()]).toEqual([['k2', 'vertrag'], ['k3', 'anlieferung']]);
  });

  it('fragt große Mengen in Paketen', async () => {
    const sb = supabase();
    const ids = Array.from({ length: 450 }, (_, i) => `x${i}`);
    await ladeRechnungSperren(sb, ids);
    expect(sb.log.filter((e) => e.rpc).map((e) => e.args.p_kooperation_ids.length)).toEqual([200, 200, 50]);
  });

  it('Einzelprüfung nennt Titel und Text des Grunds', async () => {
    expect(await pruefeRechnungSperre(supabase(), 'k1')).toEqual({ ok: true, titel: null, message: null });
    expect(await pruefeRechnungSperre(supabase(), 'k2')).toEqual({ ok: false, titel: SPERRE_TEXT.vertrag.titel, message: SPERRE_TEXT.vertrag.text });
    expect(await pruefeRechnungSperre(supabase(), 'k3')).toMatchObject({ ok: false, titel: SPERRE_TEXT.anlieferung.titel });
  });

  it('gilt als gesperrt, wenn die Sperre nicht lesbar ist', async () => {
    const r = await pruefeRechnungSperre(createFakeSupabase(), 'k1');
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/nicht prüfen/);
  });

  it('übersetzt die Trigger-Meldungen', () => {
    expect(sperreAusFehler('RECHNUNG_VERTRAG_REQUIRED: Vor der Rechnung …')).toBe(SPERRE_TEXT.vertrag.text);
    expect(sperreAusFehler('RECHNUNG_ANLIEFERUNG_REQUIRED: …')).toBe(SPERRE_TEXT.anlieferung.text);
    expect(sperreAusFehler('duplicate key')).toBeNull();
  });
});
