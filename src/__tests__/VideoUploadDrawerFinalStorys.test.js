import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VideoUploadDrawer } from '../modules/kampagne/VideoUploadDrawer.js';
import { TableSelect } from '../core/components/TableSelect.js';
import {
  createTrackingSupabase, defaultMetadaten, selectLabel, selectWrapper, waehle,
} from './VideoUploadDrawerTestKit.js';

const MB = 1024 * 1024;

const SLOT = { id: 'slot-1', video_id: 'video-1', slot_index: 1, slot_name: null, created_at: '2026-11-20T10:00:00Z' };

const asset = (id, extra = {}) => ({
  id, story_id: 'slot-1', video_id: 'video-1', file_url: `https://dl/${id}`, file_path: `/x/${id}.mp4`, file_name: `${id}.mp4`,
  file_size: 100 * MB, titel: null, version_number: 1, variant_name: null,
  is_current: false, is_final: false, source_asset_id: null, created_at: '2026-11-21T10:00:00Z',
  ablage: 'sharepoint', drive_id: 'drive-1', item_id: `item-${id}`, etag: 'e', ctag: 'c', breite: 1080, hoehe: 1920,
  ...extra,
});

const FS2 = asset('Story_V2', { version_number: 2, file_size: 214 * MB });
const FS1 = asset('Story_V1', { version_number: 1 });
const FINAL_916 = asset('story_final_9x16', { is_final: true, variant_name: '9:16', created_at: '2026-11-30T10:00:00Z' });
const SPIEGEL_45 = asset('spiegel-1', {
  is_final: true, variant_name: '4:5', source_asset_id: 'Story_V2', titel: null, file_name: 'Story_V2.mp4',
  created_at: '2026-12-02T09:00:00Z',
});

