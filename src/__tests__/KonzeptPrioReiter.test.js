// Konzept-Tabelle: Prio 1 und Prio 2 stehen als Reiter in derselben Leiste wie die
// Entscheidung (Offen, Alle, Freigegeben, Nicht umsetzen) und lesen die Prio-Spalte.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderItemsTable } from '../modules/strategie/StrategieDetailRenderer.js';
import { imStatusTab, setzeStatusTab } from '../modules/strategie/konzeptStatusTabs.js';

const items = [
  { id: 'offen', teilbereich: 'Hooks' },
  { id: 'p1', teilbereich: 'Hooks', prio_1: true },
  { id: 'p2', teilbereich: 'Hooks', prio_2: true },
  { id: 'p1frei', teilbereich: 'Hooks', prio_1: true, skript_freigabe: true },
  { id: 'nein', teilbereich: 'Hooks', nicht_umsetzen: true },
  { id: 'beide', teilbereich: 'Hooks', prio_1: true, nicht_umsetzen: true },
  { id: 'ki', ist_vorschlag: true, beschreibung: 'Vorschlag' }
];

function detailStub(tab) {
  return {
    isKunde: false,
    canEdit: true,
    canCreate: true,
    strategieId: 's1',
    hiddenColumns: [],
    customColumns: null,
    items: items.map((item) => ({ ...item })),
    _konzeptStatusTab: tab,
    getTeilbereicheFromStrategie: () => ['Hooks'],
    leereAuswahl: vi.fn(),
    rerenderItemsTable: vi.fn()
  };
}

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const zeilen = (doc) => [...doc.querySelectorAll('tr.item-row')].map((tr) => tr.dataset.itemId);
const reiter = (doc) => Object.fromEntries([...doc.querySelectorAll('[data-konzept-status-tab]')]
  .map((btn) => [btn.dataset.konzeptStatusTab, btn.querySelector('.tab-count').textContent]));

beforeEach(() => {
  window.isGastReadonly = () => false;
  window.ActionsDropdown = { getHeroIcon: () => '' };
});

describe('Prio-Reiter in der Konzept-Leiste', () => {
  it('steht in einer Leiste mit der Entscheidung, Prio direkt hinter Offen', () => {
    const doc = parse(renderItemsTable(detailStub()));
    expect(doc.querySelectorAll('.konzept-status-tabs')).toHaveLength(1);
    expect(Object.keys(reiter(doc))).toEqual(['offen', 'prio_1', 'prio_2', 'alle', 'freigegeben', 'nicht_umsetzen']);
  });

  it('zählt nach der Prio-Spalte: Nicht umsetzen schlägt Prio 1, Freigabe nicht', () => {
    const doc = parse(renderItemsTable(detailStub()));
    expect(reiter(doc)).toMatchObject({ prio_1: '2', prio_2: '1', alle: '6' });
    expect(imStatusTab(items.find((i) => i.id === 'beide'), 'prio_1')).toBe(false);
    expect(imStatusTab(items.find((i) => i.id === 'p1frei'), 'prio_1')).toBe(true);
  });

  it('zeigt im Reiter Prio 1 genau die Prio-1-Konzepte, ohne KI-Vorschläge', () => {
    const doc = parse(renderItemsTable(detailStub('prio_1')));
    expect(zeilen(doc)).toEqual(['p1', 'p1frei']);
    expect(doc.querySelector('[data-konzept-status-tab="prio_1"]').classList.contains('active')).toBe(true);
  });

  it('sagt im leeren Prio-Reiter, dass er leer ist', () => {
    const detail = detailStub('prio_2');
    detail.items = detail.items.filter((i) => i.id !== 'p2');
    const doc = parse(renderItemsTable(detail));
    expect(zeilen(doc)).toEqual([]);
    expect(doc.querySelector('.konzept-hinweis').textContent).toContain('Keine Konzepte im Reiter „Prio 2“');
  });

  it('wechselt per setzeStatusTab auf Prio 2 und zeichnet neu', () => {
    const detail = detailStub();
    setzeStatusTab(detail, 'prio_2');
    expect(detail._konzeptStatusTab).toBe('prio_2');
    expect(detail.rerenderItemsTable).toHaveBeenCalled();
  });
});
