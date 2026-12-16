import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { creatorAuswahlService } from '../modules/creator-auswahl/CreatorAuswahlService.js';
import { bindDragAndDropEvents, handleSortUpdate } from '../modules/creator-auswahl/CastingDetailTableUx.js';
import { gsap } from '../core/animation/gsap.js';

function dragEvent(type) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  event.dataTransfer = { effectAllowed: 'move', setData() {} };
  return event;
}

function detailMit(items) {
  return {
    items,
    _boundEventListeners: new Set(),
    _q: (sel) => document.querySelector(sel),
    _qq: (sel) => [...document.querySelectorAll(sel)],
    handleKategorieChange: vi.fn(),
    handleSortUpdate
  };
}

function raeume(detail) {
  detail?._boundEventListeners.forEach((fn) => fn());
  document.body.innerHTML = '';
}

describe('Casting-Ziehvorschau', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    window.toastSystem = { show: vi.fn() };
    vi.spyOn(creatorAuswahlService, 'updateItemsSortierungWithKategorie').mockResolvedValue();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete window.toastSystem;
  });

  it('speichert die neue Reihenfolge nach dem Ziehen', async () => {
    const detail = detailMit([
      { id: 'a', sortierung: 0 },
      { id: 'b', sortierung: 1 }
    ]);
    document.body.innerHTML = `
      <table class="creator-pool-table">
        <tbody>
          <tr class="item-row draggable" data-item-id="a" draggable="false">
            <td class="drag-handle"><span class="casting-nr">1</span></td>
          </tr>
          <tr class="item-row draggable" data-item-id="b" draggable="false">
            <td class="drag-handle"><span class="casting-nr">2</span></td>
          </tr>
        </tbody>
      </table>`;
    bindDragAndDropEvents.call(detail);

    const [erste, zweite] = document.querySelectorAll('tr.item-row');
    zweite.querySelector('.drag-handle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    zweite.dispatchEvent(dragEvent('dragstart'));
    erste.dispatchEvent(dragEvent('dragover'));
    zweite.dispatchEvent(dragEvent('dragend'));

    expect([...document.querySelectorAll('tr.item-row')].map((row) => row.dataset.itemId)).toEqual(['b', 'a']);
    await vi.waitFor(() => {
      expect(creatorAuswahlService.updateItemsSortierungWithKategorie).toHaveBeenCalled();
    });
    expect(detail.items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(detail.items.map((item) => item.sortierung)).toEqual([0, 1]);
    raeume(detail);
  });

  it('rastet die Vorschau in die neue Gruppe ein', async () => {
    window.matchMedia = () => ({ matches: false });
    const gerastet = [];
    const geglitten = [];
    const tween = vi.spyOn(gsap, 'to').mockImplementation((el, vars) => {
      gerastet.push(vars.top);
      vars.onComplete?.();
      return { kill() {} };
    });
    const gleiten = vi.spyOn(gsap, 'fromTo').mockImplementation((ziele) => {
      geglitten.push(...ziele);
      return { kill() {} };
    });
    const detail = detailMit([
      { id: 'a', sortierung: 0, kategorie: 'Alpha' },
      { id: 'b', sortierung: 1, kategorie: 'Beta' }
    ]);
    document.body.innerHTML = `
      <table class="creator-pool-table">
        <tbody data-group="alpha">
          <tr class="category-header-row kategorie-header-row" data-group-key="Alpha"><td>Alpha</td></tr>
          <tr class="item-row draggable" data-item-id="a" draggable="false">
            <td class="drag-handle"><span class="casting-nr">1</span></td>
          </tr>
        </tbody>
        <tbody data-group="beta">
          <tr class="category-header-row kategorie-header-row" data-group-key="Beta"><td>Beta</td></tr>
          <tr class="item-row draggable" data-item-id="b" draggable="false">
            <td class="drag-handle"><span class="casting-nr">2</span></td>
          </tr>
        </tbody>
      </table>`;
    bindDragAndDropEvents.call(detail);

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

    expect(start.dataTransfer.setDragImage).toHaveBeenCalled();
    const vorschau = document.querySelector('.zeilen-drag-vorschau');
    expect(vorschau).not.toBeNull();
    vorschau.getBoundingClientRect = () => ({ top: 70, left: 8, width: 400, height: 40, bottom: 110, right: 408 });

    const over = dragEvent('dragover');
    over.clientX = 20;
    over.clientY = 10;
    erste.dispatchEvent(over);

    expect(zweite.parentElement.dataset.group).toBe('alpha');
    expect(vorschau.querySelector('.casting-nr').textContent).toBe('1');

    zweite.dispatchEvent(dragEvent('dragend'));

    expect([...table.querySelectorAll('tr.item-row')].map((row) => row.dataset.itemId)).toEqual(['b', 'a']);
    expect(gerastet).toEqual([0]);
    expect(geglitten.length).toBeGreaterThan(0);
    expect(geglitten.every((zelle) => zelle.tagName === 'TD')).toBe(true);
    expect(document.querySelector('.zeilen-drag-vorschau')).toBeNull();
    expect(zweite.classList.contains('is-drag-placeholder')).toBe(false);
    await vi.waitFor(() => {
      expect(detail.items.map((item) => item.id)).toEqual(['b', 'a']);
    });
    expect(detail.items.every((item) => item.kategorie === 'Alpha')).toBe(true);
    tween.mockRestore();
    gleiten.mockRestore();
    raeume(detail);
  });

  it('ändert auf einem Gruppenkopf die Kategorie und speichert nicht noch einmal die Reihenfolge', () => {
    const detail = detailMit([
      { id: 'a', sortierung: 0, kategorie: 'Alpha' },
      { id: 'b', sortierung: 1, kategorie: 'Beta' }
    ]);
    document.body.innerHTML = `
      <table class="creator-pool-table">
        <tbody>
          <tr class="category-header-row kategorie-header-row" data-group-key="Alpha"><td>Alpha</td></tr>
          <tr class="item-row draggable" data-item-id="a" draggable="false"><td class="drag-handle"></td></tr>
          <tr class="category-header-row kategorie-header-row" data-group-key="Beta"><td>Beta</td></tr>
          <tr class="item-row draggable" data-item-id="b" draggable="false"><td class="drag-handle"></td></tr>
        </tbody>
      </table>`;
    bindDragAndDropEvents.call(detail);

    const erste = document.querySelector('[data-item-id="a"]');
    const kopf = document.querySelector('[data-group-key="Beta"]');
    erste.querySelector('.drag-handle').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    erste.dispatchEvent(dragEvent('dragstart'));
    kopf.dispatchEvent(dragEvent('drop'));
    erste.dispatchEvent(dragEvent('dragend'));

    expect(detail.handleKategorieChange).toHaveBeenCalledWith('a', 'Beta');
    expect(creatorAuswahlService.updateItemsSortierungWithKategorie).not.toHaveBeenCalled();
    raeume(detail);
  });
});