describe('VideoUploadDrawer: Als final im Storys-Tab', () => {
  let drawer;
  let tableSelect;
  let sb;

  const oeffne = async (assets) => {
    sb = createTrackingSupabase([], { tables: { kooperation_story: [SLOT], kooperation_story_asset: assets } });
    window.supabase = sb;
    await drawer.open('video-1', defaultMetadaten, vi.fn(), null, null, { initialTab: 'storys' });
    await vi.waitFor(() => expect(document.querySelector('#upload-tab-storys .ud-zeile')).not.toBeNull());
  };
  const zeile = id => document.querySelector(`#upload-tab-storys [data-key="story:${id}"]`);
  const status = () => document.querySelector('#upload-tab-storys [data-footer-status]').textContent;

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

    expect(selectLabel('storys-final-select', 'Story_V2')).toBe('Als final');
    expect(selectLabel('storys-final-select', 'Story_V1')).toBe('Als final');
    expect(zeile('story_final_9x16').querySelector('.ud-chip')).toBeNull();
    expect(zeile('Story_V2').querySelector('.ud-chip--final')).not.toBeNull();
  });

  it('Menü: belegtes Format wird ergänzt, freies Format ist leer', async () => {
    await oeffne([FS2, FINAL_916]);

    selectWrapper('storys-final-select', 'Story_V2').querySelector('.table-select__trigger').click();
    const eintraege = [...document.querySelectorAll('.table-select__portal .table-select__item')]
      .map(el => el.textContent.replace(/\s+/g, ' ').trim());

    expect(eintraege).toEqual([
      '9:16 story_final_9x16.mp4 wird ergänzt',
      '4:5 Noch keine Datei Übernehmen',
      '1:1 Noch keine Datei Übernehmen',
    ]);
    expect(document.querySelector('.table-select__portal .table-select__titel').textContent)
      .toBe('Als Finale Version übernehmen');
  });

  it('Format wählen legt einen Verweis in derselben Story an, ohne Upload', async () => {
    const { backgroundUploadService } = await import('../core/BackgroundUploadService.js');
    const enqueue = vi.spyOn(backgroundUploadService, 'enqueueStorysJob');
    await oeffne([FS2, FINAL_916]);

    waehle('storys-final-select', 'Story_V2', '4:5');

    await vi.waitFor(() => expect(sb._log.some(e => e.op === 'insert' && e.table === 'kooperation_story_asset')).toBe(true));
    const eintrag = sb._log.find(e => e.op === 'insert' && e.table === 'kooperation_story_asset');
    expect(eintrag.data).toMatchObject({
      story_id: 'slot-1',
      video_id: 'video-1',
      file_url: 'https://dl/Story_V2',
      file_path: '/x/Story_V2.mp4',
      is_final: true,
      variant_name: '4:5',
      source_asset_id: 'Story_V2',
      ablage: 'sharepoint',
      item_id: 'item-Story_V2',
    });
    await vi.waitFor(() => expect(status()).toBe('Story 1 als 4:5 Finale Version übernommen'));
    expect(enqueue).not.toHaveBeenCalled();
    expect(document.querySelector('#upload-tab-storys [data-aktion="schliessen"] .mdc-btn__label').textContent).toBe('Fertig');
    enqueue.mockRestore();
  });

  it('Neues Format ersetzt nur den Verweis dieses Formats, nicht die anderen Formate der Datei', async () => {
    await oeffne([FS2, SPIEGEL_45]);

    waehle('storys-final-select', 'Story_V2', '1:1');

    await vi.waitFor(() => expect(sb._log.some(e => e.op === 'insert')).toBe(true));
    expect(sb._deleteFilter).toEqual([
      ['is_final', true], ['source_asset_id', 'Story_V2'], ['variant_name', '1:1'],
    ]);
  });

  it('Spiegel-Zeile zeigt Format, Namen der Quelle und Herkunft; der Chip der Quelle ist grün', async () => {
    await oeffne([FS2, FS1, FINAL_916, SPIEGEL_45]);

    const spiegel = zeile('spiegel-1');
    expect(spiegel.querySelector('.ud-format').textContent).toBe('4:5');
    expect(spiegel.querySelector('.ud-zeile__name').textContent).toBe('Story_V2.mp4');
    expect(spiegel.querySelector('.ud-zeile__meta').textContent).toBe('Story 1 · Aus Feedbackschleife 2 · 214 MB');
    expect(spiegel.querySelector('.ud-zeile__meta svg')).not.toBeNull();

    expect(zeile('Story_V2').querySelector('.ud-chip').classList.contains('ud-chip--final-aktiv')).toBe(true);
    expect(selectLabel('storys-final-select', 'Story_V2')).toBe('Final 4:5');
    expect(selectLabel('storys-final-select', 'Story_V1')).toBe('Als final');
  });

  it('bereits übernommenes Format ist im Menü gesperrt', async () => {
    await oeffne([FS2, FINAL_916, SPIEGEL_45]);

    selectWrapper('storys-final-select', 'Story_V2').querySelector('.table-select__trigger').click();
    const gesperrt = document.querySelector('.table-select__portal [data-value="4:5"]');
    expect(gesperrt.disabled).toBe(true);
    expect(gesperrt.textContent).toContain('Verknüpft');
  });

  it('Verweis lösen: löscht nur den Verweis dieser Quelle im Format, die Datei bleibt', async () => {
    await oeffne([FS2, FS1, FINAL_916, SPIEGEL_45]);

    zeile('spiegel-1').querySelector('[data-aktion="final-loesen"]').click();

    await vi.waitFor(() => expect(sb._log.some(e => e.op === 'delete')).toBe(true));
    expect(sb._log.filter(e => e.op === 'delete')).toEqual([{ op: 'delete', table: 'kooperation_story_asset' }]);
    expect(sb._deleteFilter).toEqual([
      ['is_final', true], ['source_asset_id', 'Story_V2'], ['variant_name', '4:5'],
    ]);
  });

  it('Verweise zählen im Footer nicht als "hochgeladen"', async () => {
    await oeffne([FS2, FINAL_916, SPIEGEL_45]);
    drawer.storysTab._seit = new Date('2026-12-01T00:00:00Z').getTime();
    drawer.storysTab._rendern();

    expect(status()).toBe('Noch keine Dateien gewählt');
  });

  it('Fehler beim Übernehmen: Meldung statt Erfolg', async () => {
    await oeffne([FS2]);
    const from = sb.from;
    sb.from = vi.fn((table) => {
      const t = from(table);
      return { ...t, insert: () => ({ select: () => ({ single: () => Promise.resolve({ data: null, error: new Error('Verbindung weg') }) }) }) };
    });

    waehle('storys-final-select', 'Story_V2', '1:1');

    await vi.waitFor(() => expect(document.querySelector('#upload-tab-storys .ud-meldung--fehler')).not.toBeNull());
    expect(document.querySelector('#upload-tab-storys .ud-meldung--fehler').textContent).toContain('Verbindung weg');
    expect(status()).not.toContain('Finale Version übernommen');
  });
});
