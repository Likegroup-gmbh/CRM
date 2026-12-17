// Gemeinsame Fakes für die Tests des Teilen-Dropdowns: Supabase (list_shares + share-list) und Anker.
import { vi } from 'vitest';

export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * `shares`: Zeilen für list_shares. `antworten[action](body)` liefert den Body der Edge Function.
 * Ohne Antwort: { success: true }.
 * `ohneAbrufbar`: die DB hat die Migration 20270121 noch nicht, `link_abrufbar` zu wählen scheitert mit 42703.
 */
export function fakeSupabase({ shares = [], antworten = {}, ohneAbrufbar = false } = {}) {
  const invoke = vi.fn(async (_fn, { body }) => {
    const data = antworten[body.action] ? antworten[body.action](body) : { success: true };
    return { data, error: null };
  });
  let spalten = '';
  const kette = {
    select: vi.fn((gewaehlt) => { spalten = gewaehlt; return kette; }),
    eq: vi.fn(() => kette),
    is: vi.fn(() => kette),
    order: vi.fn(async () => (ohneAbrufbar && spalten.includes('link_abrufbar')
      ? { data: null, error: { code: '42703', message: 'column list_shares.link_abrufbar does not exist' } }
      : { data: shares, error: null })),
  };
  return { from: vi.fn(() => kette), functions: { invoke }, kette };
}

export function bodiesVon(supabase, action) {
  return supabase.functions.invoke.mock.calls.map(([, { body }]) => body).filter((b) => b.action === action);
}

export function richteEin({ shares, antworten, ohneAbrufbar } = {}) {
  document.body.innerHTML = '<button type="button" id="anker">Teilen</button>';
  window.isInternal = () => true;
  window.toastSystem = { success: vi.fn(), warning: vi.fn(), error: vi.fn(), show: vi.fn() };
  window.supabase = fakeSupabase({ shares, antworten, ohneAbrufbar });
  return { anker: document.getElementById('anker'), supabase: window.supabase };
}

export function popoverEl() {
  return document.querySelector('.share-popover');
}
