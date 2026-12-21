// konzeptEntscheidung.js
// Spalte „Entscheidung“ (Entwurf O4): Freigeben | Nicht umsetzen als Segment.
// Freigeben = Skript-Freigabe (setSkriptFreigabe, inkl. Produkt-Automatik),
// Nicht umsetzen = nicht_umsetzen. Ein Klick auf die aktive Option nimmt sie zurück.
// Name und Datum der letzten Entscheidung stehen in entscheidung_von_name/_am.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { strategieService, skriptFreigabeClearPatch } from './StrategieService.js';
import { isVideoideeVorschlag } from './videoideeVorschlag.js';
import { feedbackAutorName } from './service/strategieFeedback.js';
import { setzeKonzeptRueckmeldung } from '../einladung/einreichungService.js';
import { RUECKMELDUNG_FELD } from '../einladung/konzeptSheet.js';

export const ENTSCHEIDUNG = Object.freeze({ OFFEN: 'offen', FREIGEGEBEN: 'freigegeben', NICHT_UMSETZEN: 'nicht_umsetzen' });

export function entscheidungVon(item) {
  if (item?.skript_freigabe) return ENTSCHEIDUNG.FREIGEGEBEN;
  if (item?.nicht_umsetzen) return ENTSCHEIDUNG.NICHT_UMSETZEN;
  return ENTSCHEIDUNG.OFFEN;
}

/** Team mit Edit-Recht, Kunde und Gast mit Feedback-Recht. Investor und Vorschläge nicht. */
export function entscheidungEditierbar(detail, item = null) {
  if (item && isVideoideeVorschlag(item)) return false;
  if (window.isGastReadonly?.()) return false;
  if (typeof window.permissionSystem?.canEditField === 'function') {
    return window.permissionSystem.canEditField('strategie', 'strategie_entscheidung');
  }
  return !!detail.isKunde || !!detail.canEdit;
}

function kurzDatum(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
}

function entscheidungMeta(item) {
  if (entscheidungVon(item) === ENTSCHEIDUNG.OFFEN) return '';
  const name = item.entscheidung_von_name || '';
  const datum = kurzDatum(item.entscheidung_am || (item.skript_freigabe ? item.skript_freigabe_am : null));
  const text = [name, datum].filter(Boolean).join(' · ');
  return text ? `<div class="konzept-entscheidung__meta">${escapeHtml(text)}</div>` : '';
}

function segment(item, wert, label, iconName, aktiv, editable) {
  const klasse = `konzept-segment__option konzept-segment__option--${wert}${aktiv ? ' is-aktiv' : ''}`;
  const title = aktiv ? `${label} zurücknehmen` : label;
  return `<button type="button" class="${klasse}" data-entscheidung="${wert}" data-item-id="${escapeAttr(item.id)}"
      aria-pressed="${aktiv ? 'true' : 'false'}" title="${escapeAttr(title)}" ${editable ? '' : 'disabled'}>${icon(iconName)}<span>${label}</span></button>`;
}

export function renderEntscheidungZelle(detail, item) {
  if (isVideoideeVorschlag(item)) return '<td class="col-entscheidung"></td>';
  const editable = entscheidungEditierbar(detail, item);
  const stand = entscheidungVon(item);
  return `<td class="col-entscheidung">
    <div class="konzept-segment${editable ? '' : ' is-lesend'}" role="group" aria-label="Entscheidung">
      ${segment(item, ENTSCHEIDUNG.FREIGEGEBEN, 'Freigeben', 'check-circle', stand === ENTSCHEIDUNG.FREIGEGEBEN, editable)}
      ${segment(item, ENTSCHEIDUNG.NICHT_UMSETZEN, 'Nicht umsetzen', 'x-circle', stand === ENTSCHEIDUNG.NICHT_UMSETZEN, editable)}
    </div>
    ${entscheidungMeta(item)}
  </td>`;
}

function metaPatch(ziel) {
  if (ziel === ENTSCHEIDUNG.OFFEN) return { entscheidung_von_name: null, entscheidung_am: null };
  return { entscheidung_von_name: feedbackAutorName(), entscheidung_am: new Date().toISOString() };
}

/**
 * Schreibt die Entscheidung. Wirft mit lesbarer Meldung (z. B. „Zuerst ein Produkt zuordnen.“).
 * @returns {Promise<object>} das aktualisierte Item
 */
