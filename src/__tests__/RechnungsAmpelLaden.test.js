import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ladeRechnungsAmpeln } from '../modules/auftrag/rechnungsAmpelLaden.js';

function supabaseMitTabellen(tabellen, { fehler = false } = {}) {
  const aufrufe = [];
  const supabase = {
    from(table) {
      const alle = tabellen[table] || [];
      const query = {
        zeilen: alle,
        select: vi.fn(() => query),
        order: vi.fn(() => query),
        in: vi.fn((spalte, ids) => {
          aufrufe.push({ table, spalte, anzahl: ids.length });
          query.zeilen = alle.filter((row) => ids.includes(row[spalte]));
          return query;
        }),
        range: vi.fn((von, bis) => Promise.resolve(fehler
          ? { data: null, error: { message: 'db' }, count: null }
          : { data: query.zeilen.slice(von, bis + 1), error: null, count: query.zeilen.length })),
      };
      return query;
    },
  };
  return { supabase, aufrufe };
}

describe('ladeRechnungsAmpeln', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.supabase = undefined;
  });

  it('liefert ohne Supabase eine leere Map', async () => {
    const map = await ladeRechnungsAmpeln(['a1']);
    expect(map.size).toBe(0);
  });

  it('teilt lange ID-Listen und bewertet jeden Auftrag', async () => {
    const ids = Array.from({ length: 101 }, (_, index) => `a${index}`);
    const { supabase, aufrufe } = supabaseMitTabellen({
      kampagne: [{ id: 'ka1', auftrag_id: 'a0' }],
      kooperationen: [{ id: 'k1', kampagne_id: 'ka1', einkaufspreis_netto: 1000 }],
      rechnung: [{
        kooperation_id: 'k1',
        status: 'Bezahlt',
        nettobetrag: 1000,
        nettobetrag_steuerfrei: 0,
        ist_schlussrechnung: false,
        created_at: '2026-09-01',
      }],
    });
    window.supabase = supabase;

    const map = await ladeRechnungsAmpeln(ids);

    expect(aufrufe.filter((aufruf) => aufruf.table === 'kampagne').map((aufruf) => aufruf.anzahl)).toEqual([100, 1]);
    expect(map.get('a0').farbe).toBe('gruen');
    expect(map.get('a1').farbe).toBe('grau');
    expect(map.size).toBe(101);
  });

  it('liefert bei einem Ladefehler eine leere Map', async () => {
    window.supabase = supabaseMitTabellen({}, { fehler: true }).supabase;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const map = await ladeRechnungsAmpeln(['a1']);

    expect(map.size).toBe(0);
    expect(warn).toHaveBeenCalled();
  });
});
