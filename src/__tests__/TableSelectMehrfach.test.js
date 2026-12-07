import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TableSelect, renderTableSelect } from '../core/components/TableSelect.js';

const OPTIONS = [
  { value: 'reel', label: 'Reel' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'ugc', label: 'UGC' }
];

describe('TableSelect mit Mehrfachauswahl', () => {
  let select;
  let spy;

  beforeEach(() => {
    select = new TableSelect();
    select.init();
    spy = vi.fn();
    document.addEventListener('table-select-change', spy);
    document.body.innerHTML = `<div id="host">${renderTableSelect({
      field: 'content_format', itemId: 'v1', value: ['tiktok'], options: OPTIONS, multiple: true, placeholder: 'Format wählen'
    })}</div><button id="draussen">x</button>`;
  });

  afterEach(() => {
    document.removeEventListener('table-select-change', spy);
    select.destroy();
    document.body.innerHTML = '';
  });

  const trigger = () => document.querySelector('.table-select__trigger');
  const portal = () => document.querySelector('.table-select__portal');
  const box = (wert) => portal().querySelector(`input[value="${wert}"]`);

  it('zeigt die gewählten Labels und hakt sie im Panel an', () => {
    expect(trigger().textContent.trim()).toBe('TikTok');
    trigger().click();
    expect(box('tiktok').checked).toBe(true);
    expect(box('reel').checked).toBe(false);
  });

  it('bleibt beim Anklicken offen und meldet die Auswahl erst beim Schließen', () => {
    trigger().click();
    box('reel').click();
    box('ugc').click();
    expect(portal()).not.toBeNull();
    expect(spy).not.toHaveBeenCalled();

    document.getElementById('draussen').click();

    expect(portal()).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].detail).toMatchObject({ field: 'content_format', itemId: 'v1' });
    expect(spy.mock.calls[0][0].detail.value.sort()).toEqual(['reel', 'tiktok', 'ugc']);
  });

  it('ohne Änderung kein Event, die Vorlage merkt sich den letzten Stand', () => {
    trigger().click();
    box('tiktok').click();
    box('tiktok').click();
    select.closeAll();
    expect(spy).not.toHaveBeenCalled();

    trigger().click();
    box('tiktok').click();
    select.closeAll();
    expect(spy.mock.calls[0][0].detail.value).toEqual([]);

    trigger().click();
    expect(box('tiktok').checked).toBe(false);
  });

  it('leer zeigt den Platzhalter', () => {
    document.body.innerHTML = renderTableSelect({ field: 'f', itemId: 'v2', value: [], options: OPTIONS, multiple: true, placeholder: 'Format wählen' });
    expect(document.querySelector('.table-select__trigger--empty').textContent.trim()).toBe('Format wählen');
  });
});
