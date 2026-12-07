import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { VideoUploadDrawer } from '../modules/kampagne/VideoUploadDrawer.js';
import { TableSelect } from '../core/components/TableSelect.js';
import {
  createTrackingSupabase, defaultMetadaten, selectLabel, selectWerte, selectWrapper, waehle,
} from './VideoUploadDrawerTestKit.js';

function createMockSupabase(assets = []) {
  const chainable = () => {
    const chain = {
      eq: vi.fn(() => chain),
      order: vi.fn(() => chain),
      in: vi.fn(() => chain),
      then: Promise.resolve({ data: assets, error: null }).then.bind(Promise.resolve({ data: assets, error: null })),
    };
    return chain;
  };
  return {
    from: vi.fn((table) => ({
      select: vi.fn(() => chainable()),
      update: vi.fn((data) => ({
        eq: vi.fn(() => Promise.resolve({ error: null })),
        in: vi.fn(() => Promise.resolve({ error: null })),
      })),
      insert: vi.fn((data) => Promise.resolve({ error: null })),
    })),
  };
}

describe('VideoUploadDrawer', () => {
  let drawer;
  let tableSelect;

  beforeEach(() => {
    document.body.innerHTML = '';
    window.supabase = createMockSupabase();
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

  describe('Per-Item Versions-Dropdown', () => {
    it('zeigt kein globales Versions-Dropdown mehr', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      const globalSelect = document.getElementById('video-upload-version');
      expect(globalSelect).toBeNull();
    });

    it('zeigt Feedbackschleife-Dropdown pro Queue-Item', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      const file = new File(['x'], 'test.mp4', { type: 'video/mp4' });
      drawer.videoTab._addFiles([file]);

      const queueEl = document.getElementById('video-upload-queue');
      expect(queueEl.querySelectorAll('[data-field="video-version-select"]').length).toBe(1);
      // Standard-Select, kein natives <select>
      expect(queueEl.querySelector('select')).toBeNull();
      // 3 Feedbackschleifen + Finale Version
      expect(selectWerte('video-version-select', '0')).toEqual(['1', '2', '3', 'final']);
      const finale = selectWrapper('video-version-select', '0').querySelector('[data-value="final"]');
      expect(finale.querySelector('.table-select__item-label').textContent).toBe('Finale Version');
      expect(finale.querySelector('.table-select__zusatz').textContent).toBe('0 von 3');
      expect(finale.previousElementSibling.classList.contains('table-select__trenner')).toBe(true);
    });

    it('preselectFinal: neue Dateien starten mit Finale Version + 9:16', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn(), null, null, { preselectFinal: true });

      const file = new File(['x'], 'test.mp4', { type: 'video/mp4' });
      drawer.videoTab._addFiles([file]);

      expect(drawer.videoTab._queue[0].isFinal).toBe(true);
      expect(drawer.videoTab._queue[0].variantName).toBe('9:16');

      expect(selectWrapper('video-version-select', '0').dataset.value).toBe('final');
      expect(selectLabel('video-version-select', '0')).toBe('Finale');
      expect(selectWrapper('video-final-variant-select', '0')).not.toBeNull();
    });

    it('ohne preselectFinal starten neue Dateien als Feedbackschleife', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      const file = new File(['x'], 'test.mp4', { type: 'video/mp4' });
      drawer.videoTab._addFiles([file]);

      expect(drawer.videoTab._queue[0].isFinal).toBeUndefined();
      expect(drawer.videoTab._queue[0].versionNumber).toBe(1);
      // Name kommt aus dem Dateinamen: kein Freitextfeld mehr
      expect(document.querySelector('.video-variant-name-input')).toBeNull();
      expect(selectLabel('video-version-select', '0')).toBe('FS 1');
    });

    it('zeigt keinen separaten Finale-Tab mehr', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      expect(document.querySelector('[data-drawer-tab="finale"]')).toBeNull();
      expect(document.getElementById('upload-tab-finale')).toBeNull();
    });

    it('Finale Version: Format-Chip 9:16/4:5/1:1 erscheint, zurück zur Feedbackschleife verschwindet er', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      const file = new File(['x'], 'test.mp4', { type: 'video/mp4' });
      drawer.videoTab._addFiles([file]);

      waehle('video-version-select', '0', 'final');

      expect(drawer.videoTab._queue[0].isFinal).toBe(true);
      expect(drawer.videoTab._queue[0].variantName).toBe('9:16');
      expect(selectLabel('video-final-variant-select', '0')).toBe('9:16');
      expect(selectWerte('video-final-variant-select', '0')).toEqual(['9:16', '4:5', '1:1']);

      waehle('video-final-variant-select', '0', '4:5');
      expect(drawer.videoTab._queue[0].variantName).toBe('4:5');
      expect(drawer.videoTab._queue[0].formatManuell).toBe(true);

      waehle('video-version-select', '0', '2');
      expect(drawer.videoTab._queue[0].isFinal).toBe(false);
      expect(drawer.videoTab._queue[0].versionNumber).toBe(2);
      expect(selectWrapper('video-final-variant-select', '0')).toBeNull();
    });

    it('Wahl in einem anderen Tab (Storys, Stills) ändert die Warteschlange des Video-Tabs nicht', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());
      drawer.videoTab._addFiles([new File(['x'], 'test.mp4', { type: 'video/mp4' })]);

      document.dispatchEvent(new CustomEvent('table-select-change', {
        detail: { field: 'storys-version-select', itemId: '0', value: 'final', element: null },
      }));

      expect(drawer.videoTab._queue[0].isFinal).toBeUndefined();
    });
  });

  describe('Abgeleitete Felder kommen aus der DB', () => {
    it('Löschen: Kommentare weg, Zeile weg, Abgleich über onVideoAssetDeleted', async () => {
      const finale = {
        id: 'a-final', file_url: 'https://dl/x', file_path: '/x/v1.mp4', version_number: 1,
        variant_name: '9:16', is_current: false, is_final: true, created_at: '2026-01-01T00:00:00Z',
      };
      const sb = createTrackingSupabase([finale]);
      window.supabase = sb;
      const onVideoAssetDeleted = vi.fn();
      const onFinaleChanged = vi.fn();
      await drawer.open('video-1', defaultMetadaten, vi.fn(), null, null, { onVideoAssetDeleted, onFinaleChanged });

      await vi.waitFor(() => expect(document.querySelector('.existing-video-delete[data-id="a-final"]')).not.toBeNull());
      document.querySelector('.existing-video-delete[data-id="a-final"]').click();
      await vi.waitFor(() => expect(onFinaleChanged).toHaveBeenCalledWith('video-1'));

      expect(sb._log).toContainEqual({
        op: 'update', table: 'kooperation_video_zeitkommentar', data: { deleted_at: expect.any(String) },
      });
      expect(sb._log).toContainEqual({ op: 'delete', table: 'kooperation_video_asset' });
      expect(onVideoAssetDeleted).toHaveBeenCalledWith(finale);
      expect(sb._log.filter(e => e.op === 'update' && e.table === 'kooperation_video_asset')).toEqual([]);
    });
  });

  describe('Upload-Drawer Layout und Icons', () => {
    it('setzt drawer-panel--upload am Panel', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      const panel = document.getElementById('video-upload-drawer');
      expect(panel?.classList.contains('drawer-panel--upload')).toBe(true);
    });

    it('kein Link-Modus mehr: immer Dropzone, kein Chip, keine Link- oder Ordner-Felder', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', { ...defaultMetadaten, keinDropbox: true, folderUrl: 'https://contoso.sharepoint.com/:f:/g/abc' }, vi.fn());

      expect(document.getElementById('video-upload-dropzone')).not.toBeNull();
      expect(document.getElementById('external-links-chip')).toBeNull();
      expect(document.getElementById('video-link-add-btn')).toBeNull();
      expect(document.getElementById('video-folder-url-input')).toBeNull();
      expect(document.querySelector('[data-link-mode]')).toBeNull();
      expect(drawer.useExternalLinks).toBeUndefined();
    });
  });

  describe('Background Upload Integration', () => {
    it('close() schließt den Drawer auch wenn ein Background-Job für das Video läuft', async () => {
      const { backgroundUploadService } = await import('../core/BackgroundUploadService.js');
      const { runVideoUploadJob } = await import('../core/uploadJobs/runVideoUploadJob.js');
      const originalRunner = runVideoUploadJob;

      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      // Einen "hängenden" Job einreihen — Drawer muss trotzdem schließbar bleiben
      let resolveJob;
      const enqueueSpy = vi.spyOn(backgroundUploadService, 'enqueueVideoJob')
        .mockImplementation((payload) => {
          // Realer Service ist gestubbt; wir simulieren ihn minimal
          return 'fake-job-id';
        });
      vi.spyOn(backgroundUploadService, 'getActiveJobsForVideo').mockReturnValue([
        { id: 'fake-job-id', videoId: 'video-1', kind: 'video', status: 'running', items: [] },
      ]);

      // isAnyUploadActive darf NICHT mehr blockieren
      expect(drawer.isAnyUploadActive()).toBe(false);

      // close() funktioniert
      drawer.close();
      // Nach 300ms ist der DOM weg
      await new Promise(r => setTimeout(r, 350));
      expect(document.getElementById('video-upload-drawer')).toBeNull();

      enqueueSpy.mockRestore();
    });

    it('open() markiert den Video-Tab, wenn ein Job für die videoId läuft', async () => {
      const { backgroundUploadService } = await import('../core/BackgroundUploadService.js');
      const spy = vi.spyOn(backgroundUploadService, 'getActiveJobsForVideo').mockReturnValue([
        { id: 'fake', videoId: 'video-1', kind: 'video', status: 'running', items: [] },
      ]);

      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());

      expect(document.querySelector('.ud-tab[data-drawer-tab="video"] .ud-tab__lauf').hidden).toBe(false);
      expect(document.querySelector('.ud-tab[data-drawer-tab="bilder"] .ud-tab__lauf').hidden).toBe(true);
      expect(document.querySelector('#upload-tab-video [data-footer-status]').textContent).toContain('Hintergrund');
      spy.mockRestore();
    });
  });

  describe('Ansicht Liste/Raster', () => {
    beforeEach(() => {
      const werte = new Map();
      vi.stubGlobal('localStorage', {
        getItem: k => (werte.has(k) ? werte.get(k) : null),
        setItem: (k, v) => werte.set(k, String(v)),
        removeItem: k => werte.delete(k),
      });
    });
    afterEach(() => vi.unstubAllGlobals());

    it('schaltet den aktiven Tab auf Raster und merkt es sich je Tab', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());
      drawer.videoTab._addFiles([new File(['x'], 'test.mp4', { type: 'video/mp4' })]);
      expect(document.querySelector('#upload-tab-video .ud-liste .ud-zeile--neu')).not.toBeNull();

      document.querySelector('[data-seg="upload-ansicht"] [data-value="raster"]').click();

      expect(document.querySelector('#upload-tab-video .ud-raster .ud-kachel--neu')).not.toBeNull();
      expect(JSON.parse(localStorage.getItem('upload-drawer-ansicht'))).toEqual({ video: 'raster' });
    });

    it('Stills starten im Raster, der Umschalter folgt dem Tab', async () => {
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());
      const gewaehlt = () => document.querySelector('[data-seg="upload-ansicht"] [aria-checked="true"]').dataset.value;
      expect(gewaehlt()).toBe('liste');

      drawer._switchTab('bilder');
      expect(gewaehlt()).toBe('raster');
      expect(document.getElementById('upload-tab-video').hidden).toBe(true);
      expect(document.getElementById('upload-tab-bilder').hidden).toBe(false);
    });
  });

  describe('HEVC-Hinweis', () => {
    it('Datei mit H.265 wartet auf "Trotzdem hochladen" und blockiert den Rest nicht', async () => {
      const { backgroundUploadService } = await import('../core/BackgroundUploadService.js');
      const enqueue = vi.spyOn(backgroundUploadService, 'enqueueVideoJob').mockReturnValue('job-1');
      window.supabase = createMockSupabase([]);
      await drawer.open('video-1', defaultMetadaten, vi.fn());
      drawer.videoTab._addFiles([
        new File(['x'], 'hevc.mp4', { type: 'video/mp4' }),
        new File(['y'], 'h264.mp4', { type: 'video/mp4' }),
      ]);
      drawer.videoTab._queue[0].codec = 'hevc';
      drawer.videoTab._queue[1].codec = 'h264';
      drawer.videoTab._rendern();

      expect(document.querySelector('#upload-tab-video .ud-meldung--warnung')).not.toBeNull();
      document.getElementById('video-upload-submit-btn').click();

      expect(enqueue.mock.calls[0][0].queue.map(q => q.file.name)).toEqual(['h264.mp4']);
      expect(drawer.videoTab._queue.map(q => q.file.name)).toEqual(['hevc.mp4']);
      enqueue.mockRestore();
    });
  });
});
