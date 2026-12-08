// bilderTabExisting.js
// Vorhandene Stills im Stills-Tab des Upload-Drawers (`h` = BilderTabHandler):
// laden, einem Video zuordnen, löschen.

import { ablageDateiLoeschen, ablageBildVerschieben } from '../../core/ablage/ablageApi.js';
import { istSharePoint, mitAblage } from '../../core/ablage/ablageLink.js';

// Alle Ablage-Spalten, damit "Als final" die Quelle vollständig an den Verweis weitergeben kann
const ASSET_SPALTEN = 'id, kooperation_id, video_id, file_url, file_path, file_name, file_size, titel, version_number, is_current, is_final, variant_name, source_asset_id, created_at';

export function getKoopVideos(h) {
  const videos = h.drawer.metadaten?.videos || [];
  return videos.slice().sort((a, b) => (a.position || 1) - (b.position || 1));
}

export async function loadExistingImages(h) {
  try {
    if (!h.drawer.kooperationId) {
      h._existingImages = [];
    } else {
      const { data, error } = await window.supabase
        .from('kooperation_bilder_asset')
        .select(mitAblage(ASSET_SPALTEN))
        .eq('kooperation_id', h.drawer.kooperationId)
        .order('file_name', { ascending: true });
      if (error) throw error;
      h._existingImages = data || [];
    }
    h._existingVersions = [...new Set(
      h._existingImages
        .filter(a => !a.is_final && a.video_id === h.drawer.videoId)
        .map(a => a.version_number)
        .filter(v => typeof v === 'number')
    )];
  } catch (err) {
    console.error('Bilder laden fehlgeschlagen:', err);
    h._meldungen.push({ ton: 'fehler', titel: 'Vorhandene Stills', text: 'Konnten nicht geladen werden.' });
  }
  h._initialized = true;
  h._rendern();
}

// Ordnet ein Bild einem Video zu (oder hebt die Zuordnung auf). SharePoint-Dateien werden
// physisch in den Ziel-Unterordner verschoben, Altbestand (nur Link) nur per DB.
export async function assignImageToVideo(h, assetId, newVideoId) {
  const img = h._existingImages.find(i => i.id === assetId);
  if (!img) return;
  const currentVideoId = img.video_id || null;
  const targetVideoId = newVideoId || null;
  if (currentVideoId === targetVideoId) return;

  // Zeile sperren, bis das Verschieben durch ist (Neu-Rendern nach dem Laden hebt die Sperre auf)
  h._pane()?.querySelector(`[data-key="still:${assetId}"]`)?.classList.add('is-beschaeftigt');
  try {
    let newFilePath = img.file_path || null;
    let videoId = targetVideoId;

    if (istSharePoint(img)) {
      // Server verschiebt in den Ordner des Ziel-Videos und setzt video_id gleich mit.
      // Ohne Ziel-Video landet das Bild beim ersten Video der Kooperation.
      const moved = await ablageBildVerschieben(assetId, targetVideoId);
      newFilePath = moved.file_path || newFilePath;
      videoId = moved.video_id ?? targetVideoId;
    }

    const { error: updErr } = await window.supabase
      .from('kooperation_bilder_asset')
      .update({ video_id: videoId, file_path: newFilePath })
      .eq('id', assetId);
    if (updErr) throw updErr;

    h.drawer.onBilderChanged?.();
    await loadExistingImages(h);
  } catch (err) {
    console.error('Bild-Zuordnung fehlgeschlagen:', err);
    h.showError(err.message || 'Zuordnung fehlgeschlagen');
  }
}

export async function deleteExistingImage(h, assetId) {
  if (h._isUploadingImages) return;
  const zeile = h._pane()?.querySelector(`[data-key="still:${assetId}"]`);
  zeile?.classList.add('is-loeschen');

  try {
    if (istSharePoint((h._existingImages || []).find(i => i.id === assetId))) {
      await ablageDateiLoeschen('still', assetId);
    }

    await window.supabase
      .from('kooperation_bilder_asset')
      .delete()
      .eq('id', assetId);

    const koopId = h.drawer.kooperationId;
    const { count } = await window.supabase
      .from('kooperation_bilder_asset')
      .select('id', { count: 'exact', head: true })
      .eq('kooperation_id', koopId);

    if ((count ?? 0) === 0) {
      await window.supabase
        .from('kooperationen')
        .update({ bilder_folder_url: null })
        .eq('id', koopId);
      h.drawer.onBilderCleared?.();
    } else {
      h.drawer.onBilderChanged?.();
    }

    await loadExistingImages(h);
  } catch (err) {
    console.error('Bild löschen fehlgeschlagen:', err);
    zeile?.classList.remove('is-loeschen');
    h.showError(err.message || 'Löschen fehlgeschlagen');
  }
}
