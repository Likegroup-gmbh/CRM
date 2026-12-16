import { beforeEach, describe, expect, it, vi } from 'vitest';
import { installMasterlisteSpalten } from '../modules/creator/masterlisteDetailSpalten.js';
import { visibleColumns } from '../modules/creator/masterliste.js';
import { __resetSpaltenSichtbarkeitSpeichern } from '../core/table/spaltenSichtbarkeitSpeichern.js';
import { flush, installiereSichtbarkeitsDb } from './spaltenSichtbarkeitTestKit.js';
import { ausloeser, checkbox, menueRoot, schalte, stubAnimationFrame, zeilenIds } from './spaltenMenueTestKit.js';

function masterliste({ hidden = [], geladen = true } = {}) {
  const proto = {};
  installMasterlisteSpalten(proto);
  return Object.assign(Object.create(proto), {
    listId: 'm1',
    list: { hidden_columns: hidden },
    hidden,
    _spaltenGeladen: geladen,
    customColumns: { getOrderedColumns: () => [{ id: 'x', name: 'Notiz' }], columns: [], order: [] },
    closeDrawers: vi.fn(),
    renderTable: vi.fn()
  });
}

beforeEach(() => {
  document.body.innerHTML = '';
  stubAnimationFrame(vi);
  window.canEdit = () => true;
  window.toastSystem = { show: vi.fn() };
  __resetSpaltenSichtbarkeitSpeichern();
});

describe('Masterliste: Toggle als Einzel-Patch', () => {
  it('schickt nur die eine Spalte, nie die Standards der anderen', async () => {
    const db = installiereSichtbarkeitsDb({ 'creator_list:m1': ['show:ml-col-mail'] });
    const detail = masterliste({ hidden: [] });
    await detail.zeigeSpaltenMenue(ausloeser());

    expect(checkbox('ml-col-ort').checked).toBe(true);
    expect(zeilenIds().at(-1)).toBe('custom:x');
    expect(document.querySelector('[data-spalte-griff]')).toBeNull();
    schalte('ml-col-ort', false);
    await flush();

    expect(db.rpcAufrufe).toHaveLength(1);
    expect(db.rpcAufrufe[0].params).toMatchObject({
      p_tabelle: 'creator_list',
      p_entfernen: ['ml-col-ort', 'show:ml-col-ort'],
      p_hinzufuegen: ['ml-col-ort']
    });
    expect(detail.hidden).toEqual(['show:ml-col-mail', 'ml-col-ort']);
    const sichtbar = visibleColumns(detail.hidden).map(col => col.key);
    expect(sichtbar).toContain('ml-col-mail');
    expect(sichtbar).not.toContain('ml-col-art');
  });

  it('dreht bei Fehler zurück', async () => {
    installiereSichtbarkeitsDb({ 'creator_list:m1': [] }, { rpcFehler: true, selectFehler: true });
    const detail = masterliste({ hidden: [] });
    await detail.toggleSpalte('ml-col-mail', true);
    await flush();
    expect(detail.hidden).toEqual([]);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Spalte konnte nicht gespeichert werden', 'error');
  });
});

describe('Masterliste: Ladefehler', () => {
  it('öffnet das Menü nicht, solange die Spalten nicht geladen sind', async () => {
    const db = installiereSichtbarkeitsDb({ 'creator_list:m1': ['ml-col-ort'] }, { selectFehler: true });
    const detail = masterliste({ geladen: false });
    await detail.zeigeSpaltenMenue(ausloeser());

    expect(menueRoot()).toBeNull();
    expect(db.rpcAufrufe).toEqual([]);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Spalten-Einstellungen konnten nicht geladen werden', 'error');
  });

  it('lädt beim Öffnen nach und übernimmt den gespeicherten Stand', async () => {
    installiereSichtbarkeitsDb({ 'creator_list:m1': ['ml-col-ort'] });
    const detail = masterliste({ geladen: false });
    await detail.zeigeSpaltenMenue(ausloeser());

    expect(menueRoot()).not.toBeNull();
    expect(detail.hidden).toEqual(['ml-col-ort']);
    expect(checkbox('ml-col-ort').checked).toBe(false);
  });
});
