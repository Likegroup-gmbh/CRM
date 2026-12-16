// konzeptZellen.js
// Zellen der Konzept-Tabelle nach Entwurf O4: Auswahl, Nr., Konzept, Hook mit
// Varianten und Beschreibung. Reine Text-Zellen sind selbst das Feld (kein Rahmen,
// Fokus als Innenrahmen über die ganze Zelle). Gespeichert wird per Blur über
// data-field (StrategieDetailTableEvents › konzeptTextFelder.js).

import { escapeAttr } from '../../core/VideoUploadUtils.js';
import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { beschreibungStrukturVon, normalisiereStruktur } from './videoidee/beschreibungStruktur.js';
import { isVideoideeVorschlag } from './videoideeVorschlag.js';
import { getPlatformIcon } from './strategieMedienZellen.js';

export const TITEL_FELD = 'beschreibung_struktur.titel';
export const HOOK_FELD = 'beschreibung_struktur.hook';
export const VARIANTE_FELD = 'hook_varianten';

const PLATTFORM_LABEL = { tiktok: 'TikTok', instagram: 'Instagram', youtube: 'YouTube' };

function strukturVon(item) {
  return isVideoideeVorschlag(item)
    ? normalisiereStruktur(item?.beschreibung_struktur)
    : beschreibungStrukturVon(item);
}

const LABEL_ZEILE = /^(Titel|Angle|Hook|Visual[ -]?Hook|Hauptteil|CTA)\s*:/i;

/** Altbestand: erste Zeile ohne Abschnitts-Label ist der Titel, der Rest der Hauptteil. */
function fliesstextBasis(text) {
  const zeilen = String(text || '').split('\n');
  const index = zeilen.findIndex((zeile) => zeile.trim());
  if (index < 0 || LABEL_ZEILE.test(zeilen[index].trim())) return null;
  return {
    titel: zeilen[index].trim(),
    hauptteil: zeilen.slice(index + 1).join('\n').trim()
  };
}

/**
 * Struktur, auf der eine Änderung an Titel oder Hook aufsetzt. Ohne gespeicherte Struktur
 * wird der Fließtext zerlegt, damit beim ersten Speichern nichts verloren geht.
 */
export function konzeptStrukturBasis(item) {
  const gespeichert = normalisiereStruktur(item?.beschreibung_struktur);
  if (gespeichert) return { ...gespeichert };
  const geparst = beschreibungStrukturVon(item);
  const basis = fliesstextBasis(item?.beschreibung);
  if (geparst) return { ...geparst, titel: geparst.titel || basis?.titel || '' };
  return basis || {};
}

export function konzeptTitelVon(item) {
  if (isVideoideeVorschlag(item)) return strukturVon(item)?.titel || '';
  return konzeptStrukturBasis(item).titel || '';
}

export function konzeptHookVon(item) {
  return strukturVon(item)?.hook || '';
}

export function hookVariantenVon(item) {
  const liste = Array.isArray(item?.hook_varianten) ? item.hook_varianten : [];
  return liste.map((text) => String(text ?? '').trim()).filter(Boolean);
}

/** Textfeld, das die ganze Zelle füllt. Ohne Recht nur Text. */
export function renderZellenFeld({ field, itemId, value, placeholder, editable, klasse = '', extra = '' }) {
  const css = `konzept-feld${klasse ? ` ${klasse}` : ''}`;
  if (!editable) {
    // cell-text-readonly: Kunden öffnen per Klick die Videoidee (StrategieDetailTableEvents).
    return value
      ? `<div class="${css} konzept-feld--lesen cell-text-readonly">${escapeHtml(value)}</div>`
      : `<div class="${css} konzept-feld--lesen cell-text-readonly is-leer">–</div>`;
  }
  return `<textarea class="${css}" rows="1" data-field="${field}" data-item-id="${escapeAttr(itemId)}"
    placeholder="${escapeAttr(placeholder)}" ${extra}>${escapeHtml(value)}</textarea>`;
}

