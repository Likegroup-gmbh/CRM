import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { strategieService } from '../modules/strategie/StrategieService.js';
import { bindDragAndDropEvents } from '../modules/strategie/StrategieDetailTableEvents.js';
import { gsap } from '../core/animation/gsap.js';

function dragEvent(type) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  event.dataTransfer = { effectAllowed: 'move', setData() {} };
  return event;
}

function detailMit(items) {
  return {
    isKunde: false,
    canEdit: true,
    items,
    _tableEventListeners: new Set(),
    _q: (sel) => document.querySelector(sel),
    _qq: (sel) => [...document.querySelectorAll(sel)],
    _getRoot: () => document.body,
    rerenderItemsTable: vi.fn()
  };
}

function tabelle() {
  document.body.innerHTML = `
    <table class="strategie-items-table">
      <tbody id="items-table-body">
        <tr class="category-header-row" data-kategorie="Hooks"><td>Hooks</td></tr>
        <tr class="item-row draggable" data-item-id="a" draggable="false">
          <td class="col-number"><span class="col-number__index">1</span></td>
          <td class="drag-handle"></td>
        </tr>
        <tr class="item-row draggable" data-item-id="b" draggable="false">
          <td class="col-number"><span class="col-number__index">2</span></td>
          <td class="drag-handle"></td>
        </tr>
        <tr class="category-header-row" data-kategorie="Story"><td>Story</td></tr>
      </tbody>
    </table>`;
}

function raeume(detail) {
  detail?._tableEventListeners.forEach((fn) => fn());
  document.body.innerHTML = '';
}

describe('Konzept-Ziehvorschau', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.toastSystem = { show: vi.fn() };
    vi.spyOn(strategieService, 'updateItemsSortierungWithTeilbereich').mockResolvedValue();
    vi.spyOn(strategieService, 'updateStrategieItem').mockResolvedValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.toastSystem;
  });

  it('speichert die neue Reihenfolge und zeichnet erst nach dem Einrasten neu', async () => {
    const detail = detailMit([
      { id: 'a', teilbereich: 'Hooks' },
      { id: 'b', teilbereich: 'Hooks' }
    ]);
    tabelle();
    bindDragAndDropEvents(detail);

    const [erste, zweite] = document.querySelectorAll('tr.item-row');
    zweite.querySelector('.drag-handle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    zweite.dispatchEvent(dragEvent('dragstart'));
    erste.dispatchEvent(dragEvent('dragover'));
    zweite.dispatchEvent(dragEvent('dragend'));

    expect([...document.querySelectorAll('tr.item-row')].map((row) => row.dataset.itemId)).toEqual(['b', 'a']);
    expect(detail.rerenderItemsTable).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(detail.rerenderItemsTable).toHaveBeenCalledTimes(1);
    });
    expect(detail.items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(detail.items.map((item) => item.teilbereich)).toEqual(['Hooks', 'Hooks']);
    raeume(detail);
  });

  it('rastet die Vorschau in die neue Lücke ein und übernimmt die Nummer', () => {
    window.matchMedia = () => ({ matches: false });
    const gerastet = [];
    const tween = vi.spyOn(gsap, 'to').mockImplementation((el, vars) => {
      gerastet.push(vars.top);
      vars.onComplete?.();
      return { kill() {} };
    });
    const detail = detailMit([
      { id: 'a', teilbereich: 'Hooks' },
      { id: 'b', teilbereich: 'Hooks' }
    ]);
    tabelle();
    bindDragAndDropEvents(detail);

    const table = document.querySelector('table');
    table.querySelectorAll('tr.item-row').forEach((row) => {
      row.getBoundingClientRect = () => {
        const i = [...table.querySelectorAll('tr.item-row')].indexOf(row);
        const top = i * 40;
        return { top, left: 8, width: 400, height: 40, bottom: top + 40, right: 408, x: 8, y: top };
      };
      [...row.children].forEach((cell) => {
        cell.getBoundingClientRect = () => row.getBoundingClientRect();
      });
    });

    const [erste, zweite] = table.querySelectorAll('tr.item-row');
    const start = dragEvent('dragstart');
    start.clientX = 20;
    start.clientY = 50;
    start.dataTransfer.setDragImage = vi.fn();
    zweite.querySelector('.drag-handle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    zweite.dispatchEvent(start);

    const vorschau = document.querySelector('.zeilen-drag-vorschau');
    expect(vorschau).not.toBeNull();
    vorschau.getBoundingClientRect = () => ({ top: 70, left: 8, width: 400, height: 40, bottom: 110, right: 408 });

    const over = dragEvent('dragover');
    over.clientX = 20;
    over.clientY = 10;
    erste.dispatchEvent(over);
    expect(vorschau.querySelector('.col-number__index').textContent).toBe('1');

    zweite.dispatchEvent(dragEvent('dragend'));
    expect(gerastet).toEqual([0]);
    expect(document.querySelector('.zeilen-drag-vorschau')).toBeNull();
    expect(zweite.classList.contains('is-drag-placeholder')).toBe(false);
    tween.mockRestore();
    raeume(detail);
  });

  it('verschiebt auf einen Gruppenkopf die Kategorie, ohne die Reihenfolge zu speichern', async () => {
    const detail = detailMit([
      { id: 'a', teilbereich: 'Hooks' },
      { id: 'b', teilbereich: 'Hooks' }
    ]);
    tabelle();
    bindDragAndDropEvents(detail);

    const erste = document.querySelector('[data-item-id="a"]');
    const kopf = document.querySelector('[data-kategorie="Story"]');
    erste.querySelector('.drag-handle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    erste.dispatchEvent(dragEvent('dragstart'));
    kopf.dispatchEvent(dragEvent('drop'));
    erste.dispatchEvent(dragEvent('dragend'));

    expect(strategieService.updateItemsSortierungWithTeilbereich).not.toHaveBeenCalled();
    await vi.waitFor(() => {
      expect(strategieService.updateStrategieItem).toHaveBeenCalledWith('a', { teilbereich: 'Story' });
    });
    raeume(detail);
  });
});
