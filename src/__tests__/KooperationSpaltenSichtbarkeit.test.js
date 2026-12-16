import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KampagneDetail } from '../modules/kampagne/KampagneDetail.js';
import { erstelleKooperationSpaltenMenue } from '../modules/kampagne/kooperationSpaltenMenue.js';
import { VideoTableDataLoader } from '../modules/kampagne/VideoTableDataLoader.js';
import { isColumnVisible } from '../modules/kampagne/columns/ColumnRegistry.js';
import { reihenfolgeSpeicherbar } from '../modules/kampagne/columns/CustomColumnDataLoader.js';
import { __resetSpaltenSichtbarkeitSpeichern } from '../core/table/spaltenSichtbarkeitSpeichern.js';
import { flush, installiereSichtbarkeitsDb } from './spaltenSichtbarkeitTestKit.js';
import { ausloeser, checkbox, schalte, stubAnimationFrame } from './spaltenMenueTestKit.js';

function store() {
  return { columnOrder: null, customColumns: [], statusOptions: [], setColumnOrder(o) { this.columnOrder = o; } };
}

function menueFuer(detail) {
  const menue = erstelleKooperationSpaltenMenue(detail);
  menue.oeffne(ausloeser());
  return menue;
}

beforeEach(() => {
  document.body.innerHTML = '';
  stubAnimationFrame(vi);
  window.canFeature = () => true;
  window.toastSystem = { show: vi.fn() };
  __resetSpaltenSichtbarkeitSpeichern();
});

describe('Kooperation: Spalten-Sichtbarkeit bleibt gespeichert', () => {
  it('Kanban -> Tabelle behält eine gerade ausgeblendete eigene Spalte', async () => {
    installiereSichtbarkeitsDb({ 'kampagne:k1': [] });
    const detail = new KampagneDetail();
    detail.kampagneId = 'k1';
    detail.store = store();
    detail.store.customColumns = [{ id: 'abc', name: 'Eigene', field_type: 'text', entity_type: 'kooperation' }];
    detail.kampagneData = { video_table_hidden_columns: [] };
    detail._mountVideoTable = vi.fn();

    menueFuer(detail);
    await flush();
    schalte('custom:abc', false);
    await flush();

    await detail._remountVideoTable();
    expect(isColumnVisible('custom:abc', detail.kooperationenVideoTable.hiddenColumns, false)).toBe(false);
  });

  it('lädt beim erneuten Öffnen frisch und überschreibt keine Änderung eines Kollegen', async () => {
    const db = installiereSichtbarkeitsDb({ 'kampagne:k1': ['custom:a'] });
    const detail = { kampagneId: 'k1', store: store(), kampagneData: { video_table_hidden_columns: ['custom:a'] } };
    detail.store.customColumns = [{ id: 'b', name: 'B', field_type: 'text', entity_type: 'kooperation' }];
    const menue = menueFuer(detail);
    await flush();
    expect(checkbox('custom:b').checked).toBe(true);
    menue.schliesse({ sofort: true });

    db.listen['kampagne:k1'] = ['custom:a', 'custom:b'];
    menue.oeffne(ausloeser('nochmal'));
    await flush();
    expect(detail.kampagneData.video_table_hidden_columns).toEqual(['custom:a', 'custom:b']);
    expect(checkbox('custom:b').checked).toBe(false);

    schalte('col-tags', true);
    await flush();
    expect(db.rpcAufrufe.at(-1).params.p_hinzufuegen).toEqual(['show:col-tags']);
    expect(db.listen['kampagne:k1']).toEqual(['custom:a', 'custom:b', 'show:col-tags']);
    expect(detail.kampagneData.video_table_hidden_columns).toEqual(['custom:a', 'custom:b', 'show:col-tags']);
  });

  it('ein Toggle schickt nur die eine Spalte, nie die ganze Liste', async () => {
    const db = installiereSichtbarkeitsDb({ 'kampagne:k1': ['custom:a', 'show:col-caption'] });
    const detail = { kampagneId: 'k1', store: store(), kampagneData: { video_table_hidden_columns: [] } };
    menueFuer(detail);
    await flush();
    schalte('col-status', false);
    await flush();
    expect(db.rpcAufrufe).toHaveLength(1);
    expect(db.rpcAufrufe[0].params).toMatchObject({ p_entfernen: ['col-status', 'show:col-status'], p_hinzufuegen: ['col-status'] });
    expect(db.updates).toEqual([]);
  });

  it('bei Ladefehler bleiben die Schalter gesperrt und es wird nichts gespeichert', async () => {
    const db = installiereSichtbarkeitsDb({ 'kampagne:k1': ['custom:a', 'custom:b'] }, { selectFehler: true });
    const detail = { kampagneId: 'k1', store: store(), kampagneData: { video_table_hidden_columns: ['custom:a', 'custom:b'] } };
    menueFuer(detail);
    await flush();

    const toggle = schalte('col-tags', true);
    await flush();
    expect(toggle.disabled).toBe(true);
    expect(toggle.checked).toBe(false);
    expect(db.rpcAufrufe).toEqual([]);
    expect(db.listen['kampagne:k1']).toEqual(['custom:a', 'custom:b']);
    expect(window.toastSystem.show).toHaveBeenCalledWith(expect.any(String), 'error');
  });
});

describe('Kooperation: Ladefehler eigener Spalten', () => {
  it('behält die bisherigen Spalten und sperrt das Speichern der Reihenfolge', async () => {
    window.supabase = {
      from() {
        const q = { select: () => q, eq: () => q, order: () => Promise.resolve({ data: null, error: { message: 'Netz' } }),
          single: () => Promise.resolve({ data: null, error: { message: 'Netz' } }) };
        return q;
      }
    };
    const s = store();
    s.customColumns = [{ id: 'abc', name: 'Eigene' }];
    s.columnOrder = ['col-nr', 'custom:abc'];
    s.setCustomColumns = vi.fn();
    await new VideoTableDataLoader({ kampagneId: 'k1', store: s }).loadCustomColumnsAndValues([], []);

    expect(s.setCustomColumns).not.toHaveBeenCalled();
    expect(s.columnOrder).toEqual(['col-nr', 'custom:abc']);
    expect(s.spaltenStandUnsicher).toBe(true);
    expect(reihenfolgeSpeicherbar(s)).toBe(false);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Eigene Spalten konnten nicht geladen werden', 'error');
  });
});