export async function schreibeEntscheidung(item, ziel) {
  const meta = metaPatch(ziel);
  if (ziel === ENTSCHEIDUNG.FREIGEGEBEN) {
    if (item.nicht_umsetzen) {
      await strategieService.updateStrategieItem(item.id, { nicht_umsetzen: false });
      item.nicht_umsetzen = false;
    }
    const produkt = await strategieService.setSkriptFreigabe(item.id, true);
    await strategieService.updateStrategieItem(item.id, meta);
    Object.assign(item, {
      skript_freigabe: true,
      skript_freigabe_am: new Date().toISOString(),
      skript_freigabe_von: window.currentUser?.id || null,
      ...meta
    });
    if (produkt) Object.assign(item, { produkt_id: produkt.id, produkt });
    return item;
  }

  const patch = ziel === ENTSCHEIDUNG.NICHT_UMSETZEN
    ? { nicht_umsetzen: true, prio_1: false, prio_2: false, video_umgesetzt: false, ...skriptFreigabeClearPatch(), ...meta }
    : { nicht_umsetzen: false, ...skriptFreigabeClearPatch(), ...meta };
  await strategieService.updateStrategieItem(item.id, patch);
  return Object.assign(item, patch);
}

/**
 * Idee aus einer Creator-Einreichung: das Team kann beim Ablehnen eine Rückmeldung für das Creator-Dashboard
 * mitgeben. `null` heißt abgebrochen, sonst der Text (auch leer).
 */
async function frageRueckmeldung(detail, item, ziel) {
  if (ziel !== ENTSCHEIDUNG.NICHT_UMSETZEN || !item.einreichung_id || detail.isKunde) return '';
  const { confirmed, wert } = (await window.confirmationModal?.open({
    title: 'Nicht umsetzen',
    message: 'Die Idee stammt von einem Creator. Er sieht sie im Creator-Dashboard als abgelehnt.',
    confirmText: 'Nicht umsetzen',
    cancelText: 'Abbrechen',
    danger: true,
    feld: RUECKMELDUNG_FELD
  })) || { confirmed: false };
  return confirmed ? wert || '' : null;
}

/** Klick im Segment: aktive Option nimmt zurück, sonst setzen. */
export async function handleEntscheidungKlick(detail, itemId, wert) {
  const item = detail.items.find((entry) => entry.id === itemId);
  if (!item || !entscheidungEditierbar(detail, item)) return;
  const ziel = entscheidungVon(item) === wert ? ENTSCHEIDUNG.OFFEN : wert;
  const rueckmeldung = await frageRueckmeldung(detail, item, ziel);
  if (rueckmeldung === null) return;
  const vorher = { ...item };
  try {
    await schreibeEntscheidung(item, ziel);
    if (ziel === ENTSCHEIDUNG.NICHT_UMSETZEN && item.einreichung_id && !detail.isKunde) {
      await setzeKonzeptRueckmeldung(item.einreichung_id, rueckmeldung);
    }
    detail.merkeEntschieden?.(itemId);
    detail.rerenderItemsTable();
  } catch (error) {
    Object.assign(item, vorher);
    console.error('Entscheidung speichern fehlgeschlagen:', error);
    window.toastSystem?.show(error.message || 'Fehler beim Speichern', 'error');
    detail.rerenderItemsTable();
  }
}

/**
 * Mehrere Konzepte auf einmal (Auswahlleiste, „Alle offenen freigeben“).
 * Konzepte, die nicht gehen (z. B. Produkt fehlt), bleiben stehen und werden gezählt.
 */
export async function entscheideMehrere(detail, itemIds, ziel) {
  let ok = 0;
  const fehler = [];
  for (const id of itemIds) {
    const item = detail.items.find((entry) => entry.id === id);
    if (!item || !entscheidungEditierbar(detail, item) || entscheidungVon(item) === ziel) continue;
    const vorher = { ...item };
    try {
      await schreibeEntscheidung(item, ziel);
      detail.merkeEntschieden?.(id);
      ok++;
    } catch (error) {
      Object.assign(item, vorher);
      fehler.push(error.message || 'Fehler');
    }
  }
  detail.rerenderItemsTable();
  const verb = ziel === ENTSCHEIDUNG.FREIGEGEBEN ? 'freigegeben' : 'auf „Nicht umsetzen“ gesetzt';
  if (ok) window.toastSystem?.show(`${ok} ${ok === 1 ? 'Konzept' : 'Konzepte'} ${verb}`, 'success');
  if (fehler.length) {
    const grund = [...new Set(fehler)].join(' ');
    window.toastSystem?.show(`${fehler.length} nicht möglich: ${grund}`, 'warning');
  }
  return { ok, fehler: fehler.length };
}
