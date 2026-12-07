// storysTabQueue.js
// Warteschlange im Storys-Tab des Upload-Drawers (`h` = StorysTabHandler): Dateien prüfen und
// Story und Feedbackschleife vorbelegen, Chips je Datei, Änderungen übernehmen.

import {
  getAvailableVersions, MAX_VERSIONS, FINAL_VARIANTS,
  VIDEO_EXTENSIONS, VIDEO_MIME_TYPES, MAX_STORY_SIZE,
} from '../../core/VideoUploadUtils.js';
import { groesseText, naechstesFormat, rundeKurz } from './upload/uploadFormat.js';
import { neueEintragId } from './upload/uploadPane.js';

export const NEUE_STORY = '__new__';

export function storyDateiFehler(file) {
  if (file.size > MAX_STORY_SIZE) return `Zu groß (${groesseText(file.size)}, max. ${groesseText(MAX_STORY_SIZE)})`;
  if (!VIDEO_MIME_TYPES.includes(file.type) && !VIDEO_EXTENSIONS.test(file.name)) {
    return 'Kein unterstütztes Videoformat (MP4, MOV, AVI, MKV, WebM)';
  }
  return null;
}

/** Version für eine Datei, die einem Slot zugeordnet wird: Zielrunde, falls dort noch frei. */
export function versionFuerSlot(h, slot) {
  if (!slot) return 1;
  const ziel = h._ziel();
  if (!(slot.existingVersions || []).includes(ziel)) return ziel;
  return getAvailableVersions(slot.existingVersions || [], MAX_VERSIONS)[0] || 1;
}

/**
 * In Feedbackschleife 2+ gehen neue Dateien der Reihe nach an die Storys, die dort noch keine
 * Datei haben (und noch keine gewählte); übrige Dateien werden neue Storys.
 */
function freieSlots(h) {
  const ziel = h._ziel();
  if (ziel <= 1) return [];
  const belegt = new Set(h._queue.filter(q => !q.isFinal && q.versionNumber === ziel).map(q => q.slotId));
  return h._storySlots
    .filter(s => !(s.existingVersions || []).includes(ziel) && !belegt.has(s.id))
    .sort((a, b) => (a.slot_index || 0) - (b.slot_index || 0));
}

export function dateienAufnehmen(h, files, ziel = null) {
  const frei = ziel ? [] : freieSlots(h);
  for (const file of files) {
    const fehler = storyDateiFehler(file);
    if (fehler) {
      h._abgelehnt(file, fehler);
      continue;
    }
    if (h._queue.some(q => q.file.name === file.name && q.file.size === file.size)) continue;
    let q;
    if (ziel?.isFinal) {
      q = { id: neueEintragId(), file, slotId: ziel.slotId, versionNumber: 1, isFinal: true, variantName: FINAL_VARIANTS[0] };
    } else {
      const slot = frei.shift() || null;
      q = { id: neueEintragId(), file, slotId: slot?.id || NEUE_STORY, versionNumber: slot ? h._ziel() : 1, variantName: '' };
    }
    h._queue.push(q);
    h._codecPruefen(q);
    h._vorschau.video(q);
  }
  h._rendern();
}

export function storyLabel(h, slotId) {
  if (slotId === NEUE_STORY) return 'Neue Story';
  const slot = h._storySlots.find(s => s.id === slotId);
  return slot ? `Story ${slot.slot_index}` : 'Story';
}

export function storyChips(h, q, idx) {
  const slot = h._storySlots.find(s => s.id === q.slotId) || null;
  const slotOptionen = [{ value: NEUE_STORY, label: 'Neue Story', selected: q.slotId === NEUE_STORY }]
    .concat(h._storySlots.map(s => ({
      value: s.id,
      label: `Story ${s.slot_index}`,
      zusatz: s.currentVersion ? `zuletzt FS ${s.currentVersion}` : '',
      selected: q.slotId === s.id,
    })));
  const versionOptionen = Array.from({ length: MAX_VERSIONS }, (_, k) => k + 1).map(v => ({
    value: String(v),
    label: `Feedbackschleife ${v}`,
    zusatz: slot?.existingVersions?.includes(v) ? 'hinzufügen' : '',
    selected: !q.isFinal && q.versionNumber === v,
  }));
  versionOptionen.push({ trenner: true }, { value: 'final', label: 'Finale Version', selected: !!q.isFinal });

  const chips = [{ feld: 'storys-slot-select', itemId: idx, label: storyLabel(h, q.slotId), titel: 'Story', optionen: slotOptionen }];
  if (q.isFinal) {
    chips.push({
      feld: 'storys-final-variant-select', itemId: idx, label: q.variantName, titel: 'Format',
      optionen: FINAL_VARIANTS.map(v => ({ value: v, label: v, selected: v === q.variantName })),
    });
  }
  chips.push({ feld: 'storys-version-select', itemId: idx, label: q.isFinal ? 'Finale' : rundeKurz(q.versionNumber), titel: 'Ablage', optionen: versionOptionen });
  return chips;
}

/** Änderung an einem Chip-Select übernehmen (Detail von table-select-change). */
export function chipAenderung(h, { field, itemId, value }) {
  const q = h._queue[Number(itemId)];
  if (!q) return;
  if (field === 'storys-slot-select') {
    q.slotId = value;
    // Finale-Auswahl bleibt beim Slot-Wechsel erhalten
    if (!q.isFinal) q.versionNumber = versionFuerSlot(h, h._storySlots.find(s => s.id === value) || null);
  } else if (field === 'storys-version-select') {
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
  } else if (field === 'storys-final-variant-select') {
    q.variantName = value;
    q.formatManuell = true;
  } else {
    return;
  }
  h._rendern();
}
