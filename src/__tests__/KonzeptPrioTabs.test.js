import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { renderItemsTable, rerenderItemsTable } from '../modules/strategie/StrategieDetailRenderer.js';
import { syncKonzeptTableFilter } from '../modules/strategie/strategieFilterSpalte.js';
import {
  KONZEPT_PRIO_TABS,
  STANDARD_PRIO_REITER,
  bindKonzeptPrioTabs,
  itemImPrioReiter,
  konzeptPrioTabCounts,
  oeffneReiterFuerNeueIdee,
  renderKonzeptPrioTabs
} from '../modules/strategie/strategiePrioTabs.js';

const items = [
  { id: 'offen', teilbereich: 'Hooks' },
  { id: 'p1', teilbereich: 'Hooks', prio_1: true },
  { id: 'p2', teilbereich: 'Hooks', prio_2: true },
  { id: 'nein', teilbereich: 'Hooks', nicht_umsetzen: true },
  { id: 'beide', teilbereich: 'Hooks', prio_1: true, nicht_umsetzen: true },
  { id: 'ki', ist_vorschlag: true, beschreibung: 'Vorschlag' }
];

function detailStub(overrides = {}) {
  return {
    isKunde: false,
    canEdit: true,
    hiddenColumns: [],
    customColumns: null,
    items: items.map((item) => ({ ...item })),
    getTeilbereicheFromStrategie: () => ['Hooks'],
    ...overrides
  };
}

function parse(html) {
  return new DOMParser().parseFromString(html, 'text/html');
}

const rowIds = (html) => [...parse(html).querySelectorAll('tr.item-row')].map((row) => row.dataset.itemId);

