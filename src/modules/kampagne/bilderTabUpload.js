// bilderTabUpload.js
// Upload der gewählten Stills im Upload-Drawer (`h` = BilderTabHandler): nacheinander nach
// SharePoint hochladen, Fortschritt je Datei im Tab, danach Asset-Zeilen anlegen.

import {
  buildVersionedFileName, buildFinalFileName, withStillIndex, createStillIndexCounter,
} from '../../core/VideoUploadUtils.js';
import { STILL_FINAL_VARIANT, updateStillCurrentFlags } from '../../core/stills/stillAssets.js';
import { ablageZielHolen, hochladenNachSharePoint, sharePointAssetFelder, uploadVerwerfen } from '../../core/ablage/ablageUpload.js';
import { titelAusDateiname } from '../../core/uploadJobs/runVideoUploadJob.js';

function stillFileName(metadaten, item, nextStillIndex) {
  const ext = (item.file.name.split('.').pop() || 'jpg');
  const baseFileName = item.isFinal
    ? buildFinalFileName(
        metadaten?.creatorName || '',
        metadaten?.unternehmen || '',
        metadaten?.kampagne || '',
        metadaten?.videoPosition || 1,
        item.variantName || STILL_FINAL_VARIANT,
        ext
      )
    : buildVersionedFileName(
        metadaten?.creatorName || '',
        metadaten?.unternehmen || '',
        metadaten?.kampagne || '',
        metadaten?.videoPosition || 1,
        item.versionNumber || 1,
        ext
      );
  return withStillIndex(baseFileName, nextStillIndex(baseFileName));
}

function stillZielBody(h, item, fileName) {
  return {
    typ: 'still',
    kooperation_id: h.drawer.kooperationId ?? null,
    kooperation_video_id: h.drawer.videoId || null,
    version_number: item.versionNumber || 1,
    is_final: !!item.isFinal,
    variant_name: (item.variantName || '').trim() || null,
    file_name: fileName,
    file_size: item.file.size,
  };
}

/** Balken einer Datei direkt setzen, ohne den Tab neu zu rendern. */
function balkenSetzen(h, item) {
  const fuellung = h._pane()?.querySelector(`[data-key="neu:${item.id}"] .ud-balken__fuellung`);
  if (fuellung) fuellung.style.width = `${Math.round(item.prozent || 0)}%`;
}

export async function handleBilderUpload(h) {
  if (h._queue.length === 0 || h._isUploadingImages) return;
  h._isUploadingImages = true;
  h._seit ||= Date.now();
  h._queue.forEach((q) => { q.status = 'wartet'; q.prozent = 0; });
  h._rendern();

  try {
    // Laufende Nummer pro Basis-Dateiname, damit mehrere Stills derselben Feedbackschleife
    // unterscheidbare Namen tragen. Start-Index = bereits belegte Namen dieses Videos
    // (plus unzugeordnete, die im selben Video-Ordner landen können).
    const relevantExisting = (h._existingImages || []).filter(img =>
      !h.drawer.videoId || img.video_id === h.drawer.videoId || img.video_id == null
    );
    const nextStillIndex = createStillIndexCounter(relevantExisting);
    const fileNames = h._queue.map(item => stillFileName(h.drawer.metadaten, item, nextStillIndex));

    const result = await uploadBilderSharePoint(h, fileNames);
    await finishBilderUpload(h, result);
  } catch (err) {
    console.error('Bilder-Upload fehlgeschlagen:', err);
    h._isUploadingImages = false;
    h._queue.forEach((q) => { delete q.status; });
    h.showError(err.message || 'Upload fehlgeschlagen');
  }
}

/**
 * Alle gewählten Bilder nach SharePoint; scheitert eins oder der Eintrag, werden alle verworfen.
 * Bilder liegen dort in der Runde ihres Videos (ohne Video beim ersten), einen Bilder-Ordner
 * der Kooperation gibt es nicht: bilder_folder_url bleibt unberührt.
 */
async function uploadBilderSharePoint(h, fileNames) {
  const rows = [];
  const uploadIds = [];

  try {
    for (let i = 0; i < h._queue.length; i++) {
      const item = h._queue[i];
      const file = item.file;
      item.status = 'laeuft';
      h._fortschritt = `Lade hoch … ${i + 1} von ${h._queue.length}`;
      h._rendern();

      const ziel = await ablageZielHolen(stillZielBody(h, item, fileNames[i]));
      const commit = await hochladenNachSharePoint({
        ziel,
        file,
        onProgress: ({ loaded, total }) => {
          item.prozent = total ? (loaded / total) * 100 : 0;
          balkenSetzen(h, item);
        },
      });
      uploadIds.push(ziel.upload_id);
      item.status = 'fertig';

      const felder = sharePointAssetFelder(commit);
      rows.push({
        kooperation_id: h.drawer.kooperationId,
        video_id: h.drawer.videoId || commit.video_id || null,
        ...felder,
        file_name: felder.file_name || fileNames[i],
        file_size: felder.file_size ?? file.size,
        titel: titelAusDateiname(file.name),
        version_number: item.versionNumber || 1,
        is_current: !item.isFinal,
        is_final: !!item.isFinal,
        variant_name: (item.variantName || '').trim() || null,
        uploaded_by: window.currentUser?.id || null,
        created_at: new Date().toISOString(),
      });
    }

    h._fortschritt = 'Speichere …';
    h._footerAktualisieren();
    const { error: insertErr } = await window.supabase
      .from('kooperation_bilder_asset')
      .insert(rows);
    if (insertErr) throw new Error(`Bilder konnten nicht gespeichert werden: ${insertErr.message}`);
  } catch (err) {
    await Promise.all(uploadIds.map(id => uploadVerwerfen(id)));
    throw err;
  }

  const videoIds = [...new Set(rows.map(r => r.video_id).filter(Boolean))];
  for (const videoId of videoIds) await updateStillCurrentFlags(videoId);
  return { hasFinal: rows.some(r => r.is_final) };
}

async function finishBilderUpload(h, { hasFinal }) {
  h._isUploadingImages = false;
  h._queueLeeren();

  if (typeof h.drawer.onBilderSuccess === 'function') h.drawer.onBilderSuccess(null);
  if (hasFinal) h.drawer.onFinaleChanged?.(h.drawer.videoId);

  await h._loadExistingImages();
}
