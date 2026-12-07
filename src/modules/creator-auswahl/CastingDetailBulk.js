// CastingDetailBulk.js
// Auswahl und Bulk-Kategorie
// (Prototype-Mixin von CreatorAuswahlDetail)

import { creatorAuswahlService } from './CreatorAuswahlService.js';
import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { SelectionBar, bindCheckboxSelection } from '../../core/list/SelectionBar.js';
import { QUICK_ADD_FORM, QUICK_ADD_INPUT } from './CastingDetailQuickAdd.js';
import { listeHatInstagram, listeHatTiktok } from './castingDetailDrawerView.js';
import { EXCEL_IMPORT_ACTION, EXCEL_VORLAGE_ACTION, ladeExcelVorlage } from './castingExcelImport.js';
import {
  KONZEPT_EINHOLEN_LABEL,
  konzeptEinladungKontext,
  oeffneKundeEinladen
} from '../einladung/kundeEinladen.js';
import {
  NICHT_UMSETZEN_KATEGORIE,
  NICHT_UMSETZEN_KEY,
  OHNE_KATEGORIE,
  OHNE_KATEGORIE_KEY,
  updatesForGroupKey
} from './castingKategorien.js';

/**
 * „Konzept einholen“ (ADR 0059) für einen oder mehrere Einträge: je Eintrag eine eigene
 * Einladung. Nicht einladbare Einträge werden im Drawer als übersprungen gezählt.
 */
export function handleKonzeptEinholen(itemIds) {
  if (this.isKunde || !this._canSourcing('create')) return;
  const items = (itemIds || []).map((id) => this.items.find((i) => i.id === id)).filter(Boolean);
  const kontext = konzeptEinladungKontext({ items, kontextName: this.liste?.name || '' });
  oeffneKundeEinladen(kontext, {
    warnung: 'Diese Einträge sind abgelehnt, abgesagt oder unter „Nicht umsetzen“ und können nicht eingeladen werden.'
  });
}

export function renderBulkBar() {
  if (!this.selectionBar) {
    this.selectionBar = new SelectionBar({
      id: 'sourcing-bulk-bar',
      countLabel: 'Creator ausgewählt',
      onAction: (name, event) => {
        if (name === QUICK_ADD_FORM) this.handleQuickAdd(event.target.elements?.link?.value);
        else if (name === 'quick-add-db') this.openAddDrawerFromDatabase();
        else if (name === EXCEL_IMPORT_ACTION) this.handleExcelImport();
        else if (name === EXCEL_VORLAGE_ACTION) ladeExcelVorlage();
        else if (name === 'assign') this.handleBulkKategorieAssign();
        else if (name === 'konzept') this.handleKonzeptEinholen(Array.from(this.selectedItems));
        else if (name === 'delete') this.handleBulkDelete();
      },
      onDeselect: () => this.clearSelection(),
      // X oben rechts nur im Flow, dort gibt der Button „Creator hinzufügen“ die Leiste zurück
      onIdleClose: this._imFlow() ? () => this.schliesseAddLeiste() : null
    });
  }

  const kategorieOptions = [
    '<option value="">Kategorie zuweisen…</option>',
    ...this.getTeilbereiche().map(name => `<option value="${escapeAttr(name)}">${escapeAttr(name)}</option>`),
    `<option value="${OHNE_KATEGORIE_KEY}">${OHNE_KATEGORIE}</option>`,
    `<option value="${NICHT_UMSETZEN_KEY}">${NICHT_UMSETZEN_KATEGORIE}</option>`
  ].join('');

  const kannAnlegen = !this.isKunde && this._canSourcing('create');
  this.selectionBar.setIdleOpen(this._addLeisteOffen());
  this.selectionBar.mount(`
    <select class="bulk-kategorie-select" id="sourcing-bulk-kategorie">
      ${kategorieOptions}
    </select>
    <button type="button" class="mdc-btn mdc-btn--sm" data-selection-action="assign">Zuweisen</button>
    ${!this.isKunde && window.isInternal?.() !== false && this._canSourcing('create')
      ? `<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-selection-action="konzept">${KONZEPT_EINHOLEN_LABEL}</button>`
      : ''}
    ${this._canSourcing('delete')
      ? '<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm selection-bar-delete" data-selection-action="delete">Löschen</button>'
      : ''}
  `, { idleHtml: kannAnlegen ? renderQuickAddIdle(this.liste) : '' });
  this.updateBulkBar();
}

