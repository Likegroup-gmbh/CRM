import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VideoUploadDrawer } from '../modules/kampagne/VideoUploadDrawer.js';
import { TableSelect } from '../core/components/TableSelect.js';
import {
  createTrackingSupabase, defaultMetadaten, selectLabel, selectWrapper, waehle,
} from './VideoUploadDrawerTestKit.js';

const MB = 1024 * 1024;
const ANSICHT_KEY = 'upload-drawer-ansicht';

const still = (id, extra = {}) => ({
  id, kooperation_id: 'koop-1', video_id: 'video-1', file_url: `https://dl/${id}`, file_path: `/x/${id}.jpg`, file_name: `${id}.jpg`,
  file_size: 3 * MB, titel: `${id}.jpg`, version_number: 1, variant_name: null,
  is_current: false, is_final: false, source_asset_id: null, created_at: '2026-11-21T10:00:00Z',
  ablage: 'sharepoint', drive_id: 'drive-1', item_id: `item-${id}`, etag: 'e', ctag: 'c', breite: 1080, hoehe: 1350,
  ...extra,
});

const FS2 = still('Still_V2', { version_number: 2, file_size: 214 * MB });
const FS1 = still('Still_V1');
const FREMD = still('Fremd_1', { video_id: 'video-2' });
const FINAL = still('final_still', { is_final: true, variant_name: 'Still', created_at: '2026-11-30T10:00:00Z' });
const SPIEGEL = still('spiegel-1', {
  is_final: true, variant_name: 'Still', source_asset_id: 'Still_V2', titel: 'Still_V2.jpg',
  created_at: '2026-12-02T09:00:00Z',
});

