// videoTabFinal.js
// "Als final" im Video-Tab des Upload-Drawers (`h` = VideoTabHandler): eine vorhandene Datei aus einer
// Feedbackschleife wird als Finale Version übernommen, ohne sie neu hochzuladen. In der Finalen Version
// liegt dann ein Verweis auf dieselbe Datei (core/PromoteFinalAsset.js), hier als gespiegelte Zeile mit
// "Aus Feedbackschleife N". Der Verweis lässt sich wieder lösen, die Datei bleibt in der Feedbackschleife.
// Finale Versionen desselben Formats sammeln sich an, eine übernommene Datei ergänzt also nur.

import { FINAL_VARIANTS } from '../../core/VideoUploadUtils.js';
import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { markedSlotsForSource, promoteAssetToFinal, unmarkFinalSlot } from '../../core/PromoteFinalAsset.js';
import { assetName, groesseText, metaText } from './upload/uploadFormat.js';
import { loadExistingVideoAssets } from './videoTabExisting.js';

/** Feld des Format-Menüs ("Als final"); beginnt mit dem Tab-Präfix `video-`. */
export const FINAL_FELD = 'video-final-select';

const MENUE_TITEL = 'Als Finale Version übernehmen';
const HINWEIS = 'Wird verknüpft, nicht neu hochgeladen.';

const finaleDateien = h => h._existingAssets.filter(a => a.is_final);

/** Gespiegelte Zeile in der Finalen Version (Verweis auf eine Datei, nicht neu hochgeladen). */
export const istSpiegel = a => !!a?.is_final && !!a.source_asset_id;

/** Datei aus der Feedbackschleife, auf die eine gespiegelte Zeile verweist; null, wenn sie fehlt. */
export function spiegelQuelle(h, a) {
  if (!istSpiegel(a)) return null;
  return h._existingAssets.find(x => x.id === a.source_asset_id && !x.is_final) || null;
}

/** Menüeinträge je Format: leer, belegt (wird ergänzt) oder von dieser Datei schon belegt. */
function formatOptionen(h, a) {
  const alle = finaleDateien(h);
  return FINAL_VARIANTS.map((v) => {
    const imFormat = alle.filter(f => f.variant_name === v);
    if (imFormat.some(f => f.source_asset_id === a.id)) {
      return { value: v, pille: v, label: assetName(a), zusatz: 'Verknüpft', disabled: true };
    }
    if (!imFormat.length) return { value: v, pille: v, label: 'Noch keine Datei', aktion: 'Übernehmen' };
    const weitere = imFormat.length > 1 ? ` +${imFormat.length - 1}` : '';
    return { value: v, pille: v, label: `${assetName(imFormat[0])}${weitere}`, zusatz: 'wird ergänzt', zusatzTon: 'warnung' };
  });
}

/** Chip "Als final" bzw. "Final 4:5" (grün) für eine Datei aus einer Feedbackschleife. */
export function finalChip(h, a) {
  const belegt = markedSlotsForSource(finaleDateien(h), a.id);
  const markiert = FINAL_VARIANTS.filter(v => belegt.includes(v));
  return {
    feld: FINAL_FELD,
    itemId: a.id,
    label: markiert.length ? `Final ${markiert.join(' · ')}` : 'Als final',
    titel: MENUE_TITEL,
    variante: markiert.length ? 'final-aktiv' : 'final',
    icon: icon(markiert.length ? 'check' : 'flag', { size: 12, stroke: 1.8 }),
    menueTitel: MENUE_TITEL,
    hinweis: HINWEIS,
    optionen: formatOptionen(h, a),
  };
}

/** Zeile der Finalen Version für einen Verweis: Name und Größe der Quelle, Herkunft, × zum Lösen. */
export function spiegelEintrag(h, a, quelle) {
  const key = `video:${a.id}`;
  const herkunft = metaText(`Aus Feedbackschleife ${quelle.version_number || 1}`, groesseText(quelle.file_size));
  return {
    art: 'bestand',
    key,
    name: assetName(quelle),
    metaHtml: `${icon('link', { size: 12 })}${esc(herkunft)}`,
    posterKey: key,
    poster: h._posterSpeicher.url(key),
    typIcon: 'film',
    format: a.variant_name || '–',
    aktionen: [{ aktion: 'final-loesen', icon: 'x-mark', titel: 'Verknüpfung lösen', klasse: 'video-final-unlink', attrs: ` data-id="${esc(a.id)}"` }],
  };
}

const zeileSperren = (h, id) => {
  const zeile = h._pane()?.querySelector(`[data-key="video:${id}"]`);
  zeile?.classList.add('is-beschaeftigt');
  return () => zeile?.classList.remove('is-beschaeftigt');
};

/** Datei als Finale Version im Format `slot` übernehmen. */
export async function finalSetzen(h, assetId, slot) {
  const quelle = h._existingAssets.find(a => a.id === assetId && !a.is_final);
  if (!quelle || !FINAL_VARIANTS.includes(slot)) return;
  const entsperren = zeileSperren(h, assetId);
  try {
    const videoId = h.drawer.videoId;
    await promoteAssetToFinal('video', { ...quelle, video_id: quelle.video_id || videoId }, slot);
    h._finalHinweis = `${slot} als Finale Version übernommen`;
    await loadExistingVideoAssets(h);
    h.drawer.onFinaleChanged?.(videoId);
  } catch (err) {
    console.error('[VideoTabHandler] Als final übernehmen:', err);
    entsperren();
    h.showError(err.message || 'Übernehmen fehlgeschlagen');
  }
}

/** Verweis in der Finalen Version lösen; die Datei in der Feedbackschleife bleibt. */
export async function finalLoesen(h, assetId) {
  const spiegel = h._existingAssets.find(a => a.id === assetId && istSpiegel(a));
  if (!spiegel) return;
  const entsperren = zeileSperren(h, assetId);
  try {
    const videoId = h.drawer.videoId;
    await unmarkFinalSlot('video', videoId, spiegel.variant_name, spiegel.source_asset_id);
    h._finalHinweis = '';
    await loadExistingVideoAssets(h);
    h.drawer.onFinaleChanged?.(videoId);
  } catch (err) {
    console.error('[VideoTabHandler] Verknüpfung lösen:', err);
    entsperren();
    h.showError(err.message || 'Lösen fehlgeschlagen');
  }
}
