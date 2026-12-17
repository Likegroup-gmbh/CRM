import { describe, it, expect } from 'vitest';
import { syncEkZusatzkostenFromRechnungId } from '../core/RechnungZusatzkostenSync.js';
import { makeSupabase } from './rechnungZusatzkostenSyncTestKit.js';

// ADR 0100: Die Kooperation traegt die Summe der Zusatzkosten aller ihrer Rechnungen.
describe('Zusatzkosten-Sync ueber alle Rechnungen der Kooperation', () => {
  it('summiert die Zusatzkosten aller Rechnungen der Kooperation', async () => {
    const { supabase, updateCalls } = makeSupabase({
      rechnungRow: { id: 'r2', kooperation_id: 'k1', ust_prozent: 19 },
      koopRechnungen: [
        { id: 'r1', zusatzkosten: 40, zusatzkosten_brutto: false },
        { id: 'r2', zusatzkosten: 40, zusatzkosten_brutto: false },
        { id: 'r3', zusatzkosten: 119, zusatzkosten_brutto: true },
      ],
      koopRow: { id: 'k1', einkaufspreis_netto: 1000, verkaufspreis_netto: 1200, verkaufspreis_ust: 228 },
    });

    const result = await syncEkZusatzkostenFromRechnungId('r2', { supabase });

    expect(result.success).toBe(true);
    expect(updateCalls[0]).toEqual({
      einkaufspreis_zusatzkosten: 199,
      einkaufspreis_ust: 205.2,
      einkaufspreis_gesamt: 1404.2,
    });
    expect(updateCalls[1].verkaufspreis_zusatzkosten).toBe(199);
  });

  it('uebernimmt Kuerzungen, solange eine Rechnung noch Zusatzkosten hat', async () => {
    const { supabase, updateCalls } = makeSupabase({
      rechnungRow: { id: 'r1', kooperation_id: 'k1', ust_prozent: 19 },
      koopRechnungen: [{ id: 'r1', zusatzkosten: 20 }, { id: 'r2', zusatzkosten: null }],
      koopRow: { id: 'k1', einkaufspreis_netto: 1000, einkaufspreis_zusatzkosten: 500 },
    });

    await syncEkZusatzkostenFromRechnungId('r1', { supabase });
    expect(updateCalls[0].einkaufspreis_zusatzkosten).toBe(20);
  });

  it('laesst die geplanten Zusatzkosten stehen, wenn keine Rechnung welche hat', async () => {
    const { supabase, updateCalls } = makeSupabase({
      rechnungRow: { id: 'r1', kooperation_id: 'k1', ust_prozent: 19 },
      koopRechnungen: [{ id: 'r1', zusatzkosten: 0 }],
      koopRow: { id: 'k1', einkaufspreis_zusatzkosten: 500 },
    });

    const result = await syncEkZusatzkostenFromRechnungId('r1', { supabase });
    expect(result.skipped).toBe('no_zusatzkosten');
    expect(updateCalls).toHaveLength(0);
  });
});
