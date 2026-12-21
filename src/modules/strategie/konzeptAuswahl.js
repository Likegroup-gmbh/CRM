// konzeptAuswahl.js
// Mehrfachauswahl der Konzept-Tabelle (Checkbox-Spalte, Entwurf O4) mit schwebender Leiste
// „N Konzepte ausgewählt“: Freigeben, Nicht umsetzen, Kategorie zuweisen, Löschen.
// Nur fürs Team mit Edit-Recht. Die Auswahl (detail._auswahl) überlebt jedes Neuzeichnen.

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { SelectionBar, bindCheckboxSelection } from '../../core/list/SelectionBar.js';
import { strategieService } from './StrategieService.js';
import { ENTSCHEIDUNG, entscheideMehrere } from './konzeptEntscheidung.js';
import { OHNE_KATEGORIE } from './strategieGruppen.js';

const LEISTE_ID = 'konzept-bulk-bar';

export function auswahlAktiv(detail) {
  return !detail.isKunde && !!detail.canEdit;
}

export function istAusgewaehlt(detail, itemId) {
  return !!detail._auswahl?.has(itemId);
}

function kategorieOptionen(detail) {
  const namen = [...(detail.getTeilbereicheFromStrategie?.() || []), OHNE_KATEGORIE];
  return [
    '<option value="">Kategorie zuweisen …</option>',
    ...namen.map((name) => `<option value="${escapeAttr(name)}">${escapeHtml(name)}</option>`)
  ].join('');
}

function leisteHtml(detail) {
  return `
    <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--create" data-selection-action="freigeben">${icon('check-circle')}<span class="mdc-btn__label">Freigeben</span></button>
    <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--secondary" data-selection-action="nicht-umsetzen">${icon('x-circle')}<span class="mdc-btn__label">Nicht umsetzen</span></button>
    <select class="bulk-kategorie-select konzept-bulk-kategorie" aria-label="Kategorie zuweisen">${kategorieOptionen(detail)}</select>
    <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--secondary" data-selection-action="kategorie">Zuweisen</button>
    <button type="button" class="mdc-btn mdc-btn--sm mdc-btn--secondary selection-bar-delete" data-selection-action="loeschen">Löschen</button>
  `;
}

async function kategorieZuweisen(detail, ids) {
  const wert = detail._auswahlLeiste?.query('.konzept-bulk-kategorie')?.value;
  if (!wert) {
    window.toastSystem?.show('Zuerst eine Kategorie wählen', 'warning');
    return;
  }
  const teilbereich = wert === OHNE_KATEGORIE ? null : wert;
  let ok = 0;
  for (const id of ids) {
    const item = detail.items.find((entry) => entry.id === id);
    if (!item || item.ist_vorschlag) continue;
    try {
      await strategieService.updateStrategieItem(id, { teilbereich });
      item.teilbereich = teilbereich;
      ok++;
    } catch (error) {
      console.error('Kategorie zuweisen fehlgeschlagen:', error);
    }
  }
  detail.rerenderItemsTable();
  window.toastSystem?.show(`${ok} ${ok === 1 ? 'Konzept' : 'Konzepte'} nach „${wert}“ verschoben`, ok ? 'success' : 'error');
}

async function loeschen(detail, ids) {
  const anzahl = ids.length;
  const result = await window.confirmationModal?.open({
    title: `${anzahl} ${anzahl === 1 ? 'Konzept' : 'Konzepte'} löschen?`,
    message: 'Die ausgewählten Konzepte werden endgültig entfernt.',
    confirmText: 'Löschen',
    cancelText: 'Abbrechen',
    danger: true
  });
  if (!result?.confirmed) return;
  const geloescht = new Set();
  for (const id of ids) {
    try {
      await strategieService.deleteStrategieItem(id);
      geloescht.add(id);
    } catch (error) {
      console.error('Konzept löschen fehlgeschlagen:', error);
    }
  }
  detail.items = detail.items.filter((item) => !geloescht.has(item.id));
  detail.leereAuswahl();
  detail.rerenderItemsTable();
  const fehler = anzahl - geloescht.size;
  window.toastSystem?.show(
    fehler ? `${geloescht.size} gelöscht, ${fehler} nicht möglich` : `${geloescht.size} gelöscht`,
    fehler ? 'warning' : 'success'
  );
}

async function aktion(detail, name) {
  const ids = [...(detail._auswahl || [])];
  if (!ids.length) return;
  if (name === 'freigeben') await entscheideMehrere(detail, ids, ENTSCHEIDUNG.FREIGEGEBEN);
  else if (name === 'nicht-umsetzen') await entscheideMehrere(detail, ids, ENTSCHEIDUNG.NICHT_UMSETZEN);
  else if (name === 'kategorie') await kategorieZuweisen(detail, ids);
  else if (name === 'loeschen') await loeschen(detail, ids);
}

/** Einmal je Root binden, nach jedem Neuzeichnen nur die Häkchen wiederherstellen. */
export function bindKonzeptAuswahl(detail, root) {
  if (!root || !auswahlAktiv(detail)) return;
  if (!detail._auswahl) detail._auswahl = new Set();

  if (detail._auswahlRoot !== root) {
    detail._auswahlAbort?.abort();
    detail._auswahlAbort = new AbortController();
    detail._auswahlRoot = root;
    detail._auswahlLeiste?.destroy();
    detail._auswahlLeiste = new SelectionBar({
      id: LEISTE_ID,
      countLabel: (count) => `${count === 1 ? 'Konzept' : 'Konzepte'} ausgewählt`,
      onAction: (name) => { void aktion(detail, name); },
      onDeselect: () => detail.leereAuswahl()
    });
    detail._auswahlLeiste.mount(leisteHtml(detail));
    detail._auswahlBindung = bindCheckboxSelection({
      root,
      signal: detail._auswahlAbort.signal,
      selected: detail._auswahl,
      itemSelector: '.konzept-auswahl',
      selectAllSelector: '.konzept-auswahl-alle',
      keyOf: (cb) => cb.dataset.itemId,
      onChange: () => syncAuswahl(detail, root)
    });
  }
  detail._auswahlBindung.restore({ prune: true });
  syncAuswahl(detail, root);
}

function syncAuswahl(detail, root) {
  root.querySelectorAll('.strategie-items-table tr.item-row').forEach((row) => {
    row.classList.toggle('is-ausgewaehlt', istAusgewaehlt(detail, row.dataset.itemId));
  });
  detail._auswahlLeiste?.update(detail._auswahl?.size || 0);
}

export function leereKonzeptAuswahl(detail) {
  detail._auswahl?.clear();
  detail._auswahlBindung?.clear();
  const root = detail._auswahlRoot;
  if (root) syncAuswahl(detail, root);
}

export function destroyKonzeptAuswahl(detail) {
  detail._auswahlAbort?.abort();
  detail._auswahlAbort = null;
  detail._auswahlRoot = null;
  detail._auswahlBindung = null;
  detail._auswahlLeiste?.destroy();
  detail._auswahlLeiste = null;
}
