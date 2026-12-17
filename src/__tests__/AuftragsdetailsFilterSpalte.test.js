import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../modules/auftrag/rechnungsAmpelLaden.js', () => ({
  ladeRechnungsAmpeln: vi.fn(async (ids) => new Map(ids.map((id) => [id, { farbe: id === 'a1' ? 'rot' : 'gruen' }])))
}));

import { ladeRechnungsAmpeln } from '../modules/auftrag/rechnungsAmpelLaden.js';
import {
  auftragsdetailsFilterDefs,
  createAuftragsdetailsTableFilter,
  mitFilterParams,
  sichtbareDetails
} from '../modules/auftrag/auftragsdetailsFilterSpalte.js';

const ZEILEN = [
  { id: 'd1', auftrag_id: 'a1', created_at: '2026-11-01', auftrag: { auftragsname: 'Creami', status: 'Beauftragt', start: '2026-12-01' } },
  { id: 'd2', auftrag_id: 'a2', created_at: '2026-12-01', auftrag: { auftragsname: 'Airfryer', status: 'Abgeschlossen', start: '2026-10-01' } },
  { id: 'd3', auftrag_id: 'a3', created_at: '2026-10-01', auftrag: { auftragsname: 'Blender', status: null, start: null } }
];

function neueListe() {
  const list = { isKunde: false, searchQuery: '', _allDetails: ZEILEN, pagination: { currentPage: 3 }, updateItemsPage: vi.fn() };
  list.tableFilter = createAuftragsdetailsTableFilter(list);
  return list;
}

const ids = (rows) => rows.map((row) => row.id);

describe('auftragsdetailsFilterSpalte', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/auftragsdetails');
  });

  it('sortiert ohne Filter nach Neueste zuerst', async () => {
    expect(ids(await sichtbareDetails(neueListe(), ZEILEN))).toEqual(['d2', 'd1', 'd3']);
  });

  it('filtert nach der Farbe der Rechnungsampel', async () => {
    const list = neueListe();
    await sichtbareDetails(list, ZEILEN);
    list.tableFilter.setValues({ rechnungen: ['rot'] });

    expect(ids(await sichtbareDetails(list, ZEILEN))).toEqual(['d1']);
  });

  it('lädt Ampeln je Auftrag nur einmal, bis die Liste neu geladen wird', async () => {
    const list = neueListe();
    await sichtbareDetails(list, ZEILEN);
    await sichtbareDetails(list, ZEILEN);
    expect(ladeRechnungsAmpeln).toHaveBeenCalledTimes(1);

    list._allDetails = [...ZEILEN];
    await sichtbareDetails(list, list._allDetails);
    expect(ladeRechnungsAmpeln).toHaveBeenCalledTimes(2);
  });

  it('nennt den Status wie die Tabelle und zählt leeren Status als Aktiv', () => {
    const status = auftragsdetailsFilterDefs({}, ZEILEN).find((def) => def.id === 'status');
    expect(status.options).toEqual([
      { value: 'Abgeschlossen', label: 'Abgeschlossen' },
      { value: 'Beauftragt', label: 'Aktiv' }
    ]);
  });

  it('kombiniert Status, Suche und Sortierung', async () => {
    const list = neueListe();
    list.tableFilter.setValues({ status: ['Beauftragt'] });
    list.tableFilter.setSort('start');
    expect(ids(await sichtbareDetails(list, ZEILEN))).toEqual(['d1', 'd3']);

    list.searchQuery = 'blend';
    expect(ids(await sichtbareDetails(list, ZEILEN))).toEqual(['d3']);
  });

  it('lädt für Kunden keine Ampeln und filtert nur per Suche', async () => {
    const list = { isKunde: true, searchQuery: 'air', tableFilter: null };
    expect(ids(await sichtbareDetails(list, ZEILEN))).toEqual(['d2']);
    expect(ladeRechnungsAmpeln).not.toHaveBeenCalled();
  });

  it('hängt die Auswahl an die Ordner-URL', () => {
    const list = neueListe();
    list.tableFilter.setValues({ status: ['Beauftragt'] });
    const url = mitFilterParams(list, '/auftragsdetails?unternehmen=u1&marke=m1');
    const params = new URLSearchParams(url.split('?')[1]);
    expect(params.get('unternehmen')).toBe('u1');
    expect(params.get('ad.status')).toBeTruthy();
  });
});
