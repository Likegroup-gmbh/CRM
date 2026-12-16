// SelectionBar.js
// Gemeinsame Mehrfachauswahl für Tabellen mit schwebender Aktionsleiste:
//
//   bindCheckboxSelection  Checkbox je Zeile, Select-All im Kopf, optional Zeilenklick.
//                          Hält die Auswahl in einem Set (IDs) oder einer Map (Schlüssel -> Snapshot).
//   SelectionBar           Die Leiste unten: Zähler, Aktions-Slot, "Auswahl aufheben".
//
// Die Liste liefert nur die Aktionen (HTML) und reagiert in onAction. Welche Zeilen
// gewählt sind und wie sie heißen, bleibt Sache der Liste.
//
// Einbinden:
//   const bar = new SelectionBar({ id: 'meine-leiste', countLabel: 'Creator ausgewählt',
//     onAction: (name) => ..., onDeselect: () => ... });
//   bar.mount('<button data-selection-action="assign">Zuweisen</button>');
//   const sel = bindCheckboxSelection({ root, signal, selected: new Set(), itemSelector: '.row-check',
//     selectAllSelector: '.select-all', onChange: () => bar.update(selected.size) });

import { icon } from '../icons/IconSystem.js';

const INTERAKTIV = 'a, button, input, select, textarea, label, .avatar-bubble';

function writeSelection(selected, key, checked, snapshot) {
  if (!key) return;
  if (!checked) {
    selected.delete(key);
    return;
  }
  if (selected instanceof Map) selected.set(key, snapshot);
  else selected.add(key);
}

/**
 * Bindet Checkbox-Auswahl per Event-Delegation auf `root`.
 *
 * @param {Object} params
 * @param {HTMLElement|Document} params.root - stabiler Container, Zeilen dürfen neu gerendert werden
 * @param {AbortSignal} [params.signal]
 * @param {Set<string>|Map<string, any>} params.selected - Auswahl (Identität bleibt stabil)
 * @param {string} params.itemSelector - Checkbox je Zeile
 * @param {string} [params.selectAllSelector] - Select-All-Checkbox im Kopf
 * @param {(cb: HTMLInputElement) => string} [params.keyOf] - Schlüssel einer Zeile (Standard: data-id)
 * @param {(cb: HTMLInputElement) => any} [params.snapshotOf] - Wert für Map-Auswahlen
 * @param {string} [params.rowSelector] - Wenn gesetzt, wählt ein Klick auf die Zeile
 * @param {() => boolean} [params.rowEnabled] - schaltet den Zeilenklick zur Laufzeit ein/aus
 * @param {(change: {source: 'item'|'all'|'row', checkbox: HTMLInputElement, checked: boolean}) => void} [params.onChange]
 * @returns {{restore: Function, syncSelectAll: Function, clear: Function}}
 */
export function bindCheckboxSelection({
  root,
  signal,
  selected,
  itemSelector,
  selectAllSelector = null,
  keyOf = (cb) => cb.dataset.id,
  snapshotOf = () => true,
  rowSelector = null,
  rowEnabled = () => true,
  onChange = () => {}
}) {
  const items = () => Array.from(root.querySelectorAll(itemSelector));
  const selectAll = () => (selectAllSelector ? root.querySelector(selectAllSelector) : null);

  const syncSelectAll = () => {
    const header = selectAll();
    if (!header) return;
    const all = items();
    const checked = all.filter(cb => cb.checked);
    header.checked = all.length > 0 && checked.length === all.length;
    header.indeterminate = checked.length > 0 && checked.length < all.length;
  };

  const set = (cb, checked) => {
    cb.checked = checked;
    writeSelection(selected, keyOf(cb), checked, checked ? snapshotOf(cb) : undefined);
  };

  root.addEventListener('change', (e) => {
    const target = e.target;
    if (!target?.matches) return;

    if (selectAllSelector && target.matches(selectAllSelector)) {
      items().forEach(cb => set(cb, target.checked));
      target.indeterminate = false;
      onChange({ source: 'all', checkbox: target, checked: target.checked });
      return;
    }

    if (target.matches(itemSelector)) {
      set(target, target.checked);
      syncSelectAll();
      onChange({ source: 'item', checkbox: target, checked: target.checked });
    }
  }, { signal });

  if (rowSelector) {
    root.addEventListener('click', (e) => {
      if (!rowEnabled()) return;
      if (e.target.closest?.(INTERAKTIV)) return;
      const row = e.target.closest?.(rowSelector);
      if (!row || !root.contains(row)) return;
      const cb = row.querySelector(itemSelector);
      if (!cb) return;
      set(cb, !cb.checked);
      syncSelectAll();
      onChange({ source: 'row', checkbox: cb, checked: cb.checked });
    }, { signal });
  }

  return {
    /**
     * Nach einem Render: Checkboxen passend zur Auswahl setzen.
     * Mit prune werden Schlüssel entfernt, die nicht mehr im DOM stehen.
     */
    restore({ prune = false } = {}) {
      const boxes = items();
      const present = new Set();
      boxes.forEach(cb => {
        const key = keyOf(cb);
        present.add(key);
        cb.checked = selected.has(key);
      });
      if (prune) {
        Array.from(selected instanceof Map ? selected.keys() : selected)
          .filter(key => !present.has(key))
          .forEach(key => selected.delete(key));
      }
      syncSelectAll();
    },

    syncSelectAll,

    /** Auswahl leeren und alle Checkboxen zurücksetzen. */
    clear() {
      selected.clear();
      items().forEach(cb => { cb.checked = false; });
      const header = selectAll();
      if (header) {
        header.checked = false;
        header.indeterminate = false;
      }
    }
  };
}