// TikTok nur als Profil-Link: ein reiner Handle bleibt Instagram
function quickAddPlatzhalter(liste) {
  const tiktok = listeHatTiktok(liste);
  if (!listeHatInstagram(liste)) return 'TikTok-Link einfügen';
  return tiktok ? 'Instagram-Link, @Handle oder TikTok-Link einfügen' : 'Instagram-Link oder @Handle einfügen';
}

function renderQuickAddIdle(liste) {
  const placeholder = quickAddPlatzhalter(liste);
  // Ohne Opt-out sperrt der globale SubmitGuard den Button nach dem ersten Anlegen.
  return `
    <form data-selection-form="${QUICK_ADD_FORM}" data-no-submit-guard="true" autocomplete="off">
      <input id="${QUICK_ADD_INPUT}" name="link" type="text" class="form-input"
             placeholder="${placeholder}" aria-label="${placeholder}">
      <button type="submit" class="mdc-btn mdc-btn--sm">Hinzufügen</button>
      <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-selection-action="quick-add-db">Aus Datenbank</button>
      <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-selection-action="${EXCEL_IMPORT_ACTION}"
              title="Spalten Name, Instagram, TikTok, Mail, Location, Warum passend?, Follower">Aus Excel</button>
      <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-selection-action="${EXCEL_VORLAGE_ACTION}"
              title="Excel-Vorlage mit den erkannten Spalten herunterladen">Vorlage</button>
    </form>
  `;
}

/** Drawer "Creator hinzufügen" direkt im Reiter "Aus Datenbank" öffnen. */
export function openAddDrawerFromDatabase() {
  this.addDrawer.open();
  document.querySelector('#add-creator-drawer [data-mode="database"]')?.click();
}

export function bindSelectionEvents() {
  // Item-Checkboxen und Select-All laufen über die gemeinsame Auswahl-Bindung.
  // Sie hängt am stabilen Root und wird bei jedem Rebind neu aufgebaut.
  const root = this._getRoot();
  if (root) {
    this._selectionAbort?.abort();
    this._selectionAbort = new AbortController();
    if (!this._selectionAbortRegistered) {
      this._selectionAbortRegistered = true;
      this._boundEventListeners.add(() => this._selectionAbort?.abort());
    }

    this.selection = bindCheckboxSelection({
      root,
      signal: this._selectionAbort.signal,
      selected: this.selectedItems,
      itemSelector: '.sourcing-item-check',
      selectAllSelector: '.sourcing-select-all',
      keyOf: (cb) => cb.dataset.itemId,
      onChange: ({ source, checkbox, checked }) => {
        if (source === 'all') {
          this._qq('.sourcing-group-select').forEach(cb => {
            cb.checked = checked;
            cb.indeterminate = false;
          });
        } else {
          this.updateGroupSelectState(checkbox);
        }
        this.updateBulkBar();
      }
    });
  }

  this._qq('.sourcing-group-select').forEach(groupCb => {
    const handler = () => {
      const checked = groupCb.checked;
      const headerRow = groupCb.closest('.kategorie-header-row');
      let sibling = headerRow?.nextElementSibling;
      while (sibling && !sibling.classList.contains('kategorie-header-row')) {
        if (sibling.classList.contains('item-row')) {
          const cb = sibling.querySelector('.sourcing-item-check');
          if (cb) {
            cb.checked = checked;
            if (checked) this.selectedItems.add(cb.dataset.itemId);
            else this.selectedItems.delete(cb.dataset.itemId);
          }
        }
        sibling = sibling.nextElementSibling;
      }
      this.updateSelectAllState();
      this.updateBulkBar();
    };
    groupCb.addEventListener('change', handler);
    this._boundEventListeners.add(() => groupCb.removeEventListener('change', handler));
  });

  // Nach dem Render: Häkchen wiederherstellen, verschwundene IDs verwerfen
  this.selection?.restore({ prune: true });

  this.updateBulkBar();
}

export function updateSelectAllState() {
  this.selection?.syncSelectAll();
}

export function updateGroupSelectState(changedCheckbox) {
  const row = changedCheckbox.closest('.item-row');
  if (!row) return;

  let headerRow = row.previousElementSibling;
  while (headerRow && !headerRow.classList.contains('kategorie-header-row')) {
    headerRow = headerRow.previousElementSibling;
  }
  if (!headerRow) return;

  const groupCb = headerRow.querySelector('.sourcing-group-select');
  if (!groupCb) return;

  let sibling = headerRow.nextElementSibling;
  let total = 0, checkedCount = 0;
  while (sibling && !sibling.classList.contains('kategorie-header-row')) {
    if (sibling.classList.contains('item-row')) {
      const cb = sibling.querySelector('.sourcing-item-check');
      if (cb) {
        total++;
        if (cb.checked) checkedCount++;
      }
    }
    sibling = sibling.nextElementSibling;
  }

  groupCb.checked = total > 0 && checkedCount === total;
  groupCb.indeterminate = checkedCount > 0 && checkedCount < total;
}

