// Supabase-Fake fuer den Zusatzkosten-Sync: eine Rechnung, alle Rechnungen
// der Kooperation, die Kooperation selbst und ihre Updates.

import { vi } from 'vitest';

export function makeSupabase({
  koopRow,
  rechnungRow = null,
  koopRechnungen = null,
  koopLoadError = null,
  rechnungLoadError = null,
  updateError = null,
} = {}) {
  const updateCalls = [];
  const alleRechnungen = koopRechnungen || (rechnungRow ? [rechnungRow] : []);

  const supabase = {
    from: vi.fn((table) => {
      if (table === 'rechnung') {
        return {
          select: vi.fn(() => ({
            eq: vi.fn((column) => (column === 'kooperation_id'
              ? Promise.resolve({ data: alleRechnungen, error: null })
              : {
                single: vi.fn(() => Promise.resolve({
                  data: rechnungRow,
                  error: rechnungLoadError,
                })),
              })),
          })),
        };
      }
      if (table !== 'kooperationen') {
        throw new Error(`Unerwartete Tabelle: ${table}`);
      }
      return {
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(() => Promise.resolve({
              data: koopRow,
              error: koopLoadError,
            })),
          })),
        })),
        update: vi.fn((payload) => {
          updateCalls.push(payload);
          return {
            eq: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn(() => Promise.resolve({
                  data: {
                    id: koopRow?.id || 'k1',
                    einkaufspreis_zusatzkosten: payload.einkaufspreis_zusatzkosten ?? koopRow?.einkaufspreis_zusatzkosten ?? null,
                    verkaufspreis_zusatzkosten: payload.verkaufspreis_zusatzkosten ?? koopRow?.verkaufspreis_zusatzkosten ?? null,
                  },
                  error: updateError,
                })),
              })),
            })),
          };
        }),
      };
    }),
  };

  return { supabase, updateCalls };
}
