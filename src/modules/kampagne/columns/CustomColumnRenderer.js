// CustomColumnRenderer.js
// Rendert Custom Column Header und Zellen fuer alle 6 Feldtypen.
// Nutzt exakt die gleichen CSS-Klassen und Patterns wie die bestehenden Felder.

import { isColumnVisible } from './ColumnRegistry.js';
import { CustomDatePicker } from '../../../core/components/CustomDatePicker.js';
import { icon } from '../../../core/icons/IconSystem.js';
import { renderStackedTextarea } from '../videoTableFieldCells.js';
import { ordnerLinkHtml } from '../../../core/ablage/ablageOrdnerLink.js';

const EXTERNAL_LINK_ICON = `${icon('arrow-top-right')}`;

const FOLDER_ICON = `${icon('folder')}`;

const UPLOAD_ICON = `${icon('upload')}`;

const GEAR_ICON = `${icon('cog')}`;

function escapeHtml(text) {
  if (!text) return '';
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// Typabhaengige Zusatzklassen: Checkbox-Stack, Kommentar- bzw. Text-Spaltenbreite.
function typeClass(col) {
  if (col.fieldType === 'boolean') return ' checkbox-stack';
  if (col.fieldType === 'comment') return ' col-custom-comment';
  if (col.fieldType === 'text') return ' col-custom-text';
  return '';
}

export function renderCustomHeader(col, hiddenColumns, isKunde) {
  const vis = isColumnVisible(col.id, hiddenColumns, isKunde) ? '' : 'style="display:none;"';
  const drag = (window.canFeature?.('kampagneTableLayout') ?? false) ? 'draggable="true"' : '';
  return `<th class="col-header ${col.id}${typeClass(col)}" ${vis} data-col="${col.dataCol}" data-col-id="${col.id}" ${drag}>
    ${escapeHtml(col.label)}
    <div class="resize-handle resize-handle-col" data-col="${col.dataCol}"></div>
  </th>`;
}

export function renderCustomCell(col, koop, videos, store, table) {
  const hiddenColumns = table.hiddenColumns || [];
  const isKunde = table.isKundeRole();
  const vis = isColumnVisible(col.id, hiddenColumns, isKunde) ? '' : 'style="display:none;"';

  if (isKunde && !col.visibleForKunden) {
    return `<td class="grid-cell ${col.id}" data-col-id="${col.id}" ${vis}></td>`;
  }

  // Editierbarkeit ist eine Capability: Investor (intern, view-only) sperrt
  // genau wie der Kunde — nur ueber das Entity-Edit-Recht, nicht die Rolle.
  // Ausnahme: Spalten mit "Kunde darf bearbeiten" (nicht bei Upload, RLS sperrt das ebenfalls).
  const kundeDarfEditieren = isKunde && col.editableByKunden === true && col.fieldType !== 'upload';
  const isEditable = kundeDarfEditieren || (window.permissionSystem?.canEdit('kooperation') ?? false);

  if (col.entityType === 'video') {
    return renderVideoLevelCell(col, koop, videos, store, vis, isEditable, table);
  }
  return renderKooperationLevelCell(col, koop, store, vis, isEditable);
}

function renderKooperationLevelCell(col, koop, store, vis, isEditable) {
  const value = store?.getCustomColumnValue(koop.id, col.uuid) ?? '';
  const content = renderFieldByType(col, koop.id, value, isEditable);
  return `<td class="grid-cell ${col.id}${typeClass(col)}" data-col-id="${col.id}" ${vis}>${content}</td>`;
}

function renderVideoLevelCell(col, koop, videos, store, vis, isEditable, table) {
  if (!videos || videos.length === 0) {
    return `<td class="grid-cell video-stack-cell ${col.id}" data-col-id="${col.id}" ${vis}><span class="text-muted">-</span></td>`;
  }

  const stack = videos.map(video => {
    const value = store?.getCustomColumnValue(video.id, col.uuid) ?? '';
    const content = renderFieldByType(col, video.id, value, isEditable);
    const approvedClass = video.freigabe ? 'video-field-wrapper--approved' : '';
    return `<div class="video-field-wrapper ${approvedClass}" data-video-id="${video.id}">${content}</div>`;
  }).join('');

  const center = col.fieldType === 'upload' ? ' video-stack-cell--center' : '';
  return `<td class="grid-cell video-stack-cell${center} ${col.id}${typeClass(col)}" data-col-id="${col.id}" ${vis}><div class="video-fields-stack">${stack}</div></td>`;
}

function renderFieldByType(col, entityId, value, isEditable) {
  const attrs = `data-custom-column-id="${col.uuid}" data-entity-id="${entityId}"`;

  switch (col.fieldType) {
    case 'text':
      return renderTextField(attrs, value, isEditable, col.label);
    case 'comment':
      return renderStackedTextarea({ attrs, value, placeholder: col.label, readonly: !isEditable });
    case 'link':
      return renderLinkField(attrs, value, isEditable);
    case 'date':
      return renderDateField(col, entityId, value, isEditable);
    case 'boolean':
      return renderBooleanField(attrs, value, isEditable);
    case 'dropdown':
      return renderDropdownField(attrs, value, isEditable, col);
    case 'number':
      return renderNumberField(attrs, value, isEditable, col.label);
    case 'upload':
      return renderUploadField(attrs, col, entityId, value, isEditable);
    default:
      return renderTextField(attrs, value, isEditable, col.label);
  }
}

function renderTextField(attrs, value, isEditable, placeholder) {
  // Textarea, kein einzeiliges Input: weicher Umbruch und Enter als Zeilenumbruch.
  // custom-col-text haelt das Feld aus der Kommentar-Autosave-Pipeline heraus.
  return `<div class="custom-col-text-wrap">${renderStackedTextarea({
    attrs,
    value,
    placeholder,
    readonly: !isEditable,
    className: 'custom-col-input custom-col-text'
  })}</div>`;
}

function renderLinkField(attrs, value, isEditable) {
  if (!isEditable) {
    return value
      ? `<a href="${escapeHtml(value)}" target="_blank" rel="noopener noreferrer" class="external-link-btn stacked-video-link-btn" title="Link öffnen">${EXTERNAL_LINK_ICON}</a>`
      : `<span class="stacked-video-empty">-</span>`;
  }

  return `<input type="text" class="grid-input stacked-video-input custom-col-input" 
    ${attrs} value="${escapeHtml(value)}" 
    placeholder="Link"/>`;
}

function renderDateField(col, entityId, value, isEditable) {
  const formatDate = (d) => {
    if (!d) return '—';
    const date = new Date(d + 'T00:00:00');
    if (isNaN(date)) return '—';
    return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  if (!isEditable) {
    return `<div class="video-deadline-text">${formatDate(value)}</div>`;
  }

  const pickerHtml = CustomDatePicker.render({
    id: entityId,
    entity: 'custom',
    field: col.uuid,
    value: value || '',
    label: col.label,
    inputClass: 'video-date-picker-input custom-col-input custom-col-date'
  });
  const displayText = formatDate(value);
  return `<div class="video-date-cell">${pickerHtml}<span class="video-date-display">${displayText}</span></div>`;
}

function renderBooleanField(attrs, value, isEditable) {
  const checked = value === 'true' || value === true;
  return `<div class="stacked-video-checkbox-wrapper">
    <input type="checkbox" class="grid-checkbox stacked-video-checkbox custom-col-input custom-col-checkbox" 
      ${attrs} ${checked ? 'checked' : ''} 
      ${!isEditable ? 'disabled' : ''}/>
  </div>`;
}

function renderDropdownField(attrs, value, isEditable, col) {
  const options = col.dropdownOptions || [];

  if (!isEditable) {
    return `<span class="custom-col-dropdown-value">${escapeHtml(value || '—')}</span>`;
  }

  const optionHtml = options.map(opt =>
    `<option value="${escapeHtml(opt.label)}" ${opt.label === value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
  ).join('');

  return `<select class="grid-select stacked-video-select custom-col-input custom-col-select" ${attrs}>
    <option value="">– wählen –</option>
    ${optionHtml}
  </select>`;
}

function renderNumberField(attrs, value, isEditable, placeholder) {
  return `<input type="number" class="grid-input stacked-video-input custom-col-input custom-col-number" 
    ${attrs} value="${escapeHtml(value != null ? String(value) : '')}" 
    ${!isEditable ? 'readonly' : ''} 
    placeholder="${escapeHtml(placeholder)}" step="any"/>`;
}

function renderUploadField(attrs, col, entityId, value, isEditable) {
  if (value) {
    // SharePoint-Ordner: Kunden bekommen einen Leselink auf den Spalten-Ordner, alte Links bleiben <a href>
    const folderLink = ordnerLinkHtml({
      url: value,
      spalte: { customColumnId: col.uuid, entityId },
      inhalt: FOLDER_ICON,
      klasse: 'media-pill-btn custom-upload-folder-link',
      titel: 'Ordner öffnen',
    });
    if (!folderLink) return `<span class="no-content-placeholder">—</span>`;
    // Gleiches Markup wie die Standard-Spalten (renderContentCell): Wrapper + Pill-Buttons
    const gear = isEditable
      ? `<button type="button" class="media-pill-btn custom-upload-btn custom-upload-settings-btn" data-custom-column-id="${col.uuid}" data-entity-id="${entityId}" data-column-name="${escapeHtml(col.label)}" title="Dateien verwalten">${GEAR_ICON}</button>`
      : '';
    return `<div class="content-cell-actions">${folderLink}${gear}</div>`;
  }

  if (!isEditable) {
    return `<span class="no-content-placeholder">—</span>`;
  }

  return `<div class="content-cell-actions"><button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm video-upload-btn custom-upload-btn" data-custom-column-id="${col.uuid}" data-entity-id="${entityId}" data-column-name="${escapeHtml(col.label)}" title="Dateien hochladen">${UPLOAD_ICON} Upload</button></div>`;
}
