import { describe, it, expect } from 'vitest';
import { usableFilters } from '../core/filterColumn/usableFilters.js';

const status = {
  id: 'status', type: 'multiSelect', get: (row) => row.status,
  options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]
};
const skript = { id: 'skript', type: 'boolean', get: (row) => row.skript };
const erstellt = { id: 'erstellt', type: 'dateRange', get: (row) => row.created_at };
const ids = (filters) => filters.map((filter) => filter.id);

describe('usableFilters', () => {
  it('behält nur Optionen, die vorkommen, und lässt Filter mit weniger als zwei weg', () => {
    const [ergebnis] = usableFilters([status], [{ status: 'a' }, { status: 'b' }, { status: 'a' }]);
    expect(ergebnis.options.map((option) => option.value)).toEqual(['a', 'b']);
    expect(usableFilters([status], [{ status: 'a' }, { status: 'a' }])).toEqual([]);
  });

  it('Ja/Nein braucht beide Werte', () => {
    expect(ids(usableFilters([skript], [{ skript: true }, { skript: false }]))).toEqual(['skript']);
    expect(usableFilters([skript], [{ skript: true }, { skript: true }])).toEqual([]);
  });

  it('Datum unterscheidet nach Tagen, nicht nach Uhrzeit', () => {
    const gleicherTag = [{ created_at: '2026-09-23T08:00:00Z' }, { created_at: '2026-09-23T17:30:00Z' }];
    expect(usableFilters([erstellt], gleicherTag)).toEqual([]);
    expect(ids(usableFilters([erstellt], [...gleicherTag, { created_at: '2026-09-24T08:00:00Z' }]))).toEqual(['erstellt']);
  });

  it('aktive Filter und Filter ohne get bleiben stehen', () => {
    const frei = { id: 'frei', type: 'text', match: () => true };
    const ergebnis = usableFilters([status, frei], [{ status: 'a' }], { status: ['a'] });
    expect(ids(ergebnis)).toEqual(['status', 'frei']);
  });
});
