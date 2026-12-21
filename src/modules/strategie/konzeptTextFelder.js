// konzeptTextFelder.js
// Speichern der O4-Textzellen: Konzept-Titel und Hook schreiben in beschreibung_struktur
// (beschreibung bleibt daraus abgeleitet), Hook-Varianten in hook_varianten.
// Aufgerufen aus handleFieldUpdate, sobald ein Feld eines dieser Typen blurt.

import { strategieService } from './StrategieService.js';
import { normalisiereStruktur, strukturUpdates } from './videoidee/beschreibungStruktur.js';
import {
  HOOK_FELD,
  TITEL_FELD,
  VARIANTE_FELD,
  hookVariantenVon,
  konzeptStrukturBasis
} from './konzeptZellen.js';
import { cssEscape, syncVideoideeField } from './videoideeFieldSync.js';
import { fitTextareaHeight } from '../../core/table/fitTextareaHeight.js';

export function istKonzeptTextFeld(field) {
  return field === TITEL_FELD || field === HOOK_FELD || field === VARIANTE_FELD;
}

async function speichern(detail, item, updates) {
  const vorher = Object.fromEntries(Object.keys(updates).map((key) => [key, item[key]]));
  Object.assign(item, updates);
  try {
    await strategieService.updateStrategieItem(item.id, updates);
    return true;
  } catch (error) {
    Object.assign(item, vorher);
    console.error('Konzept-Feld speichern fehlgeschlagen:', error);
    window.toastSystem?.show('Fehler beim Speichern', 'error');
    return false;
  }
}

async function speichereStrukturFeld(detail, item, element) {
  const key = element.dataset.field === TITEL_FELD ? 'titel' : 'hook';
  const wert = element.value.trim();
  const basis = konzeptStrukturBasis(item);
  if ((basis[key] || '') === wert) return true;
  basis[key] = wert;
  const updates = strukturUpdates(normalisiereStruktur(basis));
  if (key === 'hook' && !wert && item.hook_gesperrt) updates.hook_gesperrt = false;
  const ok = await speichern(detail, item, updates);
  if (ok) syncVideoideeField(item.id, element.dataset.field, wert, element);
  return ok;
}

async function speichereVariante(detail, item, element) {
  const index = Number(element.dataset.varianteIndex);
  const liste = hookVariantenVon(item);
  const wert = element.value.trim();
  if (!Number.isInteger(index) || index < 0) return true;
  if (detail._neueVariante === item.id) detail._neueVariante = null;
  if (index >= liste.length) {
    if (!wert) {
      detail.updateItemRow?.(item.id);
      return true;
    }
    liste.push(wert);
  } else {
    if (liste[index] === wert) return true;
    liste[index] = wert;
  }
  const naechste = liste.filter(Boolean);
  const ok = await speichern(detail, item, { hook_varianten: naechste });
  if (ok && naechste.length < liste.length) detail.updateItemRow?.(item.id);
  return ok;
}

/** Ein Feld aus der Tabelle speichern. Liefert false, wenn nichts geschrieben werden konnte. */
export async function speichereKonzeptTextFeld(detail, element) {
  const itemId = element.dataset.itemId;
  const item = detail.items.find((entry) => entry.id === itemId);
  if (!item || item.ist_vorschlag || detail.isKunde || !detail.canEdit) return false;
  const field = element.dataset.field;
  if (field === VARIANTE_FELD) return speichereVariante(detail, item, element);
  if (field === HOOK_FELD && item.hook_gesperrt) return false;
  return speichereStrukturFeld(detail, item, element);
}

/** Leere Variante unter dem Hook öffnen und fokussieren (Aktion im ⋯-Menü). */
export function neueHookVariante(detail, itemId) {
  const item = detail.items.find((entry) => entry.id === itemId);
  if (!item || item.ist_vorschlag) return;
  detail._neueVariante = itemId;
  if (!detail._offeneVarianten) detail._offeneVarianten = new Set();
  detail._offeneVarianten.add(itemId);
  document.activeElement?.blur?.();
  detail.updateItemRow?.(itemId);
  const index = hookVariantenVon(item).length;
  const feld = detail._getRoot?.()?.querySelector(
    `[data-field="${VARIANTE_FELD}"][data-item-id="${cssEscape(itemId)}"][data-variante-index="${index}"]`
  );
  if (feld) {
    fitTextareaHeight(feld);
    feld.focus();
  }
}
