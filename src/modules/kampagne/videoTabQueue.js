// videoTabQueue.js
// Warteschlange im Video-Tab des Upload-Drawers (`h` = VideoTabHandler): Dateien prüfen und
// aufnehmen, Ablage (Feedbackschleife / Finale) und Format je Datei ändern, Zielrunde setzen.

import {
  FINAL_VARIANTS,
  MAX_VERSIONS,
  MAX_VIDEO_SIZE,
  VIDEO_EXTENSIONS,
  VIDEO_MIME_TYPES,
} from '../../core/VideoUploadUtils.js';
import { anzahl, groesseText, naechstesFormat, rundeKurz } from './upload/uploadFormat.js';
import { neueEintragId } from './upload/uploadPane.js';

/** @returns {string|null} Grund der Ablehnung oder null, wenn die Datei hochgeladen werden darf */
export function videoDateiFehler(file) {
  if (file.size > MAX_VIDEO_SIZE) return `Zu groß (${groesseText(file.size)}, max. ${groesseText(MAX_VIDEO_SIZE)})`;
  if (!VIDEO_MIME_TYPES.includes(file.type) && !VIDEO_EXTENSIONS.test(file.name)) {
    return 'Kein unterstütztes Videoformat (MP4, MOV, AVI, MKV, WebM)';
  }
  return null;
}

/**
 * Neuer Eintrag: Finale, wenn vorgewählt oder über einen Format-Slot gewählt, sonst die Zielrunde.
 * @param {{ isFinal?: boolean, variantName?: string }|null} ziel
 */
export function newQueueEntry(h, base, ziel = null, einzeln = true) {
  const entry = { id: neueEintragId(), ...base };
  if (ziel?.isFinal || (!ziel && h.drawer.preselectFinal)) {
    return {
      ...entry,
      variantName: ziel?.variantName || FINAL_VARIANTS[0],
      formatManuell: !!ziel?.variantName && einzeln,
      versionNumber: 1,
      isFinal: true,
    };
  }
  return { ...entry, variantName: '', versionNumber: h._ziel() };
}

export function dateienAufnehmen(h, files, ziel = null) {
  for (const file of files) {
    const fehler = videoDateiFehler(file);
    if (fehler) {
      h._abgelehnt(file, fehler);
      continue;
    }
    if (h._queue.some(q => q.file.name === file.name && q.file.size === file.size)) continue;
    const q = newQueueEntry(h, { file }, ziel, files.length === 1);
    h._queue.push(q);
    h._codecPruefen(q);
    h._vorschau.video(q);
  }
  h._rendern();
}

/** Ablage- und Format-Chips einer gewählten Datei. */
export function videoChips(h, q, idx) {
  const inRunde = r => h._existingAssets.filter(a => !a.is_final && a.version_number === r).length;
  const optionen = Array.from({ length: MAX_VERSIONS }, (_, k) => k + 1).map(r => ({
    value: String(r),
    label: `Feedbackschleife ${r}`,
    zusatz: inRunde(r) ? anzahl(inRunde(r), 'Datei', 'Dateien') : 'neu',
    selected: !q.isFinal && q.versionNumber === r,
  }));
  const formateBelegt = new Set(h._existingAssets.filter(a => a.is_final).map(a => a.variant_name)).size;
  optionen.push(
    { trenner: true },
    { value: 'final', label: 'Finale Version', zusatz: `${formateBelegt} von ${FINAL_VARIANTS.length}`, selected: !!q.isFinal },
  );
  const chips = [];
  if (q.isFinal) {
    chips.push({
      feld: 'video-final-variant-select', itemId: idx, label: q.variantName, titel: 'Format',
      optionen: FINAL_VARIANTS.map(v => ({ value: v, label: v, selected: v === q.variantName })),
    });
  }
  chips.push({ feld: 'video-version-select', itemId: idx, label: q.isFinal ? 'Finale' : rundeKurz(q.versionNumber), titel: 'Ablage', optionen });
  return chips;
}

/**
 * Änderung an einem Chip-Select übernehmen (Detail von table-select-change).
 * @returns {boolean} true, wenn behandelt
 */
export function chipAenderung(h, { field, itemId, value }) {
  const q = h._queue[Number(itemId)];
  if (!q) return false;
  if (field === 'video-version-select') {
    if (value === 'final') {
      q.isFinal = true;
      q.versionNumber = 1;
      q.variantName = naechstesFormat(q.breite, q.hoehe) || FINAL_VARIANTS[0];
      q.formatManuell = false;
    } else {
      q.isFinal = false;
      q.variantName = '';
      q.versionNumber = parseInt(value, 10) || 1;
    }
  } else if (field === 'video-final-variant-select') {
    q.variantName = value;
    q.formatManuell = true;
  } else {
    return false;
  }
  h._rendern();
  return true;
}

/** Zielrunde wechseln; Dateien, die auf die alte Zielrunde zeigten, ziehen mit. */
export function rundeSetzen(h, runde) {
  const alt = h._ziel();
  h._zielRunde = runde;
  h._queue.forEach((q) => { if (!q.isFinal && q.versionNumber === alt) q.versionNumber = runde; });
  h._rendern();
}
