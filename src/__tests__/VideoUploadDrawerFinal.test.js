import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VideoUploadDrawer } from '../modules/kampagne/VideoUploadDrawer.js';
import { TableSelect } from '../core/components/TableSelect.js';
import {
  createTrackingSupabase, defaultMetadaten, selectLabel, selectWrapper, waehle,
} from './VideoUploadDrawerTestKit.js';

const MB = 1024 * 1024;

const asset = (id, extra = {}) => ({
  id, video_id: 'video-1', file_url: `https://dl/${id}`, file_path: `/x/${id}.mp4`, file_name: `${id}.mp4`,
  file_size: 100 * MB, titel: `${id}.mp4`, description: null, version_number: 1, variant_name: null,
  is_current: false, is_final: false, source_asset_id: null, created_at: '2026-11-21T10:00:00Z',
  ablage: 'sharepoint', drive_id: 'drive-1', item_id: `item-${id}`, etag: 'e', ctag: 'c', breite: 1080, hoehe: 1920,
  ...extra,
});

const FS2 = asset('Hook_V2', { version_number: 2, file_size: 214 * MB });
const FS1 = asset('Hook_V1', { version_number: 1 });
const FINAL_916 = asset('final_9x16', { is_final: true, variant_name: '9:16', created_at: '2026-11-30T10:00:00Z' });
const SPIEGEL_45 = asset('spiegel-1', {
  is_final: true, variant_name: '4:5', source_asset_id: 'Hook_V2', titel: 'Hook_V2.mp4',
  file_size: null, file_name: null, created_at: '2026-12-02T09:00:00Z',
});