describe('VideoUploadDrawer: Als final im Stills-Tab', () => {
  let drawer;
  let tableSelect;
  let sb;

  const oeffne = async (bilder, extra = {}) => {
    sb = createTrackingSupabase([], { tables: { kooperation_bilder_asset: bilder } });
    window.supabase = sb;
    await drawer.open('video-1', defaultMetadaten, vi.fn(), null, null, { initialTab: 'bilder', ...extra });
    await vi.waitFor(() => expect(document.querySelector('#upload-tab-bilder [data-key]')).not.toBeNull());
  };
  const zeile = id => document.querySelector(`#upload-tab-bilder [data-key="still:${id}"]`);
  const status = () => document.querySelector('#upload-tab-bilder [data-footer-status]').textContent;
  const menueEintraege = () => [...document.querySelectorAll('.table-select__portal .table-select__item')]
    .map(el => el.textContent.replace(/\s+/g, ' ').trim());

  beforeEach(() => {
    document.body.innerHTML = '';
    window.currentUser = { id: 'user-1' };
    // Eigener Speicher, damit der Test nicht von der localStorage der Umgebung abhängt.
    // Liste: alle Feedbackschleifen sind aufgeklappt (im Raster nur die neueste).
    const speicher = new Map([[ANSICHT_KEY, JSON.stringify({ bilder: 'liste' })]]);
    vi.stubGlobal('localStorage', {
      getItem: k => speicher.get(k) ?? null,
      setItem: (k, v) => speicher.set(k, String(v)),
      removeItem: k => speicher.delete(k),
    });
    tableSelect = new TableSelect();
    tableSelect.init();
    drawer = new VideoUploadDrawer();
  });

  afterEach(() => {
    drawer.destroy();
    tableSelect.destroy();
    vi.unstubAllGlobals();
    delete window.supabase;
    delete window.currentUser;
  });

  it('Stills der Feedbackschleifen haben den Chip "Als final"; Finale und fremde Stills nicht', async () => {
    await oeffne([FS2, FS1, FINAL, FREMD]);
    drawer.bilderTab._gruppeUmschalten('andere');

    expect(selectLabel('bilder-final-select', 'Still_V2')).toBe('Als final');
    expect(selectLabel('bilder-final-select', 'Still_V1')).toBe('Als final');
    expect(zeile('final_still').querySelector('[data-field="bilder-final-select"]')).toBeNull();
    expect(zeile('Fremd_1')).not.toBeNull();
    expect(zeile('Fremd_1').querySelector('[data-field="bilder-final-select"]')).toBeNull();
  });

  it('Im Raster hat die Kachel den Chip ebenfalls', async () => {
    localStorage.removeItem(ANSICHT_KEY);
    await oeffne([FS2]);

    expect(zeile('Still_V2').classList.contains('ud-kachel')).toBe(true);
    expect(selectLabel('bilder-final-select', 'Still_V2')).toBe('Als final');
  });

  it('Menü ohne finales Still: leer', async () => {
    await oeffne([FS2]);

    selectWrapper('bilder-final-select', 'Still_V2').querySelector('.table-select__trigger').click();

    expect(menueEintraege()).toEqual(['Still Noch kein Still Übernehmen']);
    expect(document.querySelector('.table-select__portal .table-select__titel').textContent)
      .toBe('Als Finale Version übernehmen');
    expect(document.querySelector('.table-select__portal .table-select__hinweis').textContent)
      .toContain('nicht neu hochgeladen');
  });

  it('Menü mit finalem Still: weist darauf hin, dass es ersetzt wird', async () => {
    await oeffne([FS2, FINAL]);

    selectWrapper('bilder-final-select', 'Still_V2').querySelector('.table-select__trigger').click();

    expect(menueEintraege()).toEqual(['Still final_still.jpg wird ersetzt']);
  });

  it('Wählen legt einen Verweis auf dasselbe Bild an, ohne Upload', async () => {
    const onBilderChanged = vi.fn();
    const onFinaleChanged = vi.fn();
    await oeffne([FS2], { onBilderChanged, onFinaleChanged });

    waehle('bilder-final-select', 'Still_V2', 'Still');

    await vi.waitFor(() => expect(onFinaleChanged).toHaveBeenCalledWith('video-1'));
    expect(onBilderChanged).toHaveBeenCalled();
    const eintrag = sb._log.find(e => e.op === 'insert' && e.table === 'kooperation_bilder_asset');
    expect(eintrag.data).toMatchObject({
      kooperation_id: 'koop-1',
      video_id: 'video-1',
      file_url: 'https://dl/Still_V2',
      file_path: '/x/Still_V2.jpg',
      is_final: true,
      variant_name: 'Still',
      source_asset_id: 'Still_V2',
      ablage: 'sharepoint',
      item_id: 'item-Still_V2',
    });
    expect(status()).toBe('Still als Finale Version übernommen');
    expect(document.querySelector('#upload-tab-bilder [data-aktion="schliessen"] .mdc-btn__label').textContent).toBe('Fertig');
  });

  it('Spiegel-Zeile zeigt Namen der Quelle und Herkunft; der Chip der Quelle ist grün', async () => {
    await oeffne([FS2, FS1, SPIEGEL]);

    const spiegel = zeile('spiegel-1');
    expect(spiegel.querySelector('.ud-zeile__name').textContent).toBe('Still_V2.jpg');
    expect(spiegel.querySelector('.ud-zeile__meta').textContent).toBe('Aus Feedbackschleife 2 · 214 MB');
    expect(spiegel.querySelector('.ud-zeile__meta svg')).not.toBeNull();

    expect(zeile('Still_V2').querySelector('.ud-chip').classList.contains('ud-chip--final-aktiv')).toBe(true);
    expect(selectLabel('bilder-final-select', 'Still_V2')).toBe('Final');
    expect(selectLabel('bilder-final-select', 'Still_V1')).toBe('Als final');
  });

  it('übernommenes Still ist im Menü gesperrt und der Verweis zählt nicht als Bild', async () => {
    await oeffne([FS2, FS1, SPIEGEL]);

    selectWrapper('bilder-final-select', 'Still_V2').querySelector('.table-select__trigger').click();
    const gesperrt = document.querySelector('.table-select__portal [data-value="Still"]');
    expect(gesperrt.disabled).toBe(true);
    expect(gesperrt.textContent).toContain('Verknüpft');

    expect(drawer.bilderTab.anzahl).toBe(2);
  });

  it('Verweis lösen: löscht nur die Verweiszeile, andere finale Stills und die Datei bleiben', async () => {
    const onBilderChanged = vi.fn();
    await oeffne([FS2, FINAL, SPIEGEL], { onBilderChanged });

    zeile('spiegel-1').querySelector('[data-aktion="final-loesen"]').click();

    await vi.waitFor(() => expect(onBilderChanged).toHaveBeenCalled());
    expect(sb._log.filter(e => e.op === 'delete')).toEqual([{ op: 'delete', table: 'kooperation_bilder_asset' }]);
    expect(sb._deleteFilter).toEqual([['id', 'spiegel-1']]);
  });

  it('Verweise zählen im Footer nicht als "hochgeladen"', async () => {
    await oeffne([FS2, SPIEGEL]);
    drawer.bilderTab._seit = new Date('2026-12-01T00:00:00Z').getTime();
    drawer.bilderTab._rendern();

    expect(status()).toBe('Noch keine Bilder gewählt');
  });

  it('Fehler beim Übernehmen: Meldung statt Erfolg, keine Änderungsmeldung', async () => {
    const onFinaleChanged = vi.fn();
    await oeffne([FS2], { onFinaleChanged });
    const from = sb.from;
    sb.from = vi.fn((table) => {
      const t = from(table);
      return { ...t, insert: () => ({ select: () => ({ single: () => Promise.resolve({ data: null, error: new Error('Verbindung weg') }) }) }) };
    });

    waehle('bilder-final-select', 'Still_V2', 'Still');

    await vi.waitFor(() => expect(document.querySelector('#upload-tab-bilder .ud-meldung--fehler')).not.toBeNull());
    expect(document.querySelector('#upload-tab-bilder .ud-meldung--fehler').textContent).toContain('Verbindung weg');
    expect(onFinaleChanged).not.toHaveBeenCalled();
    expect(status()).not.toContain('Finale Version übernommen');
  });
});
