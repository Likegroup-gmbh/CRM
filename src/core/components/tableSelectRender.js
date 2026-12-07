// tableSelectRender.js
// HTML des Standard-Selects (TableSelect): Trigger plus Panel-Vorlage, die TableSelect beim
// Oeffnen als Portal an document.body klont. Optik: Paper "Upload B · 04/13" (Menue).

import { icon } from '../icons/IconSystem.js';
import { escapeHtml } from '../format.js';

const CHEVRON_ICON = `<span class="table-select__chevron">${icon('chevron-down')}</span>`;
export const HAKEN_ICON = icon('check', { size: 14, stroke: 2 });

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

function renderOption(option, activeValue, mitHaken) {
  const isActive = String(option.value) === String(activeValue);
  const classes = [
    'table-select__item',
    isActive ? 'is-active' : '',
    option.disabled ? 'is-disabled' : ''
  ].filter(Boolean).join(' ');
  const zusatzKlasse = option.zusatzTon ? ` table-select__zusatz--${escapeHtml(option.zusatzTon)}` : '';

  return `
    <button type="button"
            class="${classes}"
            role="option"
            aria-selected="${isActive}"
            data-value="${escapeHtml(option.value)}"
            ${option.disabled ? 'disabled' : ''}>
      ${mitHaken ? `<span class="table-select__haken">${isActive ? HAKEN_ICON : ''}</span>` : ''}
      ${renderDot(option)}
      ${option.pille ? `<span class="table-select__pille">${escapeHtml(option.pille)}</span>` : ''}
      <span class="table-select__item-label">${escapeHtml(option.label)}</span>
      ${option.zusatz ? `<span class="table-select__zusatz${zusatzKlasse}">${escapeHtml(option.zusatz)}</span>` : ''}
      ${option.aktion && !option.disabled ? `<span class="table-select__aktion">${escapeHtml(option.aktion)}</span>` : ''}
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

function renderKopf(titel, hinweis) {
  if (!titel && !hinweis) return '';
  return `
    <div class="table-select__kopf">
      ${titel ? `<p class="table-select__titel">${escapeHtml(titel)}</p>` : ''}
      ${hinweis ? `<p class="table-select__hinweis">${escapeHtml(hinweis)}</p>` : ''}
    </div>
  `;
}

/**
 * Zellen-HTML fuer ein Select-Feld.
 *
 * @param {object}   config
 * @param {string}   config.field        Feldname, landet im Change-Event
 * @param {string}   config.itemId       Datensatz-ID, landet im Change-Event
 * @param {string}   config.value        Aktuell gewaehlter Wert
 * @param {Array}    config.options      [{ value, label, color?, disabled?, triggerLabel?, pille?, zusatz?, zusatzTon?, aktion? }]
 *                                       oder { trenner: true } fuer eine Linie zwischen Gruppen;
 *                                       triggerLabel: kuerzerer Text im Trigger, wenn die Option aktiv ist;
 *                                       pille: kleine Marke vor dem Label (z. B. Format), ersetzt die Haken-Spalte;
 *                                       zusatz: Text rechts im Eintrag, zusatzTon 'warnung' faerbt ihn;
 *                                       aktion: Text rechts, nur beim Hover (z. B. "Übernehmen")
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
 * @param {string}   [config.titel]      Kopfzeile oben im Panel (fett)
 * @param {string}   [config.hinweis]    Zeile oben im Panel, unter dem Titel (z. B. zu einem Altwert)
 * @param {string}   [config.variant]    'tag': Trigger als Pille in der Farbe der aktiven Option
 * @param {string}   [config.triggerIcon] Fertiges Icon-HTML vor dem Label des Triggers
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
  titel = '',
  hinweis = '',
  variant = '',
  triggerIcon = ''
} = {}) {
  const eintraege = options.filter(o => !o.trenner);
  const werte = multiple ? (Array.isArray(value) ? value : []).map(String) : null;
  const active = multiple ? null : eintraege.find(o => String(o.value) === String(value));
  const label = multiple
    ? eintraege.filter(o => werte.includes(String(o.value))).map(o => o.label).join(', ') || placeholder
    : active?.triggerLabel || active?.label || placeholder;
  const isEmpty = multiple ? !werte.length : !active || (Boolean(input) && (value ?? '') === '');
  const mitHaken = !eintraege.some(o => o.pille);

  const triggerClasses = [
    'table-select__trigger',
    disabled ? 'table-select__trigger--disabled' : '',
    isEmpty ? 'table-select__trigger--empty' : ''
  ].filter(Boolean).join(' ');

  const title = multiple && !isEmpty ? ` title="${escapeHtml(label)}"` : '';
  const trigger = disabled
    ? `<span class="${triggerClasses}"${title}>
         ${triggerIcon}${renderDot(active)}
         <span class="table-select__label">${escapeHtml(label)}</span>
       </span>`
    : `<button type="button" class="${triggerClasses}" aria-haspopup="listbox" aria-expanded="false"${title}>
         ${triggerIcon}${renderDot(active)}
         <span class="table-select__label">${escapeHtml(label)}</span>
         ${CHEVRON_ICON}
       </button>`;
  const dataValue = multiple ? JSON.stringify(werte) : (value ?? '');
  const variantKlasse = variant ? ` table-select--${escapeHtml(variant)}` : '';
  const farbe = variant && active?.color ? ` style="--table-select-farbe: ${escapeHtml(active.color)}"` : '';
  const optionenHtml = options.map((o) => {
    if (o.trenner) return '<div class="table-select__trenner" role="separator"></div>';
    return multiple ? renderCheckOption(o, werte) : renderOption(o, value, mitHaken);
  }).join('');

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
          ${renderKopf(titel, hinweis)}
          ${optionenHtml}
        </div>
      `}
    </div>
  `;
}