export function renderAuswahlZelle(item, ausgewaehlt) {
  if (isVideoideeVorschlag(item)) return '<td class="col-auswahl"></td>';
  return `<td class="col-auswahl">
    <input type="checkbox" class="konzept-checkbox konzept-auswahl" data-item-id="${escapeAttr(item.id)}"
      aria-label="Konzept auswählen" ${ausgewaehlt ? 'checked' : ''}>
  </td>`;
}

function renderReferenzLink(item) {
  if (!item.video_link) return '';
  const label = PLATTFORM_LABEL[item.plattform] || 'Referenz';
  const plattformIcon = getPlatformIcon(item.plattform) || icon('link');
  return `<a class="konzept-referenz" href="${escapeAttr(item.video_link)}" target="_blank" rel="noopener noreferrer"
      title="${escapeAttr(item.video_link)}">${plattformIcon}<span>${escapeHtml(label)}</span>${icon('external-link')}</a>`;
}

export function renderKonzeptZelle(item, editable) {
  return `<td class="col-konzept konzept-textzelle">
    ${renderZellenFeld({
      field: TITEL_FELD,
      itemId: item.id,
      value: konzeptTitelVon(item),
      placeholder: 'Konzept …',
      editable,
      klasse: 'konzept-feld--titel'
    })}
    ${renderReferenzLink(item)}
  </td>`;
}

function renderVariantenToggle(item, anzahl, offen) {
  const label = offen ? `${anzahl} ${anzahl === 1 ? 'Variante' : 'Varianten'}` : `+${anzahl} ${anzahl === 1 ? 'Variante' : 'Varianten'}`;
  return `<button type="button" class="konzept-varianten-toggle" data-item-id="${escapeAttr(item.id)}"
      aria-expanded="${offen ? 'true' : 'false'}">${icon(offen ? 'chevron-down' : 'chevron-right')}<span>${label}</span></button>`;
}

function renderVariante(item, text, index, editable) {
  return `<div class="konzept-variante">
    <span class="konzept-variante__label">Variante ${index + 2}</span>
    ${renderZellenFeld({
      field: VARIANTE_FELD,
      itemId: item.id,
      value: text,
      placeholder: 'Hook-Variante …',
      editable,
      klasse: 'konzept-feld--variante',
      extra: `data-variante-index="${index}"`
    })}
  </div>`;
}

/**
 * Hook mit Varianten. Gesperrter Hook (ADR 0054) bleibt lesbar, aber nicht editierbar.
 * @param {{ editable: boolean, offen: boolean, neueVariante?: boolean }} opts
 */
export function renderHookZelle(item, { editable, offen, neueVariante = false }) {
  const varianten = hookVariantenVon(item);
  const hookEditierbar = editable && !item.hook_gesperrt;
  const zeigeVarianten = offen || neueVariante;
  const liste = neueVariante ? [...varianten, ''] : varianten;
  return `<td class="col-hook konzept-textzelle konzept-hookzelle${item.hook_gesperrt ? ' is-gesperrt' : ''}">
    ${renderZellenFeld({
      field: HOOK_FELD,
      itemId: item.id,
      value: konzeptHookVon(item),
      placeholder: 'Hook …',
      editable: hookEditierbar,
      klasse: 'konzept-feld--hook'
    })}
    ${varianten.length ? renderVariantenToggle(item, varianten.length, zeigeVarianten) : ''}
    ${zeigeVarianten ? liste.map((text, index) => renderVariante(item, text, index, editable)).join('') : ''}
  </td>`;
}

export function renderBeschreibungZelle(item, editable) {
  const field = isVideoideeVorschlag(item) ? 'beschreibung' : 'kurzbeschreibung';
  return `<td class="col-beschreibung konzept-textzelle">
    ${renderZellenFeld({
      field,
      itemId: item.id,
      value: item[field] || '',
      placeholder: 'Beschreibung …',
      editable
    })}
  </td>`;
}
