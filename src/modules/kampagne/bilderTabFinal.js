// bilderTabFinal.js
// "Als final" im Stills-Tab des Upload-Drawers (`h` = BilderTabHandler): ein vorhandenes Still aus einer
// Feedbackschleife wird als Finale Version übernommen, ohne es neu hochzuladen. In der Finalen Version liegt
// dann ein Verweis auf dieselbe Datei (core/PromoteFinalAsset.js), hier als gespiegelte Zeile mit
// "Aus Feedbackschleife N". Der Verweis lässt sich wieder lösen, die Datei bleibt in der Feedbackschleife.
// Stills haben kein Format; promoteAssetToFinal ersetzt beim Übernehmen die bisherigen finalen Stills
// des Videos, das Menü weist darauf hin.

import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { markedSlotsForSource, promoteAssetToFinal, STILL_FINAL_VARIANT } from '../../core/PromoteFinalAsset.js';
import { assetName, groesseText, metaText } from './upload/uploadFormat.js';
import { HINWEIS, MENUE_TITEL, zeileSperren } from './upload/uploadFinal.js';
import { loadExistingImages } from './bilderTabExisting.js';

/** Feld des Menüs ("Als final"); beginnt mit dem Tab-Präfix `bilder-`. */
export const FINAL_FELD = 'bilder-final-select';

/** Finale Stills dieses Videos. */
const finaleStills = h => h._existingImages.filter(i => i.is_final && i.video_id === h.drawer.videoId);

/** Gespiegelte Zeile in der Finalen Version (Verweis auf eine Datei, nicht neu hochgeladen). */
export const istSpiegel = img => !!img?.is_final && !!img.source_asset_id;

/** Still aus der Feedbackschleife, auf das eine gespiegelte Zeile verweist; null, wenn es fehlt. */
export function spiegelQuelle(h, img) {
  if (!istSpiegel(img)) return null;
  return h._existingImages.find(x => x.id === img.source_asset_id && !x.is_final) || null;
}

/** Menüeintrag: leer, ersetzt bisherige finale Stills oder von diesem Still schon belegt. */
function stillOption(h, img) {
  const finals = finaleStills(h);
  const pille = STILL_FINAL_VARIANT;
  if (finals.some(f => f.source_asset_id === img.id)) {
    return { value: pille, pille, label: assetName(img), zusatz: 'Verknüpft', disabled: true };
  }
  if (!finals.length) return { value: pille, pille, label: 'Noch kein Still', aktion: 'Übernehmen' };
  const weitere = finals.length > 1 ? ` +${finals.length - 1}` : '';
  return { value: pille, pille, label: `${assetName(finals[0])}${weitere}`, zusatz: 'wird ersetzt', zusatzTon: 'warnung' };
}

/** Chip "Als final" bzw. "Final" (grün) für ein Still aus einer Feedbackschleife. */
export function finalChip(h, img) {
  const markiert = markedSlotsForSource(finaleStills(h), img.id).length > 0;
  return {
    feld: FINAL_FELD,
    itemId: img.id,
    label: markiert ? 'Final' : 'Als final',
    titel: MENUE_TITEL,
    variante: markiert ? 'final-aktiv' : 'final',
    icon: icon(markiert ? 'check' : 'flag', { size: 12, stroke: 1.8 }),
    menueTitel: MENUE_TITEL,
    hinweis: HINWEIS,
    optionen: [stillOption(h, img)],
  };
}

/** Zeile der Finalen Version für einen Verweis: Name und Größe der Quelle, Herkunft, × zum Lösen. */
export function spiegelEintrag(h, img, quelle) {
  const key = `still:${img.id}`;
  const herkunft = metaText(`Aus Feedbackschleife ${quelle.version_number || 1}`, groesseText(quelle.file_size));
  return {
    art: 'bestand',
    key,
    name: assetName(quelle),
    metaHtml: `${icon('link', { size: 12 })}${esc(herkunft)}`,
    posterKey: key,
    poster: h._posterSpeicher.url(key),
    typIcon: 'photo',
    tags: [],
    aktionen: [{ aktion: 'final-loesen', icon: 'x-mark', titel: 'Verknüpfung lösen', klasse: 'bilder-final-unlink', attrs: ` data-id="${esc(img.id)}"` }],
  };
}

/** Änderungen am Bestand melden: Tabelle (Stills) und Detailseite (Finale). */
function bestandMelden(h) {
  h.drawer.onBilderChanged?.();
  h.drawer.onFinaleChanged?.(h.drawer.videoId);
}

/** Still als Finale Version übernehmen. */
export async function finalSetzen(h, assetId) {
  const quelle = h._existingImages.find(i => i.id === assetId && !i.is_final);
  if (!quelle || h._isUploadingImages) return;
  const entsperren = zeileSperren(h, `still:${assetId}`);
  try {
    await promoteAssetToFinal('still', {
      ...quelle,
      video_id: quelle.video_id || h.drawer.videoId,
      kooperation_id: quelle.kooperation_id || h.drawer.kooperationId,
    });
    h._finalHinweis = 'Still als Finale Version übernommen';
    await loadExistingImages(h);
    bestandMelden(h);
  } catch (err) {
    console.error('[BilderTabHandler] Als final übernehmen:', err);
    entsperren();
    h.showError(err.message || 'Übernehmen fehlgeschlagen');
  }
}

/**
 * Verweis in der Finalen Version lösen; das Still in der Feedbackschleife bleibt. Gelöscht wird nur die
 * Verweiszeile (nicht über unmarkFinalSlot, das alle finalen Stills des Videos entfernt).
 */
export async function finalLoesen(h, assetId) {
  const spiegel = h._existingImages.find(i => i.id === assetId && istSpiegel(i));
  if (!spiegel || h._isUploadingImages) return;
  const entsperren = zeileSperren(h, `still:${assetId}`);
  try {
    const { error } = await window.supabase.from('kooperation_bilder_asset').delete().eq('id', spiegel.id);
    if (error) throw error;
    h._finalHinweis = '';
    await loadExistingImages(h);
    bestandMelden(h);
  } catch (err) {
    console.error('[BilderTabHandler] Verknüpfung lösen:', err);
    entsperren();
    h.showError(err.message || 'Lösen fehlgeschlagen');
  }
}
