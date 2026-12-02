// TableSelect.js
// Wiederverwendbarer Spaltentyp "Select" fuer Tabellenzellen: Custom-Trigger statt
// nativem <select>, Optionsliste als Portal an document.body (Table-Container
// clippen sonst das Panel weg).
//
// Die Komponente persistiert nichts. Bei Auswahl feuert sie auf document ein
// CustomEvent 'table-select-change' mit { field, itemId, value, element } -
// jede Tabellenansicht haengt ihre eigene Speicherlogik daran.

import { icon } from '../icons/IconSystem.js';

const CHEVRON_ICON = `<span class="table-select__chevron">${icon('chevron-down')}</span>`;
const CHECK_ICON = icon('check-filled');

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInputData(data) {
  return Object.entries(data || {})
    .filter(([, val]) => val != null)
    .map(([key, val]) => ` data-${key}="${escapeHtml(val)}"`)
    .join('');
}

function renderDot(option) {
  if (!option?.color) return '';
  return `<span class="table-select__dot" style="background:${escapeHtml(option.color)}"></span>`;
}

function renderOption(option, activeValue) {
  const isActive = String(option.value) === String(activeValue);
  const classes = [
    'table-select__item',
    isActive ? 'is-active' : '',
    option.disabled ? 'is-disabled' : ''
  ].filter(Boolean).join(' ');

  return `
    <button type="button"
            class="${classes}"
            role="option"
            aria-selected="${isActive}"
            data-value="${escapeHtml(option.value)}"
            ${option.disabled ? 'disabled' : ''}>
      ${renderDot(option)}
      <span class="table-select__item-label">${escapeHtml(option.label)}</span>
      ${isActive ? CHECK_ICON : ''}
    </button>
  `;
}

function renderCheckOption(option, werte) {
  const an = werte.includes(String(option.value));
  return `
    <label class="table-select__item table-select__item--check${an ? ' is-active' : ''}">
      <input type="checkbox" value="${escapeHtml(option.value)}"${an ? ' checked' : ''}>
      <span class="table-select__item-label">${escapeHtml(option.label)}</span>
    </label>
  `;
}

function leseWerte(wrapper) {
  try {
    const werte = JSON.parse(wrapper.dataset.value || '[]');
    return Array.isArray(werte) ? werte.map(String) : [];
  } catch {
    return [];
  }
}

/**
 * Ob ein Select fuer den aktuellen Nutzer klickbar ist. Nicht pauschal per
 * Rolle sperren: die Call-Site sagt mit kundeDarfWaehlen explizit, ob der
 * Kunde das Feld setzen darf (z.B. Prio, Kundenfeedback). Default false.
 * canEdit (Default true = abwaertskompatibel) sperrt view-only Rollen wie
 * Investor — ausser der Kunde darf explizit waehlen (sein Feedback-Feld).
 */
export function tableSelectDisabled({ gastReadonly = false, isKunde = false, kundeDarfWaehlen = false, canEdit = true } = {}) {
  if (gastReadonly) return true;
  if (!canEdit && !(isKunde && kundeDarfWaehlen)) return true;
  if (isKunde && !kundeDarfWaehlen) return true;
  return false;
}

/**
 * Zellen-HTML fuer ein Select-Feld.
 *
 * @param {object}   config
 * @param {string}   config.field        Feldname, landet im Change-Event
 * @param {string}   config.itemId       Datensatz-ID, landet im Change-Event
 * @param {string}   config.value        Aktuell gewaehlter Wert
 * @param {Array}    config.options      [{ value, label, color?, disabled? }]
 * @param {boolean}  [config.disabled]   Rendert einen nicht klickbaren Trigger
 * @param {string}   [config.placeholder] Anzeige, wenn kein Wert passt
 * @param {string}   [config.meta]       Zusatzzeile ueber dem Trigger (aus dem Flow, verschiebt ihn nicht) (z.B. Datum)
 * @param {string}   [config.input]      Formular-Modus: rendert ein hidden input mit diesem
 *                                       name. TableSelect haelt Input, Label und Haken beim
 *                                       Wechsel selbst aktuell, ein leerer Wert gilt als
 *                                       Platzhalter.
 * @param {boolean}  [config.matchWidth] Optionsliste so breit wie der Trigger (statt
 *                                       Mindestbreite 180px). Default aus, damit
 *                                       bestehende Tabellen unveraendert bleiben.
 * @param {string}   [config.inputClass] Klassen am hidden input
 * @param {object}   [config.inputData]  data-* am hidden input, Schluessel ohne data-
 * @param {boolean}  [config.multiple]   Checkbox-Liste, value ist ein Array. Das Panel bleibt
 *                                       beim Anklicken offen; das Change-Event feuert beim
 *                                       Schliessen mit dem Array, nur wenn sich etwas geaendert hat.
 * @param {string}   [config.hinweis]    Zeile oben im Panel (z. B. zu einem Altwert)
 * @param {string}   [config.variant]    'tag': Trigger als Pille in der Farbe der aktiven Option
 */
