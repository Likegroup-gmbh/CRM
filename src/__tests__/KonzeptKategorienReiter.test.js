// Konzept-Tabelle: Der Reiter (Offen, Alle, ...) filtert nur die Anzeige.
// Die Zuordnung zur Kategorie bleibt, und eine Kategorie, die nur wegen des Reiters leer
// aussieht, sagt das, statt „Videos hierher ziehen“ zu zeigen.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderItemsTable } from '../modules/strategie/StrategieDetailRenderer.js';
import { setzeStatusTab } from '../modules/strategie/konzeptStatusTabs.js';
import { strategieService } from '../modules/strategie/StrategieService.js';

const KATEGORIEN = ['Mobilfunk', 'Moments Deal'];

function items() {
  return [
    { id: 'm1', teilbereich: 'Mobilfunk', skript_freigabe: true },
    { id: 'm2', teilbereich: 'Mobilfunk', skript_freigabe: true },
    { id: 'd1', teilbereich: 'Moments Deal', nicht_umsetzen: true },
    { id: 'o1' },
    { id: 'o2', teilbereich: 'Moments Deal' }
  ];
}

function detailStub(tab, liste = items(), kategorien = KATEGORIEN) {
  return {
    isKunde: false,
    canEdit: true,
    canCreate: true,
    strategieId: 's1',
    hiddenColumns: [],
    customColumns: null,
    items: liste,
    _konzeptStatusTab: tab,
    getTeilbereicheFromStrategie: () => kategorien,
    leereAuswahl: vi.fn(),
    rerenderItemsTable: vi.fn()
  };
}

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const band = (doc, name) => doc.querySelector(`tr.category-header-row[data-kategorie="${name}"]`);
const hinweis = (doc, name) => band(doc, name).querySelector('.category-empty-hint')?.textContent ?? null;
const zeilen = (doc) => [...doc.querySelectorAll('tr.item-row')].map((tr) => tr.dataset.itemId);

beforeEach(() => {
  window.isGastReadonly = () => false;
  window.ActionsDropdown = { getHeroIcon: () => '' };
});

describe('Kategorie-Band im Reiter, der ihre Konzepte ausblendet', () => {
  it('sagt, dass die Konzepte in anderen Reitern stehen, statt „Videos hierher ziehen“', () => {
    const doc = parse(renderItemsTable(detailStub()));

    // gruppiert: erst die Kategorien in ihrer Reihenfolge, „Ohne Kategorie“ zuletzt
    expect(zeilen(doc)).toEqual(['o2', 'o1']);
    expect(band(doc, 'Mobilfunk').querySelector('.category-count').textContent).toBe('0');
    expect(hinweis(doc, 'Mobilfunk')).toBe('2 in anderen Reitern, sichtbar unter „Alle“');
    expect(band(doc, 'Mobilfunk').querySelector('.category-fortschritt').textContent).toContain('2 von 2 freigegeben');
  });

  it('zählt auch abgelehnte Konzepte mit, die der Reiter Offen ausblendet', () => {
    const liste = [{ id: 'd1', teilbereich: 'Moments Deal', nicht_umsetzen: true }, { id: 'o1', teilbereich: 'Mobilfunk' }];
    const doc = parse(renderItemsTable(detailStub('offen', liste)));

    expect(hinweis(doc, 'Moments Deal')).toBe('1 in anderen Reitern, sichtbar unter „Alle“');
  });

  it('zeigt eine wirklich leere Kategorie weiter mit „Videos hierher ziehen“', () => {
    const doc = parse(renderItemsTable(detailStub('offen', [{ id: 'o1', teilbereich: 'Mobilfunk' }])));

    expect(hinweis(doc, 'Moments Deal')).toBe('Videos hierher ziehen');
  });

  it('hat unter „Alle“ keinen Hinweis nötig: die Konzepte stehen in ihrer Kategorie', () => {
    const doc = parse(renderItemsTable(detailStub('alle')));

    expect(hinweis(doc, 'Mobilfunk')).toBeNull();
    expect(band(doc, 'Mobilfunk').querySelector('.category-count').textContent).toBe('2');
    expect(zeilen(doc)).toEqual(expect.arrayContaining(['m1', 'm2', 'o2']));
    expect(zeilen(doc)).toHaveLength(5);
  });

  it('gilt auch für „Ohne Kategorie“', () => {
    const doc = parse(renderItemsTable(detailStub('offen', [{ id: 'f1', skript_freigabe: true }, { id: 'a', teilbereich: 'Mobilfunk' }])));

    expect(hinweis(doc, 'Ohne Kategorie')).toBe('1 in anderen Reitern, sichtbar unter „Alle“');
  });
});

describe('Reiterwechsel ändert keine Zuordnung', () => {
  it('lässt Kategorie und Entscheidung jedes Konzepts stehen und schreibt nichts', () => {
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const sortieren = vi.spyOn(strategieService, 'updateItemsSortierungWithTeilbereich').mockResolvedValue();
    const detail = detailStub();
    const vorher = JSON.stringify(detail.items);

    for (const tab of ['alle', 'freigegeben', 'nicht_umsetzen', 'offen']) {
      setzeStatusTab(detail, tab);
      renderItemsTable(detail);
    }

    expect(JSON.stringify(detail.items)).toBe(vorher);
    expect(update).not.toHaveBeenCalled();
    expect(sortieren).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
