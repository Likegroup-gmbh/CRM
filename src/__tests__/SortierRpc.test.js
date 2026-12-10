import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { __resetSortierRpc } from '../core/sortierRpc.js';
import {
  updateItemsSortierung as strategieSortierung,
  updateItemsSortierungWithTeilbereich
} from '../modules/strategie/service/strategieSortierung.js';
import { updateItemsSortierungWithKategorie } from '../modules/creator-auswahl/castingItemSortierung.js';

function makeSupabase({ rpcError = null, patchError = null } = {}) {
  const patches = [];
  return {
    patches,
    rpc: vi.fn(async () => ({ data: null, error: rpcError })),
    from: vi.fn((tabelle) => ({
      update: (felder) => ({
        eq: async (_spalte, id) => {
          patches.push({ tabelle, id, felder });
          return { error: patchError };
        }
      })
    }))
  };
}

describe('Sortierung per RPC', () => {
  beforeEach(() => {
    __resetSortierRpc();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.supabase;
  });

  it('schickt die neue Reihenfolge in einem Aufruf', async () => {
    window.supabase = makeSupabase();
    await strategieSortierung([{ id: 'a' }, { id: 'b' }]);

    expect(window.supabase.rpc).toHaveBeenCalledWith('strategie_items_sortieren', {
      p_items: [{ id: 'a', sortierung: 0 }, { id: 'b', sortierung: 1 }],
      p_mit_teilbereich: false
    });
    expect(window.supabase.patches).toEqual([]);
  });

  it('Teilbereich: undefined fehlt im JSON (bleibt stehen), null leert', async () => {
    window.supabase = makeSupabase();
    await updateItemsSortierungWithTeilbereich([{ id: 'a', teilbereich: 'Hook' }, { id: 'b' }, { id: 'c', teilbereich: null }]);

    const { p_items, p_mit_teilbereich } = window.supabase.rpc.mock.calls[0][1];
    expect(p_mit_teilbereich).toBe(true);
    expect(JSON.parse(JSON.stringify(p_items))).toEqual([
      { id: 'a', sortierung: 0, teilbereich: 'Hook' },
      { id: 'b', sortierung: 1 },
      { id: 'c', sortierung: 2, teilbereich: null }
    ]);
  });

  it('Casting: Kategorie und nicht_umsetzen wie beim bisherigen PATCH', async () => {
    window.supabase = makeSupabase();
    await updateItemsSortierungWithKategorie([{ id: 'a', kategorie: 'Top' }, { id: 'b', nicht_umsetzen: true }]);

    expect(window.supabase.rpc).toHaveBeenCalledWith('creator_auswahl_items_sortieren', {
      p_items: [
        { id: 'a', sortierung: 0, kategorie: 'Top', nicht_umsetzen: false },
        { id: 'b', sortierung: 1, kategorie: null, nicht_umsetzen: true }
      ],
      p_mit_kategorie: true
    });
  });

  it('ohne RPC (Migration fehlt) einzeln patchen und die RPC danach nicht mehr versuchen', async () => {
    window.supabase = makeSupabase({ rpcError: { code: 'PGRST202', message: 'Could not find the function' } });
    await strategieSortierung([{ id: 'a' }, { id: 'b' }]);
    await strategieSortierung([{ id: 'b' }, { id: 'a' }]);

    expect(window.supabase.rpc).toHaveBeenCalledTimes(1);
    expect(window.supabase.patches.map(p => `${p.id}:${p.felder.sortierung}`)).toEqual(['a:0', 'b:1', 'b:0', 'a:1']);
  });

  it('anderer RPC-Fehler: einzeln patchen, RPC beim naechsten Mal wieder versuchen', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    window.supabase = makeSupabase({ rpcError: { code: '57014', message: 'canceling statement' } });
    await updateItemsSortierungWithKategorie([{ id: 'a' }]);
    await updateItemsSortierungWithKategorie([{ id: 'a' }]);

    expect(window.supabase.rpc).toHaveBeenCalledTimes(2);
    expect(window.supabase.patches).toHaveLength(2);
    expect(window.supabase.patches[0]).toEqual({
      tabelle: 'creator_auswahl_items', id: 'a', felder: { sortierung: 0, kategorie: null, nicht_umsetzen: false }
    });
  });

  it('wirft wie bisher, wenn auch das Einzel-Patchen scheitert', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    window.supabase = makeSupabase({
      rpcError: { code: 'PGRST202', message: 'not found' },
      patchError: { message: 'rls' }
    });

    await expect(strategieSortierung([{ id: 'a' }])).rejects.toThrow('Sortierung konnte nicht aktualisiert werden');
  });
});