export function renderTableSelect({
  field,
  itemId,
  value,
  options = [],
  disabled = false,
  placeholder = '–',
  meta = '',
  input = '',
  inputClass = '',
  inputData = null,
  matchWidth = false,
  multiple = false,
  hinweis = '',
  variant = ''
} = {}) {
  const werte = multiple ? (Array.isArray(value) ? value : []).map(String) : null;
  const active = multiple ? null : options.find(o => String(o.value) === String(value));
  const label = multiple
    ? options.filter(o => werte.includes(String(o.value))).map(o => o.label).join(', ') || placeholder
    : active?.label || placeholder;
  const isEmpty = multiple ? !werte.length : !active || (Boolean(input) && (value ?? '') === '');

  const triggerClasses = [
    'table-select__trigger',
    disabled ? 'table-select__trigger--disabled' : '',
    isEmpty ? 'table-select__trigger--empty' : ''
  ].filter(Boolean).join(' ');

  const title = multiple && !isEmpty ? ` title="${escapeHtml(label)}"` : '';
  const trigger = disabled
    ? `<span class="${triggerClasses}"${title}>
         ${renderDot(active)}
         <span class="table-select__label">${escapeHtml(label)}</span>
       </span>`
    : `<button type="button" class="${triggerClasses}" aria-haspopup="listbox" aria-expanded="false"${title}>
         ${renderDot(active)}
         <span class="table-select__label">${escapeHtml(label)}</span>
         ${CHEVRON_ICON}
       </button>`;
  const dataValue = multiple ? JSON.stringify(werte) : (value ?? '');
  const variantKlasse = variant ? ` table-select--${escapeHtml(variant)}` : '';
  const farbe = variant && active?.color ? ` style="--table-select-farbe: ${escapeHtml(active.color)}"` : '';

  return `
    <div class="table-select${variantKlasse}"${farbe}
         data-table-select
         data-field="${escapeHtml(field)}"
         data-item-id="${escapeHtml(itemId)}"
         data-value="${escapeHtml(dataValue)}"
         ${matchWidth ? 'data-match-width' : ''}
         ${multiple ? 'data-multiple' : ''}>
      ${input ? `<input type="hidden" name="${escapeHtml(input)}" value="${escapeHtml(value ?? '')}" data-table-select-input${inputClass ? ` class="${escapeHtml(inputClass)}"` : ''}${renderInputData(inputData)}>` : ''}
      ${meta ? `<div class="table-select__meta">${escapeHtml(meta)}</div>` : ''}
      ${trigger}
      ${disabled ? '' : `
        <div class="table-select__panel" role="listbox" aria-label="${escapeHtml(field)}"${multiple ? ' aria-multiselectable="true"' : ''}>
          ${hinweis ? `<p class="table-select__hinweis">${escapeHtml(hinweis)}</p>` : ''}
          ${options.map(o => (multiple ? renderCheckOption(o, werte) : renderOption(o, value))).join('')}
        </div>
      `}
    </div>
  `;
}

export class TableSelect {
  constructor() {
    this._abortController = null;
  }