export function updateBulkBar() {
  this.selectionBar?.update(this.selectedItems.size);
}

/** Auswahl komplett aufheben (Items, Gruppen, Select-All, Leiste). */
export function clearSelection() {
  if (this.selection) this.selection.clear();
  else this.selectedItems.clear();
  this._qq('.sourcing-group-select').forEach(cb => { cb.checked = false; cb.indeterminate = false; });
  this.updateBulkBar();
}

export async function handleBulkKategorieAssign() {
  const select = document.getElementById('sourcing-bulk-kategorie');
  if (!select || !select.value) {
    window.toastSystem?.show('Bitte eine Kategorie auswählen', 'warning');
    return;
  }

  const itemIds = Array.from(this.selectedItems);
  if (itemIds.length === 0) return;

  const updates = updatesForGroupKey(select.value);

  try {
    itemIds.forEach(id => {
      const row = this._q(`.item-row[data-item-id="${id}"]`);
      if (row) row.classList.add('kategorie-moving-out');
    });

    await creatorAuswahlService.updateItemsGroup(itemIds, updates);

    this.items.forEach(item => {
      if (itemIds.includes(item.id)) Object.assign(item, updates);
    });

    await new Promise(r => setTimeout(r, 300));

    this.selectedItems.clear();
    select.value = '';
    this.renderBulkBar();
    this.rerenderTable(itemIds);

    window.toastSystem?.show(`${itemIds.length} Creator verschoben`, 'success');
  } catch (error) {
    console.error('Fehler beim Bulk-Zuweisen:', error);
    window.toastSystem?.show('Fehler beim Zuweisen', 'error');
  }
}

/** Alle markierten Creator entfernen (gleiche Absicherung wie das Einzel-Löschen). */
export async function handleBulkDelete() {
  if (!this._canSourcing('delete')) return;

  const itemIds = Array.from(this.selectedItems);
  if (itemIds.length === 0) return;

  const anzahl = itemIds.length;
  const result = await window.confirmationModal?.open({
    title: anzahl === 1 ? 'Creator entfernen?' : `${anzahl} Creator entfernen?`,
    message: anzahl === 1
      ? 'Möchten Sie diesen Creator wirklich aus der Liste entfernen?'
      : `Möchten Sie diese ${anzahl} Creator wirklich aus der Liste entfernen?`,
    confirmText: 'Entfernen',
    cancelText: 'Abbrechen',
    danger: true
  });

  if (!result?.confirmed) return;

  const geloescht = [];
  let ersterFehler = null;

  // Nacheinander: deleteItem löst Videoidee-Zuordnungen und blockt bei vorhandenem Skript.
  for (const id of itemIds) {
    try {
      await creatorAuswahlService.deleteItem(id);
      geloescht.push(id);
    } catch (error) {
      console.error('Fehler beim Bulk-Löschen:', error);
      ersterFehler = ersterFehler || error;
    }
  }

  if (geloescht.length > 0) {
    this.items = this.items.filter(item => !geloescht.includes(item.id));
    geloescht.forEach(id => this.selectedItems.delete(id));
    this.rerenderTable();
    this.updateBulkBar();
  }

  const gesamt = geloescht.length === 1 ? '1 Creator entfernt' : `${geloescht.length} Creator entfernt`;
  const fehlerText = ersterFehler?.message || 'Fehler beim Löschen';
  if (!ersterFehler) {
    window.toastSystem?.show(gesamt, 'success');
  } else if (geloescht.length > 0) {
    window.toastSystem?.show(`${gesamt}, ${itemIds.length - geloescht.length} nicht: ${fehlerText}`, 'warning');
  } else {
    window.toastSystem?.show(fehlerText, 'error');
  }
}

export const castingDetailBulkMethods = {
  handleKonzeptEinholen,
  renderBulkBar,
  openAddDrawerFromDatabase,
  bindSelectionEvents,
  updateSelectAllState,
  updateGroupSelectState,
  updateBulkBar,
  clearSelection,
  handleBulkKategorieAssign,
  handleBulkDelete
};