export class SelectionBar {
  /**
   * @param {Object} params
   * @param {string} params.id - DOM-ID der Leiste
   * @param {string | ((count: number) => string)} [params.countLabel] - Text hinter der Zahl
   * @param {(name: string, event: Event) => void} [params.onAction] - Klick auf [data-selection-action]
   * @param {() => void} [params.onDeselect] - Klick auf "Auswahl aufheben"
   * @param {() => void} [params.onIdleClose] - Mit Funktion trägt der Ruhe-Zustand oben rechts ein X.
   *   Die Liste entscheidet, was danach passiert (meist setIdleOpen(false) plus Merken).
   */
  constructor({ id, countLabel = 'ausgewählt', onAction = () => {}, onDeselect = () => {}, onIdleClose = null }) {
    this.id = id;
    this.countLabel = countLabel;
    this.onAction = onAction;
    this.onDeselect = onDeselect;
    this.onIdleClose = onIdleClose;
    this.hasIdle = false;
    this.idleOpen = true;
    this.count = 0;
    this.el = null;
  }

  /**
   * Leiste (neu) aufbauen. Ersetzt eine vorhandene Leiste gleicher ID.
   * Ohne idleHtml startet sie versteckt und erscheint ab einer Auswahl.
   * Mit idleHtml bleibt sie immer sichtbar: bei 0 Auswahl steht dieser Ruhe-Inhalt
   * in der Leiste (z. B. ein Eingabefeld), ab einer Auswahl Zähler und Aktionen.
   * Ein <form data-selection-form="name"> im Inhalt meldet submit (Enter) als onAction(name).
   * Der Ruhe-Zustand lässt sich mit setIdleOpen(false) ausblenden (siehe onIdleClose).
   */
  mount(actionsHtml = '', { idleHtml = '' } = {}) {
    document.getElementById(this.id)?.remove();

    const bar = document.createElement('div');
    bar.id = this.id;
    bar.className = 'selection-bar';
    this.hasIdle = !!idleHtml;
    this.count = 0;
    const idleZeigen = this.hasIdle && this.idleOpen;
    const schliessen = this.hasIdle && this.onIdleClose
      ? `<button type="button" class="selection-bar__close" data-selection-idle-close title="Schließen" aria-label="Leiste schließen">${icon('x-mark')}</button>`
      : '';
    bar.innerHTML = `
      ${idleHtml ? `<div class="selection-bar__idle">${idleHtml}</div>` : ''}
      ${schliessen}
      <span class="bulk-count">${this.zaehlerText(0)}</span>
      <div class="bulk-bar-actions">
        ${actionsHtml}
        <button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm" data-selection-deselect>Auswahl aufheben</button>
      </div>
    `;
    bar.addEventListener('submit', (e) => {
      const form = e.target.closest?.('[data-selection-form]');
      if (!form) return;
      e.preventDefault();
      this.onAction(form.dataset.selectionForm, e);
    });
    bar.addEventListener('click', (e) => {
      const action = e.target.closest('[data-selection-action]');
      if (action && !action.disabled) {
        this.onAction(action.dataset.selectionAction, e);
        return;
      }
      if (e.target.closest('[data-selection-deselect]')) this.onDeselect();
      else if (e.target.closest('[data-selection-idle-close]')) this.onIdleClose?.();
    });
    bar.style.display = idleZeigen ? 'flex' : 'none';
    bar.classList.toggle('is-idle', idleZeigen);

    document.body.appendChild(bar);
    this.el = bar;
    syncPageClearance();
    return bar;
  }

  /** Zähler setzen, Leiste ab einer Auswahl zeigen (mit Ruhe-Inhalt: zwischen beiden Zuständen wechseln). */
  update(count) {
    this.count = count;
    if (!this.el) return;
    const idleZeigen = this.hasIdle && this.idleOpen && count === 0;
    this.el.style.display = count > 0 || (this.hasIdle && this.idleOpen) ? 'flex' : 'none';
    this.el.classList.toggle('is-idle', idleZeigen);
    const countEl = this.el.querySelector('.bulk-count');
    if (countEl) countEl.textContent = this.zaehlerText(count);
    syncPageClearance();
  }

  zaehlerText(count) {
    const label = typeof this.countLabel === 'function' ? this.countLabel(count) : this.countLabel;
    return `${count} ${label}`;
  }

  /**
   * Ruhe-Inhalt ein- oder ausblenden. Zu bleibt die Leiste weg, bis eine Auswahl da ist;
   * der Zustand überlebt ein erneutes mount().
   */
  setIdleOpen(open) {
    this.idleOpen = !!open;
    this.update(this.count);
  }

  query(selector) {
    return this.el?.querySelector(selector) || null;
  }

  destroy() {
    this.el?.remove();
    this.el = null;
    syncPageClearance();
  }
}

/**
 * Solange eine Leiste sichtbar ist, bekommt die Seite unten Luft.
 * Die Leiste ist position:fixed und würde sonst die letzten Zeilen verdecken.
 * Die Höhe steht als Variable, damit der Abstand zur tatsächlichen Leiste passt.
 */
function syncPageClearance() {
  const bars = [...document.querySelectorAll('.selection-bar')]
    .filter((el) => el.style.display !== 'none');
  if (bars.length === 0) {
    document.body.classList.remove('has-selection-bar');
    document.documentElement.style.removeProperty('--selection-bar-height');
    return;
  }
  document.body.classList.add('has-selection-bar');
  const hoehe = Math.max(...bars.map((el) => el.getBoundingClientRect().height));
  if (hoehe > 0) {
    document.documentElement.style.setProperty('--selection-bar-height', `${Math.ceil(hoehe)}px`);
  } else {
    document.documentElement.style.removeProperty('--selection-bar-height');
  }
}