beforeEach(() => {
  window.isGastReadonly = () => false;
  window.isKunde = () => false;
  window.ActionsDropdown = { getHeroIcon: () => '' };
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Konzept-Prio-Reiter', () => {
  it('reiht Offen, Prio 1, Prio 2, Nicht umsetzen und Alle, und öffnet mit Offen', () => {
    expect(KONZEPT_PRIO_TABS.map((tab) => tab.label)).toEqual([
      'Offen', 'Prio 1', 'Prio 2', 'Nicht umsetzen', 'Alle'
    ]);
    expect(STANDARD_PRIO_REITER).toBe('offen');
    expect(KONZEPT_PRIO_TABS[0].key).toBe(STANDARD_PRIO_REITER);
  });

  it('legt jede Idee in genau einen Reiter, Nicht umsetzen schlägt Prio 1, Alle zeigt alles', () => {
    expect(itemImPrioReiter({ id: 'x' }, 'offen')).toBe(true);
    expect(itemImPrioReiter({ prio_1: true }, 'prio_1')).toBe(true);
    expect(itemImPrioReiter({ prio_1: true }, 'offen')).toBe(false);
    expect(itemImPrioReiter({ prio_2: true }, 'prio_2')).toBe(true);
    expect(itemImPrioReiter({ nicht_umsetzen: true }, 'nicht_umsetzen')).toBe(true);
    expect(itemImPrioReiter({ prio_1: true, nicht_umsetzen: true }, 'nicht_umsetzen')).toBe(true);
    expect(itemImPrioReiter({ prio_1: true, nicht_umsetzen: true }, 'prio_1')).toBe(false);
    expect(itemImPrioReiter({ nicht_umsetzen: true }, 'alle')).toBe(true);
    expect(itemImPrioReiter({ prio_1: true }, undefined)).toBe(true);
  });

  it('zählt Vorschläge als Offen und Alle als Summe', () => {
    const counts = konzeptPrioTabCounts(detailStub());
    expect(counts).toEqual({ offen: 2, prio_1: 1, prio_2: 1, nicht_umsetzen: 2, alle: 6 });
  });

  it('rendert die Reiter im Monatsblatt-Stil mit Zähler, Offen ist aktiv', () => {
    const doc = parse(renderKonzeptPrioTabs(detailStub({ prioTab: 'offen' })));
    const nav = doc.querySelector('.konzept-prio-tabs');
    expect(nav.classList.contains('tab-navigation--liste')).toBe(true);
    expect(nav.classList.contains('monatsblatt-tabs')).toBe(true);
    expect([...nav.querySelectorAll('.tab-button')].map((btn) => btn.dataset.konzeptTab)).toEqual([
      'offen', 'prio_1', 'prio_2', 'nicht_umsetzen', 'alle'
    ]);
    expect(nav.querySelector('.tab-button.active').dataset.konzeptTab).toBe('offen');
    expect(nav.querySelector('[data-konzept-tab-count="prio_1"]').textContent).toBe('1');
    expect(nav.querySelector('[data-konzept-tab-count="alle"]').textContent).toBe('6');
  });

  it('zeigt ohne gesetzten Reiter weiterhin alle Zeilen', () => {
    expect(rowIds(renderItemsTable(detailStub()))).toEqual(['ki', 'offen', 'p1', 'p2', 'nein', 'beide']);
  });

  it('filtert die Tabelle auf den Reiter und blendet leere Kategorien aus', () => {
    const html = renderItemsTable(detailStub({
      prioTab: 'prio_1',
      getTeilbereicheFromStrategie: () => ['Hooks', 'Leer']
    }));
    expect(rowIds(html)).toEqual(['p1']);
    expect(html).toContain('data-kategorie="Hooks"');
    expect(html).not.toContain('data-kategorie="Leer"');
    expect(html).not.toContain('KI-Vorschläge');
  });

  it('lässt Alle auch Nicht umsetzen sehen', () => {
    expect(rowIds(renderItemsTable(detailStub({ prioTab: 'alle' })))).toEqual([
      'ki', 'offen', 'p1', 'p2', 'nein', 'beide'
    ]);
  });

  it('nennt den leeren Reiter, wenn die anderen Ideen woanders liegen', () => {
    const html = renderItemsTable(detailStub({
      prioTab: 'offen',
      items: [{ id: 'p1', teilbereich: 'Hooks', prio_1: true }]
    }));
    expect(html).toContain('Keine Videoideen im Reiter "Offen"');
  });

  it('hängt den Reiter an den Filter-Leerzustand', () => {
    const detail = detailStub({ prioTab: 'prio_1' });
    syncKonzeptTableFilter(detail);
    detail.tableFilter.setValues({ prio: ['prio_2'] });
    expect(renderItemsTable(detail)).toContain('Keine Videoideen für die gewählten Filter im Reiter "Prio 1"');
  });

  it('wechselt den Reiter und zeichnet nur dessen Zeilen', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const detail = detailStub({
      prioTab: 'offen',
      _q: (sel) => root.querySelector(sel),
      _boundEventListeners: new Set(),
      _bindTableEvents: () => {},
      getTeilbereicheFromStrategie: () => []
    });
    detail.rerenderItemsTable = () => rerenderItemsTable(detail);
    root.innerHTML = `
      <div class="konzept-body">${renderItemsTable(detail)}</div>
      <div class="konzept-sticky-foot">${renderKonzeptPrioTabs(detail)}</div>
    `;
    bindKonzeptPrioTabs(detail);

    root.querySelector('[data-konzept-tab="nicht_umsetzen"]').click();

    expect(detail.prioTab).toBe('nicht_umsetzen');
    expect(rowIds(root.innerHTML)).toEqual(['nein', 'beide']);
    expect(root.querySelector('.tab-button.active').dataset.konzeptTab).toBe('nicht_umsetzen');
    expect(root.querySelector('[data-konzept-tab-count="offen"]').textContent).toBe('2');
  });

  it('holt eine neue Idee in den Offen-Reiter, Alle bleibt stehen', () => {
    const aufPrio = { prioTab: 'prio_2' };
    oeffneReiterFuerNeueIdee(aufPrio);
    expect(aufPrio.prioTab).toBe('offen');

    const alle = { prioTab: 'alle' };
    oeffneReiterFuerNeueIdee(alle);
    expect(alle.prioTab).toBe('alle');
  });
});
