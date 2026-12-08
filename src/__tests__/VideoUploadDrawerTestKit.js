// Gemeinsame Fakes der VideoUploadDrawer-Tests: Supabase-Attrappe mit Protokoll, Metadaten,
// Bedienung der Standard-Selects (TableSelect) im Drawer.

import { vi } from 'vitest';

/**
 * Supabase-Attrappe: Lesen liefert `assets` (bzw. `video`), Schreiben wird in `_log` protokolliert.
 * `_deleteFilter` sammelt die `.eq()`-Filter der letzten delete-Ketten als [spalte, wert].
 * `tables` liefert für einzelne Tabellen eigene Zeilen (z. B. kooperation_story, kooperation_story_asset).
 */
export function createTrackingSupabase(assets = [], { video = {}, tables = {} } = {}) {
  const log = [];
  const deleteFilter = [];

  function chainOf(data, filterSink = null) {
    const result = Promise.resolve({ data, error: null });
    const chain = {
      maybeSingle: vi.fn(() => Promise.resolve({ data: data?.[0] || null, error: null })),
      single: vi.fn(() => Promise.resolve({ data: data?.[0] || null, error: null })),
      then: result.then.bind(result),
    };
    for (const m of ['in', 'is', 'order', 'limit', 'select']) chain[m] = vi.fn(() => chain);
    chain.eq = vi.fn((spalte, wert) => {
      filterSink?.push([spalte, wert]);
      return chain;
    });
    return chain;
  }

  return {
    from: vi.fn((table) => ({
      select: vi.fn(() => chainOf(tables[table] ?? (table === 'kooperation_videos' ? [video] : assets))),
      update: vi.fn((data) => {
        log.push({ op: 'update', table, data });
        return chainOf(null);
      }),
      insert: vi.fn((data) => {
        log.push({ op: 'insert', table, data });
        return chainOf([{ id: 'neu', ...data }]);
      }),
      delete: vi.fn(() => {
        log.push({ op: 'delete', table });
        return chainOf([{ id: 'deleted' }], deleteFilter);
      }),
    })),
    _log: log,
    _deleteFilter: deleteFilter,
  };
}

export const defaultMetadaten = {
  kooperationId: 'koop-1',
  kooperationName: 'TestKoop',
  videoTitel: 'Video',
  videoName: 'Testvideo',
  unternehmen: 'TestFirma',
  marke: 'TestMarke',
  kampagne: 'TestKampagne',
  creatorName: 'Max Mustermann',
};

/** Der Standard-Select mit Feld und Eintrag. */
export const selectWrapper = (feld, itemId) =>
  document.querySelector(`[data-table-select][data-field="${feld}"][data-item-id="${itemId}"]`);

/** Werte der Optionen eines Selects (aus dem Vorlagen-Panel, auch wenn das Menü zu ist). */
export const selectWerte = (feld, itemId) =>
  [...selectWrapper(feld, itemId).querySelectorAll('.table-select__panel .table-select__item')].map(el => el.dataset.value);

/** Sichtbarer Text im Trigger. */
export const selectLabel = (feld, itemId) =>
  selectWrapper(feld, itemId).querySelector('.table-select__label').textContent.trim();

/** Öffnet das Menü und klickt den Eintrag, wie ein Nutzer. */
export function waehle(feld, itemId, wert) {
  selectWrapper(feld, itemId).querySelector('.table-select__trigger').click();
  document.querySelector(`.table-select__portal [data-value="${wert}"]`).click();
}