describe('VideoUploadDrawer: Als final', () => {
  let drawer;
  let tableSelect;
  let sb;

  const oeffne = async (assets, extra = {}) => {
    sb = createTrackingSupabase(assets);
    window.supabase = sb;
    await drawer.open('video-1', defaultMetadaten, vi.fn(), null, null, extra);
    await vi.waitFor(() => expect(document.querySelector('#upload-tab-video .ud-zeile')).not.toBeNull());
  };
  const zeile = id => document.querySelector(`#upload-tab-video [data-key="video:${id}"]`);
  const status = () => document.querySelector('#upload-tab-video [data-footer-status]').textContent;

  beforeEach(() => {
    document.body.innerHTML = '';
    window.currentUser = { id: 'user-1' };
    tableSelect = new TableSelect();
    tableSelect.init();
    drawer = new VideoUploadDrawer();
  });

  afterEach(() => {
    drawer.destroy();
    tableSelect.destroy();
    delete window.supabase;
    delete window.currentUser;
  });

  it('Dateien der Feedbackschleifen haben den Chip "Als final", Finale-Zeilen nicht', async () => {
    await oeffne([FS2, FS1, FINAL_916]);

    expect(selectLabel('video-final-select', 'Hook_V2')).toBe('Als final');
    expect(selectLabel('video-final-select', 'Hook_V1')).toBe('Als final');
    expect(zeile('final_9x16').querySelector('.ud-chip')).toBeNull();
    expect(zeile('Hook_V2').querySelector('.ud-chip--final')).not.toBeNull();
  });

  it('Menü: belegtes Format wird ergänzt, freies Format ist leer', async () => {
    await oeffne([FS2, FINAL_916]);

    selectWrapper('video-final-select', 'Hook_V2').querySelector('.table-select__trigger').click();
    const eintraege = [...document.querySelectorAll('.table-select__portal .table-select__item')]
      .map(el => el.textContent.replace(/\s+/g, ' ').trim());

    expect(eintraege).toEqual([
      '9:16 final_9x16.mp4 wird ergänzt',
      '4:5 Noch keine Datei Übernehmen',
      '1:1 Noch keine Datei Übernehmen',
    ]);
    expect(document.querySelector('.table-select__portal .table-select__titel').textContent)
      .toBe('Als Finale Version übernehmen');
    expect(document.querySelector('.table-select__portal .table-select__hinweis').textContent)
      .toContain('nicht neu hochgeladen');
  });

  it('Format wählen legt einen Verweis auf dieselbe Datei an, ohne Upload', async () => {
    const { backgroundUploadService } = await import('../core/BackgroundUploadService.js');
    const enqueue = vi.spyOn(backgroundUploadService, 'enqueueVideoJob');
    const onFinaleChanged = vi.fn();
    await oeffne([FS2, FINAL_916], { onFinaleChanged });

    waehle('video-final-select', 'Hook_V2', '4:5');

    await vi.waitFor(() => expect(onFinaleChanged).toHaveBeenCalledWith('video-1'));
    const eintrag = sb._log.find(e => e.op === 'insert' && e.table === 'kooperation_video_asset');
    expect(eintrag.data).toMatchObject({
      video_id: 'video-1',
      file_url: 'https://dl/Hook_V2',
      file_path: '/x/Hook_V2.mp4',
      is_final: true,
      variant_name: '4:5',
      source_asset_id: 'Hook_V2',
      ablage: 'sharepoint',
      item_id: 'item-Hook_V2',
    });
    expect(enqueue).not.toHaveBeenCalled();
    expect(status()).toBe('4:5 als Finale Version übernommen');
    expect(document.querySelector('#upload-tab-video [data-aktion="schliessen"] .mdc-btn__label').textContent).toBe('Fertig');
    enqueue.mockRestore();
  });

  it('Spiegel-Zeile zeigt Format, Namen der Quelle und Herkunft; der Chip der Quelle ist grün', async () => {
    await oeffne([FS2, FS1, FINAL_916, SPIEGEL_45]);

    const spiegel = zeile('spiegel-1');
    expect(spiegel.querySelector('.ud-format').textContent).toBe('4:5');
    expect(spiegel.querySelector('.ud-zeile__name').textContent).toBe('Hook_V2.mp4');
    expect(spiegel.querySelector('.ud-zeile__meta').textContent).toBe('Aus Feedbackschleife 2 · 214 MB');
    expect(spiegel.querySelector('.ud-zeile__meta svg')).not.toBeNull();

    const chip = zeile('Hook_V2').querySelector('.ud-chip');
    expect(chip.classList.contains('ud-chip--final-aktiv')).toBe(true);
    expect(selectLabel('video-final-select', 'Hook_V2')).toBe('Final 4:5');
    expect(selectLabel('video-final-select', 'Hook_V1')).toBe('Als final');
  });

  it('bereits übernommenes Format ist im Menü gesperrt und der Verweis zählt nicht als Datei', async () => {
    await oeffne([FS2, FS1, FINAL_916, SPIEGEL_45]);

    selectWrapper('video-final-select', 'Hook_V2').querySelector('.table-select__trigger').click();
    const gesperrt = document.querySelector('.table-select__portal [data-value="4:5"]');
    expect(gesperrt.disabled).toBe(true);
    expect(gesperrt.textContent).toContain('Verknüpft');

    // 2 Feedbackschleifen-Dateien + 1 echte Finale; der Verweis ist keine eigene Datei
    expect(drawer.videoTab.anzahl).toBe(3);
  });

  it('Verweis lösen: löscht nur den Verweis dieser Quelle im Format, die Datei bleibt', async () => {
    const onFinaleChanged = vi.fn();
    await oeffne([FS2, FS1, FINAL_916, SPIEGEL_45], { onFinaleChanged });

    zeile('spiegel-1').querySelector('[data-aktion="final-loesen"]').click();

    await vi.waitFor(() => expect(onFinaleChanged).toHaveBeenCalledWith('video-1'));
    expect(sb._log.filter(e => e.op === 'delete')).toEqual([{ op: 'delete', table: 'kooperation_video_asset' }]);
    expect(sb._deleteFilter).toEqual([
      ['video_id', 'video-1'], ['is_final', true], ['variant_name', '4:5'], ['source_asset_id', 'Hook_V2'],
    ]);
  });

  it('Verweise zählen im Footer nicht als "hochgeladen"', async () => {
    await oeffne([FS2, FINAL_916, SPIEGEL_45]);
    drawer.videoTab._seit = new Date('2026-12-01T00:00:00Z').getTime();
    drawer.videoTab._rendern();

    expect(status()).toBe('Noch keine Dateien gewählt');
    expect(zeile('spiegel-1').querySelector('.ud-tag--success')).toBeNull();
  });

  it('Fehler beim Übernehmen: Meldung statt Erfolg, keine Finale-Änderung', async () => {
    const onFinaleChanged = vi.fn();
    await oeffne([FS2], { onFinaleChanged });
    const from = sb.from;
    sb.from = vi.fn((table) => {
      const t = from(table);
      return { ...t, insert: () => ({ select: () => ({ single: () => Promise.resolve({ data: null, error: new Error('Verbindung weg') }) }) }) };
    });

    waehle('video-final-select', 'Hook_V2', '1:1');

    await vi.waitFor(() => expect(document.querySelector('#upload-tab-video .ud-meldung--fehler')).not.toBeNull());
    expect(document.querySelector('#upload-tab-video .ud-meldung--fehler').textContent).toContain('Verbindung weg');
    expect(onFinaleChanged).not.toHaveBeenCalled();
    expect(status()).not.toContain('Finale Version übernommen');
  });
});
