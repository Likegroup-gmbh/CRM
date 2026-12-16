import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StrategieDetail } from '../modules/strategie/StrategieDetail.js';
import { __resetSpaltenSichtbarkeitSpeichern } from '../core/table/spaltenSichtbarkeitSpeichern.js';
import { flush, installiereSichtbarkeitsDb } from './spaltenSichtbarkeitTestKit.js';

function detailMitStubs() {
  const detail = new StrategieDetail();
  detail._loadStages = vi.fn(async (id) => {
    detail.strategie = { id, hidden_columns: [`fixed:${id}`] };
    detail.hiddenColumns = [`fixed:${id}`];
  });
  detail.render = vi.fn(async () => {});
  detail.bindEvents = vi.fn();
  detail.vorschlagPanel = { mount: vi.fn(), unmount: vi.fn() };
  detail.konzeptLiky = { mount: vi.fn(), destroy: vi.fn() };
  detail.rerenderItemsTable = vi.fn();
  return detail;
}

beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
  window.isKunde = () => false;
  window.canEdit = () => true;
  window.canCreate = () => true;
  window.setHeadline = vi.fn();
  window.toastSystem = { show: vi.fn() };
  __resetSpaltenSichtbarkeitSpeichern();
});

describe('Konzept: Singleton lädt je Konzept frisch', () => {
  it('init(B) nach init(A) lädt B und zeigt nicht die Spalten von A', async () => {
    const detail = detailMitStubs();
    const root = document.getElementById('root');
    await detail.init('A', { root });
    await detail.init('B', { root });
    expect(detail._loadStages.mock.calls.map(c => c[0])).toEqual(['A', 'B']);
    expect(detail.hiddenColumns).toEqual(['fixed:B']);
  });

  it('verbraucht einen Prefetch genau einmal', async () => {
    const detail = detailMitStubs();
    const root = document.getElementById('root');
    await detail.prepareEmbedded('A');
    await detail.init('A', { root, embedded: true });
    expect(detail._loadStages).toHaveBeenCalledTimes(1);
    await detail.init('A', { root, embedded: true });
    expect(detail._loadStages).toHaveBeenCalledTimes(2);
  });

  it('räumt nach destroy und erneutem init wieder auf', async () => {
    const detail = detailMitStubs();
    const root = document.getElementById('root');
    await detail.init('A', { root });
    detail.destroy();
    await detail.init('B', { root });
    expect(detail._tornDown).toBe(false);
    detail.destroy();
    expect(detail.konzeptLiky.destroy).toHaveBeenCalledTimes(2);
  });
});

describe('Konzept: Toggle speichert nur die eine Spalte', () => {
  it('schickt einen Patch und übernimmt den Serverstand samt Änderungen anderer', async () => {
    const db = installiereSichtbarkeitsDb({ 'strategie:s1': ['custom:x', 'fixed:prio'] });
    const detail = detailMitStubs();
    detail.strategieId = 's1';
    detail.hiddenColumns = ['custom:x'];

    await detail.saveColumnVisibility({ entfernen: ['fixed:caption', 'show:fixed:caption'], hinzufuegen: ['show:fixed:caption'] });
    expect(db.rpcAufrufe[0].params.p_tabelle).toBe('strategie');
    expect(db.updates).toEqual([]);
    expect(detail.hiddenColumns).toEqual(['custom:x', 'fixed:prio', 'show:fixed:caption']);
    expect(detail.rerenderItemsTable).toHaveBeenCalled();
  });

  it('dreht bei Fehler zurück und meldet es', async () => {
    installiereSichtbarkeitsDb({ 'strategie:s1': ['custom:x'] }, { rpcFehler: true, selectFehler: true });
    const detail = detailMitStubs();
    detail.strategieId = 's1';
    detail.hiddenColumns = ['custom:x'];

    await detail.saveColumnVisibility({ entfernen: ['fixed:prio', 'show:fixed:prio'], hinzufuegen: ['fixed:prio'] });
    await flush();
    expect(detail.hiddenColumns).toEqual(['custom:x']);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Spalte konnte nicht gespeichert werden', 'error');
  });
});
