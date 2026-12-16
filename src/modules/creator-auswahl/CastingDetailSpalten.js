// CastingDetailSpalten.js
// Spalten-Sichtbarkeit, Spaltenreihenfolge, Listeneinstellungen und Kunden Call
// (Prototype-Mixin von CreatorAuswahlDetail)

import { creatorAuswahlService } from './CreatorAuswahlService.js';
import { erstelleCastingSpaltenMenue } from './castingSpaltenMenue.js';
import { menuAnker, offenesMenuPortal } from '../../core/actions/menuPortal.js';
import { castingSichtbarkeitsPatch, migrateHiddenColumns } from './sourcingSpaltenSichtbarkeit.js';
import { ladeSichtbarkeit, toggleMitRollback } from '../../core/table/spaltenSichtbarkeitSpeichern.js';
import { ankerEintraegeAusFolge, ersetzeEigeneSpalten } from './sourcingSpaltenfolge.js';

export function loadColumnVisibilitySettings() {
  this.hiddenColumns = migrateHiddenColumns(this.liste?.hidden_columns);
  try {
    const callKey = `sourcing_detail_kunden_call_${this.listeId}`;
    this.kundenCallActive = localStorage.getItem(callKey) === 'true';
  } catch (error) {
    this.kundenCallActive = false;
  }
}

/** Gespeicherte (rohe) Liste übernehmen, die Tabelle liest die migrierte. */
export function uebernehmeSichtbarkeit(roh) {
  const liste = Array.isArray(roh) ? roh : [];
  if (this.liste) this.liste.hidden_columns = liste;
  const neu = migrateHiddenColumns(liste);
  if (neu.join('|') === (this.hiddenColumns || []).join('|')) return;
  this.hiddenColumns = neu;
  this.spaltenMenue?.synchronisiere();
  this.rerenderTable();
}

/** Ein Schalter, ein Patch per RPC. Altbestand der Liste wird dabei mitmigriert. */
export function saveColumnVisibility(patch) {
  return toggleMitRollback({
    lesen: () => this.liste?.hidden_columns || [],
    setzen: (liste) => this.uebernehmeSichtbarkeit(liste),
    tabelle: 'creator_auswahl',
    id: this.listeId,
    patch: castingSichtbarkeitsPatch(this.liste?.hidden_columns, patch)
  });
}

/**
 * Reihenfolge aus dem Spalten-Menü. Die eigenen Spalten bekommen denselben Anker,
 * damit der Griff im Tabellenkopf sie weiterhin an dieselbe Stelle zieht.
 */
export async function saveColumnOrder(order) {
  await creatorAuswahlService.updateListe(this.listeId, { column_order: order });
  if (this.liste) this.liste.column_order = order;

  if (this.customColumns?.hasColumns && this.customColumns.dataLoader) {
    const entries = ankerEintraegeAusFolge(order);
    this.customColumns.order = entries;
    try {
      await this.customColumns.dataLoader.saveColumnOrder(entries);
    } catch (error) {
      console.error('Anker der eigenen Spalten speichern fehlgeschlagen:', error);
    }
  }

  this.rerenderTable();
}

/** Kopf-Griff einer eigenen Spalte: Standardreihenfolge behalten, Anker neu setzen. */
export async function uebernehmeKopfVerschiebung() {
  const gespeichert = this.liste?.column_order;
  if (!Array.isArray(gespeichert) || gespeichert.length === 0) return;
  const neu = ersetzeEigeneSpalten(gespeichert, this.customColumns.getOrderedColumns());
  if (neu.join('|') === gespeichert.join('|')) return;
  await creatorAuswahlService.updateListe(this.listeId, { column_order: neu });
  this.liste.column_order = neu;
}

/**
 * Listeneinstellungen speichern. Ein neuer TKP schlägt direkt auf die
 * Reels-Preise durch, geänderte hidden_columns auf die Spalten.
 * In beiden Fällen die Tabelle neu rendern.
 */
export async function saveListenEinstellungen(updates) {
  try {
    await creatorAuswahlService.updateListe(this.listeId, updates);
    Object.assign(this.liste, updates);
    if (updates.hidden_columns) {
      this.hiddenColumns = updates.hidden_columns;
    }
    this.rerenderTable();
  } catch (error) {
    console.error('Fehler beim Speichern der Listeneinstellungen:', error);
    window.toastSystem?.show('Einstellung konnte nicht gespeichert werden', 'error');
  }
}

/** „Spalten“ umschalten. Neu gebaut bei jedem Öffnen, damit neue eigene Spalten erscheinen. */
export function zeigeSpaltenMenue(button) {
  const anker = menuAnker(button);
  if (this.spaltenMenue?.istOffen() && offenesMenuPortal(anker) === this.spaltenMenue.portal) {
    this.spaltenMenue.schliesse();
    return;
  }
  const menue = erstelleCastingSpaltenMenue(this);
  this.spaltenMenue = menue;
  menue.oeffne(anker);
  ladeSichtbarkeit('creator_auswahl', this.listeId)
    .then(liste => { if (this.spaltenMenue === menue) this.uebernehmeSichtbarkeit(liste); })
    .catch(error => console.warn('Spalten-Sichtbarkeit neu laden fehlgeschlagen:', error));
}

export function toggleKundenCall() {
  this.kundenCallActive = !this.kundenCallActive;
  try {
    const callKey = `sourcing_detail_kunden_call_${this.listeId}`;
    localStorage.setItem(callKey, this.kundenCallActive ? 'true' : 'false');
  } catch (error) { /* ignore */ }

  const btn = this._q('#btn-kunden-call-toggle');
  if (btn) btn.classList.toggle('active', this.kundenCallActive);

  this._qq('[data-blur-target]').forEach(el => {
    el.classList.toggle('kunden-call-blur', this.kundenCallActive);
  });
}

export const castingDetailSpaltenMethods = {
  loadColumnVisibilitySettings,
  uebernehmeSichtbarkeit,
  saveColumnVisibility,
  saveColumnOrder,
  uebernehmeKopfVerschiebung,
  saveListenEinstellungen,
  zeigeSpaltenMenue,
  toggleKundenCall
};
