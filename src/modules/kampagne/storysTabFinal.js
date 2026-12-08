// storysTabFinal.js
// "Als final" im Storys-Tab des Upload-Drawers (`h` = StorysTabHandler): eine vorhandene Story-Datei aus
// einer Feedbackschleife wird als Finale Version derselben Story übernommen, ohne sie neu hochzuladen.
// In der Finalen Version liegt dann ein Verweis auf dieselbe Datei (core/PromoteFinalAsset.js), hier als
// gespiegelte Zeile mit "Aus Feedbackschleife N". Der Verweis lässt sich wieder lösen, die Datei bleibt in
// der Feedbackschleife. Aufbau wie videoTabFinal.js, nur je Story: Finale Versionen desselben Formats
// sammeln sich an, eine übernommene Datei ergänzt also nur.

import { FINAL_VARIANTS } from '../../core/VideoUploadUtils.js';
import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { markedSlotsForSource, promoteAssetToFinal, unmarkFinalSlot } from '../../core/PromoteFinalAsset.js';
import { groesseText, metaText } from './upload/uploadFormat.js';
import { HINWEIS, MENUE_TITEL, zeileSperren } from './upload/uploadFinal.js';

/** Feld des Format-Menüs ("Als final"); beginnt mit dem Tab-Präfix `storys-`. */
export const FINAL_FELD = 'storys-final-select';

const finaleDateien = slot => slot.assets.filter(a => a.is_final);

/** Gespiegelte Zeile in der Finalen Version (Verweis auf eine Datei, nicht neu hochgeladen). */
export const istSpiegel = a => !!a?.is_final && !!a.source_asset_id;

/** Anzeigename einer Story-Datei. */
export const storyDateiName = (slot, a) => a.titel || a.file_name || `Story ${slot.slot_index}`;

/** Datei aus der Feedbackschleife, auf die eine gespiegelte Zeile verweist; null, wenn sie fehlt. */
export function spiegelQuelle(slot, a) {
  if (!istSpiegel(a)) return null;
  return slot.assets.find(x => x.id === a.source_asset_id && !x.is_final) || null;
}

/** Menüeinträge je Format: leer, belegt (wird ergänzt) oder von dieser Datei schon belegt. */
function formatOptionen(slot, a) {
  const alle = finaleDateien(slot);
  return FINAL_VARIANTS.map((v) => {
    const imFormat = alle.filter(f => f.variant_name === v);
    if (imFormat.some(f => f.source_asset_id === a.id)) {
      return { value: v, pille: v, label: storyDateiName(slot, a), zusatz: 'Verknüpft', disabled: true };
    }
    if (!imFormat.length) return { value: v, pille: v, label: 'Noch keine Datei', aktion: 'Übernehmen' };
    const weitere = imFormat.length > 1 ? ` +${imFormat.length - 1}` : '';
    return { value: v, pille: v, label: `${storyDateiName(slot, imFormat[0])}${weitere}`, zusatz: 'wird ergänzt', zusatzTon: 'warnung' };
  });
}

/** Chip "Als final" bzw. "Final 4:5" (grün) für eine Datei aus einer Feedbackschleife der Story `slot`. */
export function finalChip(slot, a) {
  const belegt = markedSlotsForSource(finaleDateien(slot), a.id);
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
    optionen: formatOptionen(slot, a),
  };
}

/** Zeile der Finalen Version für einen Verweis: Name und Größe der Quelle, Herkunft, × zum Lösen. */
export function spiegelEintrag(h, slot, a, quelle) {
  const key = `story:${a.id}`;
  const herkunft = metaText(`Story ${slot.slot_index}`, `Aus Feedbackschleife ${quelle.version_number || 1}`, groesseText(quelle.file_size));
  return {
    art: 'bestand',
    key,
    name: storyDateiName(slot, quelle),
    metaHtml: `${icon('link', { size: 12 })}${esc(herkunft)}`,
    posterKey: key,
    poster: h._posterSpeicher.url(key),
    typIcon: 'film',
    format: a.variant_name || '–',
    aktionen: [{ aktion: 'final-loesen', icon: 'x-mark', titel: 'Verknüpfung lösen', klasse: 'storys-final-unlink', attrs: ` data-id="${esc(a.id)}"` }],
  };
}

/** Datei als Finale Version im Format `format` übernehmen. */
export async function finalSetzen(h, assetId, format) {
  const slot = h._storySlots.find(s => s.assets.some(a => a.id === assetId && !a.is_final));
  const quelle = slot?.assets.find(a => a.id === assetId);
  if (!quelle || !FINAL_VARIANTS.includes(format)) return;
  const entsperren = zeileSperren(h, `story:${assetId}`);
  try {
    await promoteAssetToFinal('story', {
      ...quelle,
      story_id: quelle.story_id || slot.id,
      video_id: quelle.video_id || h.drawer.videoId,
    }, format);
    h._finalHinweis = `Story ${slot.slot_index} als ${format} Finale Version übernommen`;
    await h._loadExistingStorys();
  } catch (err) {
    console.error('[StorysTabHandler] Als final übernehmen:', err);
    entsperren();
    h.showError(err.message || 'Übernehmen fehlgeschlagen');
  }
}

/** Verweis in der Finalen Version lösen; die Datei in der Feedbackschleife bleibt. */
export async function finalLoesen(h, assetId) {
  const spiegel = h._storySlots.flatMap(s => s.assets).find(a => a.id === assetId && istSpiegel(a));
  if (!spiegel) return;
  const entsperren = zeileSperren(h, `story:${assetId}`);
  try {
    await unmarkFinalSlot('story', h.drawer.videoId, spiegel.variant_name, spiegel.source_asset_id);
    h._finalHinweis = '';
    await h._loadExistingStorys();
  } catch (err) {
    console.error('[StorysTabHandler] Verknüpfung lösen:', err);
    entsperren();
    h.showError(err.message || 'Lösen fehlgeschlagen');
  }
}
