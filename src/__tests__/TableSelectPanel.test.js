import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TableSelect, renderTableSelect } from '../core/components/TableSelect.js';

const FS_OPTIONEN = [
  { value: '3', label: 'Feedbackschleife 3', zusatz: 'neu' },
  { value: '2', label: 'Feedbackschleife 2', zusatz: '1 Datei' },
  { trenner: true },
  { value: 'final', label: 'Finale Version', zusatz: '1 von 3' },
];

describe('TableSelect: Panel-Aufbau', () => {
  let select;

  beforeEach(() => {
    select = new TableSelect();
    select.init();
  });

  afterEach(() => {
    select.destroy();
    document.body.innerHTML = '';
  });

  const rendere = (extra = {}) => {
    document.body.innerHTML = renderTableSelect({ field: 'fs', itemId: '1', value: '2', options: FS_OPTIONEN, ...extra });
  };
  const portal = () => document.querySelector('.table-select__portal');
  const oeffne = () => document.querySelector('.table-select__trigger').click();

  it('trenner rendert eine Linie an seiner Stelle und zaehlt nicht als Eintrag', () => {
    rendere();
    oeffne();

    const kinder = [...portal().children].map(el => el.dataset.value ?? el.className);
    expect(kinder).toEqual(['3', '2', 'table-select__trenner', 'final']);
    expect(portal().querySelectorAll('.table-select__item')).toHaveLength(3);
  });

  it('jeder Eintrag hat eine Haken-Spalte, nur der aktive zeigt den Haken', () => {
    rendere();
    oeffne();

    expect(portal().querySelectorAll('.table-select__haken')).toHaveLength(3);
    const mitHaken = [...portal().querySelectorAll('.table-select__haken')].filter(h => h.querySelector('svg'));
    expect(mitHaken.map(h => h.closest('.table-select__item').dataset.value)).toEqual(['2']);
  });

  it('mit pille ersetzt die Marke die Haken-Spalte', () => {
    rendere({ value: '', options: [{ value: '9:16', pille: '9:16', label: 'Noch keine Datei' }] });

    expect(document.querySelector('.table-select__panel .table-select__haken')).toBeNull();
  });

  it('titel und hinweis bilden den Kopf vor den Eintraegen', () => {
    rendere({ titel: 'Als Finale Version übernehmen', hinweis: 'Wird verknüpft, nicht neu hochgeladen.' });
    oeffne();

    const kopf = portal().firstElementChild;
    expect(kopf.classList.contains('table-select__kopf')).toBe(true);
    expect(kopf.querySelector('.table-select__titel').textContent).toBe('Als Finale Version übernehmen');
    expect(kopf.querySelector('.table-select__hinweis').textContent).toBe('Wird verknüpft, nicht neu hochgeladen.');
  });

  it('ohne titel und hinweis gibt es keinen Kopf', () => {
    rendere();

    expect(document.querySelector('.table-select__kopf')).toBeNull();
  });

  it('aktion wird gerendert, bei gesperrten Eintraegen nicht', () => {
    rendere({ options: [
      { value: 'a', label: 'Frei', aktion: 'Übernehmen' },
      { value: 'b', label: 'Belegt', aktion: 'Übernehmen', disabled: true },
    ] });

    const aktion = v => document.querySelector(`.table-select__panel [data-value="${v}"] .table-select__aktion`);
    expect(aktion('a').textContent).toBe('Übernehmen');
    expect(aktion('b')).toBeNull();
  });

  it('Scrollen im Panel schliesst es nicht, Scrollen der Seite schon', () => {
    rendere();
    oeffne();

    portal().dispatchEvent(new Event('scroll'));
    expect(portal()).not.toBeNull();

    document.dispatchEvent(new Event('scroll'));
    expect(portal()).toBeNull();
  });

  it('oeffnet am rechten Rand buendig mit der rechten Trigger-Kante, sonst ab der linken', () => {
    const rect = (left, right) => ({ left, right, width: right - left, top: 10, bottom: 34, height: 24 });
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    rendere();

    spy.mockReturnValue(rect(window.innerWidth - 100, window.innerWidth - 20));
    oeffne();
    expect(portal().style.left).toBe(`${window.innerWidth - 20 - 180}px`);
    expect(portal().style.transformOrigin).toBe('top right');
    select.closeAll();

    spy.mockReturnValue(rect(40, 120));
    oeffne();
    expect(portal().style.left).toBe('40px');
    expect(portal().style.transformOrigin).toBe('top left');
    spy.mockRestore();
  });

  it('Formular-Modus zieht den Haken in die Spalte des neuen Eintrags', () => {
    rendere({ input: 'fs' });
    oeffne();
    portal().querySelector('[data-value="final"]').click();

    const haken = v => document.querySelector(`.table-select__panel [data-value="${v}"] .table-select__haken svg`);
    expect(haken('final')).not.toBeNull();
    expect(haken('2')).toBeNull();
  });
});
