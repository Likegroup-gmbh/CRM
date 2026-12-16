import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { strategieService } from '../modules/strategie/StrategieService.js';
import { ENTSCHEIDUNG, handleEntscheidungKlick, entscheideMehrere } from '../modules/strategie/konzeptEntscheidung.js';
import { speichereKonzeptTextFeld } from '../modules/strategie/konzeptTextFelder.js';
import { handleSortUpdate } from '../modules/strategie/StrategieDetailTableEvents.js';
import { renderItemsTable } from '../modules/strategie/StrategieDetailRenderer.js';

function detailStub(items, overrides = {}) {
  return {
    isKunde: false,
    canEdit: true,
    items,
    rerenderItemsTable: vi.fn(),
    updateItemRow: vi.fn(),
    merkeEntschieden: vi.fn(),
    ...overrides
  };
}

function feld(field, itemId, value, extra = {}) {
  const el = document.createElement('textarea');
  el.dataset.field = field;
  el.dataset.itemId = itemId;
  Object.assign(el.dataset, extra);
  el.value = value;
  return el;
}

beforeEach(() => {
  window.isGastReadonly = () => false;
  window.toastSystem = { show: vi.fn() };
  window.currentUser = { id: 'u1', name: 'Lea', rolle: 'mitarbeiter', zugriffsrechte: null };
  window.ActionsDropdown = { getHeroIcon: () => '' };
});

afterEach(() => {
  vi.restoreAllMocks();
  delete window.toastSystem;
  delete window.currentUser;
  document.body.innerHTML = '';
});

describe('Entscheidung', () => {
  it('Freigeben läuft über die Skript-Freigabe und merkt Name und Datum', async () => {
    const setFreigabe = vi.spyOn(strategieService, 'setSkriptFreigabe').mockResolvedValue(null);
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const item = { id: 'a' };
    const detail = detailStub([item]);

    await handleEntscheidungKlick(detail, 'a', ENTSCHEIDUNG.FREIGEGEBEN);

    expect(setFreigabe).toHaveBeenCalledWith('a', true);
    expect(update).toHaveBeenCalledWith('a', expect.objectContaining({ entscheidung_von_name: 'Lea' }));
    expect(item.skript_freigabe).toBe(true);
    expect(detail.merkeEntschieden).toHaveBeenCalledWith('a');
    expect(detail.rerenderItemsTable).toHaveBeenCalled();
  });

  it('ein Klick auf die aktive Option nimmt die Entscheidung zurück', async () => {
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const item = { id: 'a', nicht_umsetzen: true, entscheidung_von_name: 'Lea' };

    await handleEntscheidungKlick(detailStub([item]), 'a', ENTSCHEIDUNG.NICHT_UMSETZEN);

    expect(update).toHaveBeenCalledWith('a', expect.objectContaining({ nicht_umsetzen: false, entscheidung_von_name: null }));
    expect(item.nicht_umsetzen).toBe(false);
  });

  it('mehrere: zählt Fehlschläge und lässt die Zeilen unverändert', async () => {
    vi.spyOn(strategieService, 'setSkriptFreigabe').mockImplementation(async (id) => {
      if (id === 'b') throw new Error('Zuerst ein Produkt zuordnen.');
      return null;
    });
    vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const items = [{ id: 'a' }, { id: 'b' }];

    const ergebnis = await entscheideMehrere(detailStub(items), ['a', 'b'], ENTSCHEIDUNG.FREIGEGEBEN);

    expect(ergebnis).toEqual({ ok: 1, fehler: 1 });
    expect(items[1].skript_freigabe).toBeUndefined();
  });
});

describe('Textfelder Konzept und Hook', () => {
  it('Titel am Altbestand: zerlegt den Fließtext und leitet die Beschreibung ab', async () => {
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const item = { id: 'a', beschreibung: 'Alter Titel\nRest vom Text' };

    await speichereKonzeptTextFeld(detailStub([item]), feld('beschreibung_struktur.titel', 'a', 'Neuer Titel'));

    const patch = update.mock.calls[0][1];
    expect(patch.beschreibung_struktur).toEqual(expect.objectContaining({ titel: 'Neuer Titel', hauptteil: 'Rest vom Text' }));
    expect(patch.beschreibung.split('\n')[0]).toBe('Neuer Titel');
    expect(patch.beschreibung_quelle).toBe('user');
  });

  it('schreibt nichts, wenn sich der Wert nicht geändert hat', async () => {
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const item = { id: 'a', beschreibung_struktur: { titel: 'T', hook: 'H' } };
    await speichereKonzeptTextFeld(detailStub([item]), feld('beschreibung_struktur.hook', 'a', 'H'));
    expect(update).not.toHaveBeenCalled();
  });

  it('lässt einen gesperrten Hook stehen', async () => {
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const item = { id: 'a', hook_gesperrt: true, beschreibung_struktur: { titel: 'T', hook: 'H' } };
    await speichereKonzeptTextFeld(detailStub([item]), feld('beschreibung_struktur.hook', 'a', 'Anders'));
    expect(update).not.toHaveBeenCalled();
  });

  it('hängt eine neue Variante an und entfernt geleerte', async () => {
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const item = { id: 'a', hook_varianten: ['V1', 'V2'] };
    const detail = detailStub([item], { _neueVariante: 'a' });

    await speichereKonzeptTextFeld(detail, feld('hook_varianten', 'a', 'V3', { varianteIndex: '2' }));
    expect(update).toHaveBeenLastCalledWith('a', { hook_varianten: ['V1', 'V2', 'V3'] });
    expect(detail._neueVariante).toBeNull();

    await speichereKonzeptTextFeld(detail, feld('hook_varianten', 'a', '', { varianteIndex: '0' }));
    expect(update).toHaveBeenLastCalledWith('a', { hook_varianten: ['V2', 'V3'] });
    expect(detail.updateItemRow).toHaveBeenCalledWith('a');
  });

  it('Kunden schreiben keine Konzept-Texte', async () => {
    const update = vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue({});
    const item = { id: 'a' };
    await speichereKonzeptTextFeld(detailStub([item], { isKunde: true }), feld('beschreibung_struktur.titel', 'a', 'X'));
    expect(update).not.toHaveBeenCalled();
  });
});

describe('Sortieren mit Gruppe „Nicht umsetzen“', () => {
  it('lässt abgelehnte Konzepte in ihrer Kategorie', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);
    const items = [
      { id: 'a', teilbereich: 'A' },
      { id: 'b', teilbereich: 'A' },
      { id: 'n', teilbereich: 'A', nicht_umsetzen: true }
    ];
    const detail = detailStub(items, {
      hiddenColumns: [],
      customColumns: null,
      _konzeptStatusTab: 'alle',
      getTeilbereicheFromStrategie: () => ['A'],
      _getRoot: () => root
    });
    root.innerHTML = renderItemsTable(detail);
    const tbody = root.querySelector('#items-table-body');
    tbody.insertBefore(tbody.querySelector('[data-item-id="b"]'), tbody.querySelector('[data-item-id="a"]'));
    const speichern = vi.spyOn(strategieService, 'updateItemsSortierungWithTeilbereich').mockResolvedValue();

    await handleSortUpdate(detail);

    const gespeichert = speichern.mock.calls[0][0];
    expect(gespeichert.map((i) => i.id)).toEqual(['b', 'a', 'n']);
    expect(gespeichert.find((i) => i.id === 'n').teilbereich).toBe('A');
  });
});
