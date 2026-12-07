// videoTabExisting.js
// Vorhandene Videos im Video-Tab des Upload-Drawers (`h` = VideoTabHandler):
// laden, löschen, ersetzen. "Als final" steht in videoTabFinal.js.

import { deleteAssetWithFile } from '../../core/assetDelete.js';
import { syncVideoAssetsAfterDelete } from '../../core/VideoDeleteHelper.js';
import { backgroundUploadService } from '../../core/BackgroundUploadService.js';
import { mitAblage } from '../../core/ablage/ablageLink.js';
import { videoDateiFehler } from './videoTabQueue.js';

// Alle Ablage-Spalten, damit "Als final" die Quelle vollständig an den Verweis weitergeben kann
const ASSET_SPALTEN = 'id, video_id, file_url, file_path, file_name, file_size, titel, description, version_number, variant_name, is_current, is_final, source_asset_id, created_at';

export async function loadExistingVideoAssets(h) {
  try {
    if (!h.drawer.videoId) {
      h._existingAssets = [];
    } else {
      const { data, error } = await window.supabase
        .from('kooperation_video_asset')
        .select(mitAblage(ASSET_SPALTEN))
        .eq('video_id', h.drawer.videoId)
        .order('version_number', { ascending: true });
      if (error) throw error;
      h._existingAssets = data || [];
    }
    h._existingVersions = [...new Set(
      h._existingAssets.filter(a => !a.is_final).map(a => a.version_number).filter(v => typeof v === 'number')
    )];
  } catch (err) {
    console.error('[VideoTabHandler] vorhandene Videos laden:', err);
    h._meldungen.push({ ton: 'fehler', titel: 'Vorhandene Videos', text: 'Konnten nicht geladen werden.' });
  }
  h._geladen = true;
  h._rendern();
}

export async function deleteExistingAsset(h, asset) {
  const zeile = h._pane()?.querySelector(`[data-key="video:${asset.id}"]`);
  zeile?.classList.add('is-loeschen');
  try {
    const videoId = h.drawer.videoId;
    await deleteAssetWithFile({ type: 'video', id: asset.id, asset });
    if (typeof h.drawer.onVideoAssetDeleted === 'function') await h.drawer.onVideoAssetDeleted(asset);
    else await syncVideoAssetsAfterDelete(videoId);

    await loadExistingVideoAssets(h);
    if (asset.is_final) h.drawer.onFinaleChanged?.(videoId);
  } catch (err) {
    console.error('Video-Asset löschen fehlgeschlagen:', err);
    zeile?.classList.remove('is-loeschen');
    h.showError(err.message || 'Löschen fehlgeschlagen');
  }
}

/** Gewählte Datei als Ersatz im Hintergrund hochladen. */
export function replaceMitDatei(h, { ersetzen, versionNumber, variantName }, file) {
  const fehler = videoDateiFehler(file);
  if (fehler) {
    h._abgelehnt(file, fehler);
    h._rendern();
    return;
  }
  h._listenForVideoDone();
  const jobId = backgroundUploadService.enqueueVideoReplaceJob({
    videoId: h.drawer.videoId,
    metadaten: h.drawer.metadaten,
    file,
    assetId: ersetzen,
    versionNumber,
    variantName,
  });
  h._eigeneJobs.add(jobId);
  h._seit ||= Date.now();
  h._rendern();
}
