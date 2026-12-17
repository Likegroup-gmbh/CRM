import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderItemsTable } from '../modules/strategie/StrategieDetailRenderer.js';
import { schnellInsert } from '../modules/strategie/konzeptSchnellerfassung.js';
import { konzeptTitelVon, konzeptStrukturBasis } from '../modules/strategie/konzeptZellen.js';

function detailStub(overrides = {}) {
  return {
    isKunde: false,
    canEdit: true,
    canCreate: true,
    strategieId: 's1',
    hiddenColumns: [],
    customColumns: null,
    items: [],
    getTeilbereicheFromStrategie: () => ['A'],
    ...overrides
  };
}

const parse = (html) => new DOMParser().parseFromString(html, 'text/html');
const rowIds = (doc) => [...doc.querySelectorAll('tr.item-row')].map((row) => row.dataset.itemId);

beforeEach(() => {
  window.isGastReadonly = () => false;
  window.ActionsDropdown = { getHeroIcon: () => '' };
});

afterEach(() => {
  delete window.permissionSystem;
});

describe('Konzept-Tabelle O4: Kopf und Schnellerfassung', () => {
  it('zeigt die O4-Spalten in Reihenfolge, Schnellerfassung mit gleicher Zellenzahl', () => {
    const doc = parse(renderItemsTable(detailStub({ items: [{ id: 'a', teilbereich: 'A' }] })));
    const kopf = [...doc.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    expect(kopf).toEqual(['', 'Nr.', 'Creator', 'Konzept', 'Hook', 'Beschreibung', 'Produkt', 'Kundenfeedback', 'Entscheidung', '']);
    const schnell = doc.querySelector('tbody.konzept-schnell-body tr.konzept-schnell-zeile');
    expect(schnell.children).toHaveLength(kopf.length);
    expect(schnell.querySelector('[data-schnell-feld="titel"]')).toBeTruthy();
    expect(schnell.querySelector('td.col-entscheidung .konzept-schnell-anlegen').disabled).toBe(true);
    expect(Number(doc.querySelector('.category-header-cell').getAttribute('colspan'))).toBe(kopf.length);
  });

  it('zeigt Kunden weder Schnellerfassung noch Auswahl', () => {
    const doc = parse(renderItemsTable(detailStub({ isKunde: true, items: [{ id: 'a' }] })));
    expect(doc.querySelector('.konzept-schnell-zeile')).toBeNull();
    expect(doc.querySelector('.col-auswahl')).toBeNull();
  });

  it('rendert ohne Konzepte trotzdem die Tabelle mit Schnellerfassung', () => {
    const doc = parse(renderItemsTable(detailStub()));
    expect(doc.querySelector('.konzept-schnell-zeile')).toBeTruthy();
    expect(doc.querySelector('.konzept-hinweis').textContent).toContain('Noch keine Konzepte');
  });
});

describe('Konzept-Tabelle O4: Creator-Läufe', () => {
  it('fasst denselben Creator direkt untereinander zu einer Zelle zusammen', () => {
    const items = [
      { id: 'a', creator_name: 'Mia' },
      { id: 'b', creator_name: 'mia' },
      { id: 'c', creator_name: 'Tom' }
    ];
    const doc = parse(renderItemsTable(detailStub({ items, getTeilbereicheFromStrategie: () => [] })));
    const [a, b, c] = ['a', 'b', 'c'].map((id) => doc.querySelector(`tr[data-item-id="${id}"]`));
    expect(a.classList.contains('is-creator-ende')).toBe(false);
    expect(b.classList.contains('is-creator-folge')).toBe(true);
    expect(b.classList.contains('is-creator-ende')).toBe(true);
    expect(b.querySelector('td.col-creator').textContent.trim()).toBe('');
    expect(c.classList.contains('is-creator-folge')).toBe(false);
  });

  it('verbindet Zeilen ohne Creator nie', () => {
    const doc = parse(renderItemsTable(detailStub({ items: [{ id: 'a' }, { id: 'b' }], getTeilbereicheFromStrategie: () => [] })));
    expect(doc.querySelectorAll('tr.is-creator-folge')).toHaveLength(0);
  });
});

describe('Konzept-Tabelle O4: Status-Reiter und Kategorie-Fortschritt', () => {
  const items = [
    { id: 'offen', teilbereich: 'A' },
    { id: 'frei', teilbereich: 'A', skript_freigabe: true },
    { id: 'nein', teilbereich: 'A', nicht_umsetzen: true }
  ];

  it('zeigt standardmäßig nur offene Konzepte und zählt je Reiter', () => {
    const doc = parse(renderItemsTable(detailStub({ items })));
    expect(rowIds(doc)).toEqual(['offen']);
    const tabs = Object.fromEntries([...doc.querySelectorAll('[data-konzept-status-tab]')]
      .map((btn) => [btn.dataset.konzeptStatusTab, btn.querySelector('.tab-count').textContent]));
    expect(tabs).toEqual({ offen: '1', prio_1: '0', prio_2: '0', alle: '3', freigegeben: '1', nicht_umsetzen: '1' });
    expect(doc.querySelector('[data-konzept-status-tab="offen"]').classList.contains('active')).toBe(true);
  });

  it('behält im Reiter Offen gerade entschiedene Zeilen', () => {
    const doc = parse(renderItemsTable(detailStub({ items, _entschiedenBehalten: new Set(['frei']) })));
    expect(rowIds(doc)).toEqual(['offen', 'frei']);
  });

  it('stellt in Alle „Nicht umsetzen“ als rote Gruppe ans Ende', () => {
    const doc = parse(renderItemsTable(detailStub({ items, _konzeptStatusTab: 'alle' })));
    expect(rowIds(doc)).toEqual(['offen', 'frei', 'nein']);
    const gruppe = doc.querySelector('tr[data-abgelehnt-group="true"]');
    expect(gruppe.nextElementSibling.dataset.itemId).toBe('nein');
  });

  it('zeigt „N von M freigegeben“ ohne Nicht umsetzen und den Knopf für offene', () => {
    const doc = parse(renderItemsTable(detailStub({ items })));
    const band = doc.querySelector('tr.category-header-row--band[data-kategorie="A"]');
    expect(band.querySelector('.category-fortschritt').textContent).toBe('1 von 2 freigegeben');
    expect(band.querySelector('.konzept-alle-freigeben')).toBeTruthy();
  });
});

describe('Konzept-Tabelle O4: Zellen', () => {
  it('liest den Titel aus der ersten Zeile des Altbestands', () => {
    const item = { id: 'a', beschreibung: 'Mein Titel\nweiter im Text' };
    expect(konzeptTitelVon(item)).toBe('Mein Titel');
    expect(konzeptStrukturBasis(item)).toEqual({ titel: 'Mein Titel', hauptteil: 'weiter im Text' });
  });

  it('zeigt Hook-Varianten zugeklappt als Zähler und aufgeklappt als Felder', () => {
    const item = { id: 'a', beschreibung_struktur: { titel: 'T', hook: 'H' }, hook_varianten: ['V1', 'V2'] };
    const zu = parse(renderItemsTable(detailStub({ items: [item] })));
    expect(zu.querySelector('.konzept-varianten-toggle').textContent).toContain('+2 Varianten');
    expect(zu.querySelector('.konzept-variante')).toBeNull();

    const auf = parse(renderItemsTable(detailStub({ items: [item], _offeneVarianten: new Set(['a']) })));
    const felder = [...auf.querySelectorAll('.konzept-variante textarea')];
    expect(felder.map((f) => f.value)).toEqual(['V1', 'V2']);
    expect(auf.querySelector('.konzept-variante__label').textContent).toBe('Variante 2');
  });

  it('markiert die aktive Entscheidung und schreibt die Meta-Zeile', () => {
    const item = { id: 'a', skript_freigabe: true, entscheidung_von_name: 'Lea', entscheidung_am: '2026-12-03T10:00:00Z' };
    const doc = parse(renderItemsTable(detailStub({ items: [item], _konzeptStatusTab: 'alle' })));
    const aktiv = doc.querySelector('.konzept-segment__option.is-aktiv');
    expect(aktiv.dataset.entscheidung).toBe('freigegeben');
    expect(doc.querySelector('.konzept-entscheidung__meta').textContent).toBe('Lea · 03.12.');
  });

  it('zeigt Feedback-Verlauf mit Altbestand-Anmerkung und Eingabe', () => {
    const item = { id: 'a', kunde_anmerkung: 'Alt', kunde_anmerkung_author_name: 'Kunde K' };
    const feedbackByItem = new Map([['a', [{ id: 'f1', strategie_item_id: 'a', author_name: 'Max', ist_kunde: true, text: 'Neu', created_at: '2026-12-01T09:00:00Z' }]]]);
    const doc = parse(renderItemsTable(detailStub({ items: [item], feedbackByItem })));
    const texte = [...doc.querySelectorAll('.konzept-feedback__text')].map((el) => el.textContent);
    expect(texte).toEqual(['Alt', 'Neu']);
    expect(doc.querySelector('.konzept-feedback__tag--offen').textContent).toBe('2 Kunden-Feedback');
    expect(doc.querySelector('.konzept-feedback-input[data-item-id="a"]')).toBeTruthy();
  });
});

describe('Schnellerfassung: Insert', () => {
  it('schreibt Titel und Hook als Struktur, Beschreibung als Kurzbeschreibung, ans Ende', () => {
    const detail = detailStub({ items: [{ id: 'x', sortierung: 4 }] });
    const payload = schnellInsert(detail, { titel: ' Idee ', hook: 'Hook', beschreibung: 'Text', produkt: { id: 'p1' } });
    expect(payload).toMatchObject({
      strategie_id: 's1',
      sortierung: 5,
      kurzbeschreibung: 'Text',
      produkt_id: 'p1',
      beschreibung_struktur: { titel: 'Idee', hook: 'Hook' },
      beschreibung_quelle: 'user'
    });
    expect(payload.beschreibung).toContain('Idee');
  });
});
