// strategieFeldControls.js
// Bedienelemente einzelner Konzept-Felder, geteilt von Tabelle und Videoidee-Drawer:
// Funnel-Stufe, Dauer, Persona, Skript-Status, Umsetzen und die langen Textzellen.
// In der Tabelle zeigt Entwurf O4 sie nicht mehr standardmäßig (siehe strategieColumns.js).

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { renderTableSelect } from '../../core/components/TableSelect.js';
import { renderSekundenSpanne, sekundenSpanneAttrs } from '../../core/components/SekundenSpanne.js';
import { formatStrategieVideolaenge, getStrategieVideolaenge } from './strategieVideolaenge.js';
import { STRATEGIE_FUNNEL_OPTIONS, getStrategieFunnel, renderFunnelBadge } from './strategieFunnelOptions.js';
import { getStrategiePersona, renderPersonaName } from './strategiePersonaOptions.js';
import { renderTextClipEye } from './strategieTextClip.js';

function feldEditierbar(detail, feld) {
  if (detail.isKunde) return false;
  if (window.isGastReadonly?.()) return false;
  if (!detail.canEdit) return false;
  return typeof window.permissionSystem?.canEditField === 'function'
    ? window.permissionSystem.canEditField('strategie', feld)
    : true;
}

/**
 * Funnel-Stufe: intern mit Edit-Recht ein Select, sonst (Kunde, Gast, Investor)
 * der Wert als Badge im Tag-Stil. Ein Videoidee-Vorschlag bleibt fuers Team
 * editierbar, das Team passt die Stufe vor dem Uebernehmen an.
 */
export function funnelEditable(detail) {
  return feldEditierbar(detail, 'strategie_funnel');
}

export function renderFunnelControl(detail, item) {
  const value = getStrategieFunnel(item);
  if (!funnelEditable(detail)) return renderFunnelBadge(value);
  return renderTableSelect({
    field: 'strategie_funnel',
    itemId: item.id,
    value,
    options: STRATEGIE_FUNNEL_OPTIONS
  });
}

/**
 * Dauer: intern mit Edit-Recht der Slider aus dem Briefing (von/bis in Sekunden),
 * sonst (Kunde, Gast, Investor) der Wert als Text. Ein Videoidee-Vorschlag bleibt
 * fuers Team editierbar, wie Funnel-Stufe.
 *   zelle:  in der Tabelle ein Button mit dem Wert, der den Slider als Popover oeffnet
 *   drawer: im Videoidee-Drawer der Slider direkt
 */
export function videolaengeEditable(detail) {
  return feldEditierbar(detail, 'strategie_videolaenge');
}

export function renderVideolaengeControl(detail, item, { variant = 'zelle' } = {}) {
  const iv = getStrategieVideolaenge(item);
  const text = formatStrategieVideolaenge(item);

  if (!videolaengeEditable(detail)) {
    return text ? `<span class="strategie-videolaenge-text">${escapeHtml(text)}</span>` : '–';
  }

  if (variant === 'drawer') {
    const spanne = { von: iv?.von, bis: iv?.bis };
    return `<div class="videoidee-dauer" ${sekundenSpanneAttrs({ name: 'videolaenge', ...spanne })} data-item-id="${escapeAttr(item.id)}">${renderSekundenSpanne(spanne)}</div>`;
  }

  return `<button type="button" class="strategie-videolaenge-trigger${text ? '' : ' is-empty'}"
      data-videolaenge-trigger
      data-item-id="${escapeAttr(item.id)}"
      aria-haspopup="dialog"
      aria-label="Dauer wählen">${text ? escapeHtml(text) : 'Dauer wählen'}</button>`;
}

/**
 * Persona: intern mit Edit-Recht ein Select aus den Briefing-Personas, sonst
 * (Gast, Investor) der Name. Ein Videoidee-Vorschlag bleibt fuers Team editierbar.
 */
export function personaEditable(detail) {
  return feldEditierbar(detail, 'strategie_persona');
}

export function renderPersonaControl(detail, item) {
  const value = getStrategiePersona(item);
  if (!personaEditable(detail)) {
    return renderPersonaName(value ? detail.personaById?.get(value) : null);
  }
  return renderTableSelect({
    field: 'strategie_persona',
    itemId: item.id,
    value,
    options: detail.personaOptions ? detail.personaOptions(item) : []
  });
}

/** Freigabe als Badge. Leer heißt Gedankenstrich, kein Status „Offen“. */
export function renderSkriptFreigabeStatus(item) {
  if (!item?.skript_freigabe) return '–';
  return '<span class="status-badge success">Freigegeben</span>';
}

/**
 * Umgesetzt-Zelle: Klickbar nur mit Feld-Edit-Recht (Kunde darf, Investor
 * nicht). Ohne Recht steht da nur der Zustand, kein disabled-Toggle.
 */
export function renderUmgesetztCell(item, readonly) {
  const isUmgesetzt = !!item.video_umgesetzt;
  if (readonly) {
    return `<span class="strategie-umgesetzt-state${isUmgesetzt ? ' is-active' : ''}" title="${isUmgesetzt ? 'Umsetzen' : 'Nicht umsetzen'}">${isUmgesetzt ? '✓' : '–'}</span>`;
  }
  return `
    <label class="toggle-switch strategie-umgesetzt-toggle-wrapper">
      <input type="checkbox"
        class="strategie-umgesetzt-toggle"
        data-field="video_umgesetzt"
        data-item-id="${item.id}"
        ${isUmgesetzt ? 'checked' : ''}>
      <span class="toggle-slider"></span>
    </label>`;
}

/**
 * Umsetzungsvorgabe, Kundenadaption, Transkript und Caption bleiben auf Bildhöhe. Das Auge klappt
 * den Rest auf, der Videoidee-Drawer bleibt die zweite Stelle für den vollen Text.
 */
export function renderClippedTextCell(detail, item, field, cssClass, placeholder, readonly) {
  const value = item[field] || '';

  const inner = !detail.isKunde
    ? `<textarea
          class="strategie-textarea${readonly ? ' readonly-textarea' : ''}"
          placeholder="${placeholder}"
          data-field="${field}"
          data-item-id="${item.id}"
          ${readonly ? 'readonly' : ''}
        >${escapeHtml(value)}</textarea>`
    : `<div class="cell-text-readonly">${escapeHtml(value) || '-'}</div>`;

  return `
    <td class="cell-textarea ${cssClass}">
      <div class="strategie-text-clip">
        <div class="strategie-text-clip__body">
          ${inner}
        </div>
        ${renderTextClipEye()}
      </div>
    </td>
  `;
}
