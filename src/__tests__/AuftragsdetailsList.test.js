import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuftragsdetailsList } from '../modules/auftrag/AuftragsdetailsList.js';
import { createAuftragsdetailsTableFilter } from '../modules/auftrag/auftragsdetailsFilterSpalte.js';

function createAuftragDetailsQueryResult(data, count = data.length) {
  const query = {
    _result: { data, error: null, count },
    select: vi.fn(() => query),
    order: vi.fn(() => query),
    range: vi.fn(() => query),
    eq: vi.fn(() => query),
    in: vi.fn(() => query),
    then: (resolve) => resolve(query._result)
  };
  return query;
}

describe('AuftragsdetailsList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.currentUser = { rolle: 'admin' };
    document.body.innerHTML = '';
    window.content = document.createElement('div');
    document.body.appendChild(window.content);
    window.setHeadline = vi.fn();
    window.setContentSafely = vi.fn((element, html) => {
      element.innerHTML = html;
    });
  });

  it('sucht über alle Zeilen und blättert im Browser', async () => {
    window.currentUser = { rolle: 'kunde' };
    const list = new AuftragsdetailsList();
    list.listViewMode = 'list';
    list.searchQuery = 'alpha';
    list.pagination.itemsPerPage = 1;
    list._allDetails = [
      { id: '1', auftrag: { auftragsname: 'Alpha 1', po: 'PO-1' } },
      { id: '2', auftrag: { auftragsname: 'Beta', po: 'PO-2' } },
      { id: '3', auftrag: { auftragsname: 'Alpha 2', po: 'PO-3' } }
    ];
    await list.render();

    await list.updateItemsPage();

    expect(list.pagination.totalCount).toBe(2);
    expect([...window.content.querySelectorAll('tbody tr')].map((tr) => tr.dataset.id)).toEqual(['1']);
  });

  it('rendert Auftrag als erste Inhaltsspalte und entfernt Titel', async () => {
    const list = new AuftragsdetailsList();

    await list.render();

    const headers = [...window.content.querySelectorAll('thead th')]
      .map((header) => {
        const kopie = header.cloneNode(true);
        kopie.querySelectorAll('.card-hint').forEach((hint) => hint.remove());
        return kopie.textContent.trim();
      })
      .filter(Boolean);

    expect(headers).toEqual([
      'Auftrag',
      'Unternehmen',
      'Marke',
      'PO intern',
      'Status',
      'Rechnungen gestellt',
      'Start',
      'Ende',
      'Erstellt am',
      'Erstellt von',
      'Aktionen'
    ]);
    expect(headers).not.toContain('Titel');
    const kopf = window.content.querySelector('th.col-ad-rechnungen');
    expect(kopf.querySelector('.card-hint')).not.toBeNull();
    expect(kopf.querySelectorAll('.card-hint-tooltip .kennzahl-legende li')).toHaveLength(4);
  });

  it('blendet die Rechnungsampel für Kunden aus', async () => {
    window.currentUser = { rolle: 'kunde' };
    const list = new AuftragsdetailsList();

    await list.render();

    const headers = [...window.content.querySelectorAll('thead th')]
      .map((header) => header.textContent.trim())
      .filter(Boolean);

    expect(headers).not.toContain('Rechnungen gestellt');
    expect(headers).toContain('PO extern');
    expect(window.content.querySelector('tbody td').getAttribute('colspan')).toBe('8');
  });

  it('setzt in der Zeile die Farbe aus den geladenen Rechnungen', async () => {
    const list = new AuftragsdetailsList();
    await list.render();

    const tabellen = {
      kampagne: [{ id: 'ka1', auftrag_id: 'a1' }],
      kooperationen: [{ id: 'k1', kampagne_id: 'ka1', einkaufspreis_netto: 1000 }],
      rechnung: [],
    };
    window.supabase = {
      from(table) {
        const alle = tabellen[table] || [];
        const query = {
          zeilen: alle,
          select: () => query,
          order: () => query,
          in: (spalte, ids) => {
            query.zeilen = alle.filter((row) => ids.includes(row[spalte]));
            return query;
          },
          range: (von, bis) => Promise.resolve({
            data: query.zeilen.slice(von, bis + 1),
            error: null,
            count: query.zeilen.length,
          }),
        };
        return query;
      },
    };

    list.listViewMode = 'list';
    list._allDetails = [{
      id: 'd1',
      auftrag_id: 'a1',
      auftrag: { auftragsname: 'Ninja Spot', status: 'Beauftragt' },
    }];
    await list.updateItemsPage();

    const punkt = window.content.querySelector('.col-ad-rechnungen .rechnungs-ampel');
    expect(punkt.getAttribute('title')).toBe('1 Kooperation, noch keine Rechnung');
    expect(punkt.querySelector('.auftrag-ampel__dot').getAttribute('style')).toContain('var(--error-500)');
  });

  it('zeigt im Grid Unternehmen-Karten mit Anzahl und Ansicht-Toggle', async () => {
    const list = new AuftragsdetailsList();
    list._allDetails = [
      { id: '1', auftrag: { unternehmen: { id: 'u1', firmenname: 'Alpha AG' }, marke: { id: 'm1', markenname: 'A1' } } },
      { id: '2', auftrag: { unternehmen: { id: 'u1', firmenname: 'Alpha AG' }, marke: null } },
      { id: '3', auftrag: { unternehmen: { id: 'u2', firmenname: 'Beta GmbH' }, marke: null } }
    ];

    await list.loadAndRender();

    const cards = [...window.content.querySelectorAll('#companies-grid .folder-card')];
    expect(cards.map((c) => c.querySelector('.folder-name').textContent)).toEqual(['Alpha AG', 'Beta GmbH']);
    expect(cards.map((c) => c.querySelector('.folder-count').textContent)).toEqual([
      '2 Auftragsdetails',
      '1 Auftragsdetail'
    ]);
    expect(window.content.querySelector('#btn-view-grid').classList.contains('active')).toBe(true);
    expect(window.content.querySelector('#btn-view-list').classList.contains('active')).toBe(false);
  });

  it('überspringt die Marken-Ebene, wenn ein Unternehmen nur Details ohne Marke hat', async () => {
    const list = new AuftragsdetailsList();
    list._allDetails = [
      { id: '3', auftrag: { unternehmen: { id: 'u2', firmenname: 'Beta GmbH' }, marke: null } }
    ];
    list.viewMode = 'brands';
    list.currentUnternehmenId = 'u2';
    list.currentUnternehmenName = 'Beta GmbH';

    await list.loadAndRender();

    expect(list.viewMode).toBe('items');
    expect(list._ohneMarke).toBe(true);
    expect(list.currentItems.map((d) => d.id)).toEqual(['3']);
  });

  it('wechselt mit dem Toggle auf die flache Liste und zeigt dort den Toggle aktiv', async () => {
    const list = new AuftragsdetailsList();
    list.loadAndRender = vi.fn();

    list.setListViewMode('list');

    expect(list.listViewMode).toBe('list');
    expect(list.viewMode).toBe('companies');
    expect(list.loadAndRender).toHaveBeenCalledTimes(1);

    await list.render();

    expect(window.content.querySelector('#btn-view-list').classList.contains('active')).toBe(true);
    expect(window.content.querySelector('#btn-view-grid').classList.contains('active')).toBe(false);
    expect(window.content.querySelector('table.data-table')).not.toBeNull();
  });

  it('lädt alle Zeilen in Batches, die Suche greift erst im Browser', async () => {
    const list = new AuftragsdetailsList();
    list.searchQuery = 'alpha';
    const query = createAuftragDetailsQueryResult([
      { id: '1', auftrag: { auftragsname: 'Beta' } }
    ]);
    window.supabase = { from: vi.fn(() => query) };

    const rows = await list.loadAllDetails();

    expect(rows).toHaveLength(1);
    expect(query.range).toHaveBeenCalledWith(0, 999);
    expect(query.select.mock.calls[0][0]).not.toContain('titel');
  });

  it('zeigt für interne Nutzer den Filter-Button und die Filterspalte, für Kunden nicht', async () => {
    const list = new AuftragsdetailsList();
    list.tableFilter = createAuftragsdetailsTableFilter(list);
    await list.render();
    expect(window.content.querySelector('#ad-filter-toggle')).not.toBeNull();
    expect(window.content.querySelector('[data-filter-layout="ad"] .filter-column')).not.toBeNull();
    expect(window.content.querySelector('#filter-dropdown-container')).toBeNull();

    window.currentUser = { rolle: 'kunde' };
    const kunde = new AuftragsdetailsList();
    await kunde.render();
    expect(window.content.querySelector('#ad-filter-toggle')).toBeNull();
  });
});
