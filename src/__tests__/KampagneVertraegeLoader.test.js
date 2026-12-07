import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { loadKampagneVertraege } from '../modules/kampagne/kampagneVertraegeLoader.js';

function matchOr(row, expr) {
  return expr.split(',').some((part) => {
    const [col, op, val] = part.split('.');
    if (op === 'eq') return row[col] === val;
    if (op === 'is' && val === 'null') return row[col] == null;
    return false;
  });
}

function passt(row, filters) {
  return filters.every((filter) => {
    if (filter.op === 'eq') return row[filter.col] === filter.val;
    if (filter.op === 'in') return filter.val.includes(row[filter.col]);
    if (filter.op === 'or') return matchOr(row, filter.expr);
    return true;
  });
}

function createDb({ kooperationen, vertraege, junction }) {
  const tabellen = { kooperationen, vertraege, vertrag_kooperation: junction };
  return {
    from(table) {
      const filters = [];
      const api = {
        select() { return api; },
        eq(col, val) { filters.push({ op: 'eq', col, val }); return api; },
        in(col, val) { filters.push({ op: 'in', col, val }); return api; },
        or(expr) { filters.push({ op: 'or', expr }); return api; },
        order() { return api; },
        then(resolve, reject) {
          const rows = (tabellen[table] || []).filter((row) => passt(row, filters));
          return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
        }
      };
      return api;
    }
  };
}

const kooperationen = [
  { id: 'koop-carmela', produktion_id: 'seat', briefing_id: null, kampagne_id: 'seat-k' },
  { id: 'koop-linie-b', produktion_id: 'seat', briefing_id: 'linie-b', kampagne_id: 'seat-k' }
];

const vertraege = [
  { id: 'v-carmela', name: 'UGC Carmela', kampagne_id: 'seat-k', produktion_id: null, kooperation_id: 'koop-carmela', created_at: '2026-10-21' },
  { id: 'v-ohne-koop', name: 'Rahmen', kampagne_id: 'seat-k', produktion_id: 'seat', kooperation_id: null, created_at: '2026-10-01' },
  { id: 'v-linie-b', name: 'Linie B', kampagne_id: 'seat-k', produktion_id: null, kooperation_id: 'koop-linie-b', created_at: '2026-09-01' },
  { id: 'v-geteilt', name: 'Geteilt', kampagne_id: 'seat-k', produktion_id: 'coffee', kooperation_id: 'koop-woanders', created_at: '2026-08-01' },
  { id: 'v-fremd', name: 'Fremd', kampagne_id: 'andere', produktion_id: 'andere-p', kooperation_id: 'koop-fremd', created_at: '2026-11-01' }
];

const junction = [
  { vertrag_id: 'v-carmela', kooperation_id: 'koop-carmela' },
  { vertrag_id: 'v-geteilt', kooperation_id: 'koop-carmela' }
];

function db() {
  return createDb({ kooperationen, vertraege, junction });
}

describe('Verträge einer Produktion', () => {
  it('zeigt den Vertrag einer Kooperation, auch wenn dem Vertrag die Produktion fehlt', async () => {
    const rows = await loadKampagneVertraege({
      kampagneId: 'seat-k',
      produktionId: 'seat',
      linien: []
    }, db());

    expect(rows.map((row) => row.id)).toEqual(['v-carmela', 'v-ohne-koop', 'v-linie-b', 'v-geteilt']);
  });

  it('zeigt bei einer Linie nur Verträge, die eine Kooperation dieser Linie decken', async () => {
    const rows = await loadKampagneVertraege({
      kampagneId: 'seat-k',
      produktionId: 'seat',
      linien: [{ id: 'linie-a' }, { id: 'linie-b' }],
      linieId: 'linie-b',
      linieAlle: false
    }, db());

    expect(rows.map((row) => row.id)).toEqual(['v-carmela', 'v-linie-b', 'v-geteilt']);
  });

  it('fragt den echten Client nach der Kooperation, wenn die Produktion am Vertrag fehlt', async () => {
    const urls = [];
    const fetchMock = async (url) => {
      const text = String(url);
      urls.push(text);
      let body = [];
      if (text.includes('/kooperationen?')) body = [{ id: 'koop-carmela' }];
      if (text.includes('/vertraege?') && text.includes('kooperation_id=in.')) {
        body = [{ id: 'v-carmela', name: 'UGC Carmela', created_at: '2026-10-21', kooperation_id: 'koop-carmela', produktion_id: null, kampagne_id: 'seat-k' }];
      }
      if (text.includes('/vertrag_kooperation?')) body = [];
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    const db = createClient('http://localhost', 'public-anon-key', { global: { fetch: fetchMock } });
    const rows = await loadKampagneVertraege({
      kampagneId: 'seat-k',
      produktionId: 'seat',
      linien: []
    }, db);
    expect(rows.map((row) => row.id)).toEqual(['v-carmela']);
    expect(urls.some((url) => url.includes('kooperation_id=in.'))).toBe(true);
  });
});