  /** Bindet die delegierten Listener einmalig. Weitere Aufrufe sind No-Ops. */
  init() {
    if (this._abortController) return;
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('.table-select__trigger');
      if (trigger && !trigger.classList.contains('table-select__trigger--disabled')) {
        e.preventDefault();
        e.stopPropagation();
        this.toggle(trigger.closest('.table-select'));
        return;
      }

      // Mehrfachauswahl: die Checkbox schaltet nativ, das Panel bleibt offen
      if (e.target.closest('.table-select__portal[data-multiple]')) return;

      const item = e.target.closest('.table-select__portal .table-select__item');
      if (item) {
        e.preventDefault();
        e.stopPropagation();
        this.select(item);
        return;
      }

      if (!e.target.closest('.table-select')) this.closeAll();
    }, { signal });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.closeAll();
    }, { signal });

    window.addEventListener('scroll', () => {
      if (document.querySelector('.table-select__portal')) this.closeAll();
    }, { capture: true, signal });

    window.addEventListener('resize', () => this.closeAll(), { signal });
  }

  closeAll() {
    const aenderungen = [];
    document.querySelectorAll('.table-select__portal').forEach((p) => {
      const aenderung = this.mehrfachAenderung(p);
      if (aenderung) aenderungen.push(aenderung);
      p.remove();
    });
    document.querySelectorAll('.table-select.show').forEach(w => {
      w.classList.remove('show');
      w.querySelector('.table-select__trigger')?.setAttribute('aria-expanded', 'false');
    });
    aenderungen.forEach(detail => {
      document.dispatchEvent(new CustomEvent('table-select-change', { bubbles: true, detail }));
    });
  }

  /** Auswahl eines Mehrfach-Portals; null, wenn nichts geaendert wurde. */
  mehrfachAenderung(portal) {
    const wrapper = portal._sourceWrapper;
    if (!wrapper?.hasAttribute('data-multiple')) return null;
    const werte = [...portal.querySelectorAll('input[type="checkbox"]:checked')].map(i => i.value);
    const vorher = leseWerte(wrapper);
    if (werte.length === vorher.length && werte.every(v => vorher.includes(v))) return null;

    wrapper.dataset.value = JSON.stringify(werte);
    wrapper.querySelectorAll('.table-select__panel input[type="checkbox"]').forEach((i) => {
      i.defaultChecked = werte.includes(i.value);
    });
    return { field: wrapper.dataset.field, itemId: wrapper.dataset.itemId, value: werte, element: wrapper };
  }

  toggle(wrapper) {
    const isOpen = wrapper?.classList.contains('show');
    this.closeAll();
    if (!wrapper || isOpen) return;
    this.open(wrapper);
  }

  open(wrapper) {
    const source = wrapper.querySelector('.table-select__panel');
    const trigger = wrapper.querySelector('.table-select__trigger');
    if (!source || !trigger) return null;

    const portal = source.cloneNode(true);
    portal.classList.remove('table-select__panel');
    portal.classList.add('table-select__portal');
    portal._sourceWrapper = wrapper;
    if (wrapper.hasAttribute('data-multiple')) portal.setAttribute('data-multiple', '');

    document.body.appendChild(portal);
    this.position(trigger, portal);

    wrapper.classList.add('show');
    trigger.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => portal.classList.add('show'));
    return portal;
  }

  position(trigger, portal) {
    const rect = trigger.getBoundingClientRect();
    if (portal._sourceWrapper?.hasAttribute('data-match-width')) {
      portal.classList.add('table-select__portal--match');
      portal.style.width = rect.width + 'px';
      portal.style.minWidth = rect.width + 'px';
    }
    const portalHeight = portal.offsetHeight || portal.scrollHeight || 240;
    const portalWidth = portal.offsetWidth || 180;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < portalHeight + 8 && rect.top > spaceBelow;

    if (openUp) {
      portal.style.top = Math.max(8, rect.top - portalHeight - 4) + 'px';
      portal.style.transformOrigin = 'bottom left';
    } else {
      portal.style.top = (rect.bottom + 4) + 'px';
      portal.style.transformOrigin = 'top left';
    }

    const left = Math.min(rect.left, window.innerWidth - portalWidth - 8);
    portal.style.left = Math.max(8, left) + 'px';
  }

  select(item) {
    const portal = item.closest('.table-select__portal');
    const wrapper = portal?._sourceWrapper;
    const value = item.dataset.value ?? '';

    this.closeAll();
    if (!wrapper) return;
    if (String(wrapper.dataset.value ?? '') === String(value)) return;

    this.syncForm(wrapper, item, value);

    document.dispatchEvent(new CustomEvent('table-select-change', {
      bubbles: true,
      detail: {
        field: wrapper.dataset.field,
        itemId: wrapper.dataset.itemId,
        value,
        element: wrapper
      }
    }));
  }

  /**
   * Formular-Modus (hidden input vorhanden): Wert, Label und Haken direkt am
   * Wrapper nachziehen, damit Formulare nichts neu rendern muessen. Tabellen
   * ohne Input bleiben bei ihrem Re-Render.
   */
  syncForm(wrapper, item, value) {
    const input = wrapper.querySelector('input[data-table-select-input]');
    if (!input) return;

    input.value = value;
    wrapper.dataset.value = value;

    const label = item.querySelector('.table-select__item-label')?.textContent ?? '';
    const trigger = wrapper.querySelector('.table-select__trigger');
    const labelEl = trigger?.querySelector('.table-select__label');
    if (labelEl) labelEl.textContent = label;
    trigger?.classList.toggle('table-select__trigger--empty', value === '');

    wrapper.querySelectorAll('.table-select__panel .table-select__item').forEach(el => {
      const aktiv = (el.dataset.value ?? '') === value;
      el.classList.toggle('is-active', aktiv);
      el.setAttribute('aria-selected', String(aktiv));
      el.querySelectorAll(':scope > :not(.table-select__dot):not(.table-select__item-label)')
        .forEach(extra => extra.remove());
      if (aktiv) el.insertAdjacentHTML('beforeend', CHECK_ICON);
    });
  }

  destroy() {
    this.closeAll();
    this._abortController?.abort();
    this._abortController = null;
  }
}

export const tableSelect = new TableSelect();
