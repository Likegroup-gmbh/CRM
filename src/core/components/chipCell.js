// chipCell
// Tabellenzelle fuer einen Social-Link. Sichtbar ist ein Chip ("Reel · @handle"
// oder "@handle"), der als Overlay ueber dem Eingabefeld liegt - dasselbe
// Muster wie bei den Stats-Zahlen. Die Roh-URL steckt im Input und erscheint
// beim Fokussieren. Rechts sitzt entweder ein Status-Punkt, der zugleich Hinweis
// darauf ist, dass an der Zelle Aktionen haengen (die schwebende .hover-toolbar),
// oder ein eigener Aktions-Slot (Casting-Link-Spalte: Buttons direkt in der Zelle).
//
// Zentral, weil mehrere Spalten dieselbe Struktur brauchen: der Live-Link der
// Kooperationen-Videos und die Link-Spalte im Casting. Ohne dieses Modul
// laege das Muster mehrfach im Code und wuerde auseinanderdriften.
//
// Der Aufbau ist bewusst unabhaengig vom Datensatz: was im Chip steht und
// welche Farbe der Punkt hat, entscheidet der Aufrufer und uebergibt es als
// fertigen Wert. Nur das Geruest und das gezielte Nachziehen im DOM liegen hier.

import { formatLinkLabel, parseSocialLink } from '../format/socialLink.js';
import { icon } from '../../core/icons/IconSystem.js';

/**
 * Eigene Variante statt der aus entityColumnUtils: die escaped ueber
 * textContent und laesst Anfuehrungszeichen stehen. Hier landen Werte in
 * Attributen - vor allem von Hand eingetragene URLs -, ein ungeschuetztes "
 * wuerde das Attribut sprengen.
 */
function escapeHtml(text) {
  if (text == null) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

const INSTAGRAM_ICON = icon('instagram', { className: 'chip-cell__icon' });

const TIKTOK_ICON = icon('tiktok', { className: 'chip-cell__icon crm-icon--filled' });

const LINK_ICON = icon('link', { className: 'chip-cell__icon' });

export const CHIP_DOT_STATES = ['is-empty', 'is-idle', 'is-fetched', 'is-error', 'is-loading'];

/**
 * Innerer Inhalt des Chips: Plattform-Icon plus Beschriftung. Die Beschriftung
 * kommt aus formatLinkLabel und unterscheidet sich damit automatisch je Link -
 * "Reel · @handle" bei einem Beitrag, "@handle" bei einem Profil.
 *
 * @param {object} [opts]
 * @param {boolean} [opts.ohneIcon] nur die Beschriftung, wenn die Zelle das Plattform-Icon
 *   selbst zeigt (Casting-Link-Spalte)
 * @param {string} [opts.label] feste Beschriftung statt formatLinkLabel ("Instagram-Profil")
 * @param {string} [opts.href] macht die Beschriftung zum Link im neuen Tab. Nur dort setzen, wo
 *   der Chip nicht schon in einem Link steckt (renderStaticChip), sonst ist er verschachtelt
 * @param {string} [opts.linkTitle] Tooltip des Links
 */
export function renderPlatformChip(url, handle, { ohneIcon = false, label, href, linkTitle } = {}) {
  if (!url) return '';

  const { platform } = parseSocialLink(url);
  const icon = ohneIcon ? '' : platform === 'instagram'
    ? INSTAGRAM_ICON
    : platform === 'tiktok' ? TIKTOK_ICON : LINK_ICON;

  const text = escapeHtml(label || formatLinkLabel(url, handle));
  const beschriftung = href
    ? `<a class="chip-cell__label chip-cell__label--link" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"${linkTitle ? ` title="${escapeHtml(linkTitle)}"` : ''}>${text}</a>`
    : `<span class="chip-cell__label">${text}</span>`;
  return `${icon}${beschriftung}`;
}

/**
 * aria-hidden, weil derselbe Text als Hinweiszeile in der Toolbar steht - und
 * die erreicht man per Tastatur ueber den Fokus im Eingabefeld. Der Punkt ist
 * fuer Maus und Touch da; data-hover-toolbar-trigger macht ihn dort, wo es kein
 * Hover gibt, zum Ausloeser der Leiste.
 */
export function renderChipDot({ stateClass = 'is-empty', title = '' } = {}) {
  return `<span class="chip-cell__dot ${stateClass}" data-chip-cell-dot
    data-hover-toolbar-trigger aria-hidden="true" title="${escapeHtml(title)}"></span>`;
}

function inputAttrs(attrs = {}) {
  return Object.entries(attrs)
    .filter(([, value]) => value !== undefined && value !== null && value !== false)
    .map(([key, value]) => ` ${key}="${escapeHtml(value)}"`)
    .join('');
}

/**
 * Geruest der Zelle. Die direkten Kinder sind immer dieselben drei Elemente,
 * egal ob ein Link gesetzt ist - genau das war das Problem der alten Variante,
 * in der Extern-Link und Loesch-Button nur bei gefuellter URL existierten und
 * den Input dabei in der Breite verschoben haben.
 *
 * data-hover-toolbar meldet die Zelle bei der Engine an (nur mit spec.toolbar),
 * data-chip-cell + data-id sind der Anker, ueber den findChipCell (und
 * HoverToolbar.rebind) sie nach einem Neuaufbau der Zeile wiederfinden.
 *
 * @param {object}  spec
 * @param {string}  spec.toolbar         Name der Config in der HoverToolbarRegistry; ohne bleibt die Zelle ohne Toolbar
 * @param {string}  spec.name            Name fuer findChipCell, Standard: toolbar
 * @param {string}  spec.id              ID des Datensatzes
 * @param {object}  spec.input           { value, placeholder, className, ariaLabel, attrs }
 * @param {string}  spec.chip            HTML des Chip-Inhalts, meist renderPlatformChip
 * @param {object}  spec.dot             { stateClass, title }
 * @param {string}  spec.action          Optional: ersetzt den Status-Punkt (z.B. Fetch-Button)
 * @param {string}  spec.className       zusaetzliche Klassen am Wrapper
 */
export function renderChipCell({ toolbar, name, id, input = {}, chip = '', dot = {}, action, className = '' } = {}) {
  const inputClass = ['chip-cell__input', input.className].filter(Boolean).join(' ');
  const zellenName = name || toolbar || '';

  return `
    <div class="chip-cell${className ? ` ${className}` : ''}"${toolbar ? ` data-hover-toolbar="${escapeHtml(toolbar)}"` : ''} data-chip-cell="${escapeHtml(zellenName)}" data-id="${escapeHtml(id)}">
      <input type="text" class="${inputClass}"
        value="${escapeHtml(input.value || '')}"
        placeholder="${escapeHtml(input.placeholder || '')}"${input.ariaLabel ? ` aria-label="${escapeHtml(input.ariaLabel)}"` : ''}${inputAttrs(input.attrs)}/>
      <span class="chip-cell__chip" data-chip-cell-chip${chip ? '' : ' hidden'}>${chip}</span>
      ${action !== undefined ? `<span data-chip-cell-action>${action}</span>` : renderChipDot(dot)}
    </div>
  `;
}

/**
 * Kunden-/Readonly-Ansicht: derselbe Chip, aber ohne Input und Punkt und dafuer
 * als anklickbarer Link. Ohne URL bleibt es beim Platzhalter des Aufrufers.
 */
export function renderStaticChip({ href, chip, title = '' }) {
  if (!href || !chip) return '';
  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer"
    class="chip-cell__chip chip-cell__chip--static" title="${escapeHtml(title)}">${chip}</a>`;
}

/**
 * Bereits gerenderte Zelle nachziehen. Die Tabellen rendern einzelne Zellen
 * nicht neu, das DOM muss also gezielt gepatcht werden - sonst zeigt der Chip
 * nach einem Clear noch den alten Link.
 *
 * Ein fokussiertes Eingabefeld bleibt unangetastet: wer gerade tippt, soll den
 * eigenen Text nicht unter den Haenden weggezogen bekommen.
 */
export function applyChipCellState(cell, { value, chip, dot } = {}) {
  if (!cell) return;

  const input = cell.querySelector('.chip-cell__input');
  if (input && value !== undefined && document.activeElement !== input) {
    input.value = value || '';
  }

  const chipEl = cell.querySelector('[data-chip-cell-chip]');
  if (chipEl && chip !== undefined) {
    chipEl.innerHTML = chip || '';
    chipEl.hidden = !chip;
  }

  const dotEl = cell.querySelector('[data-chip-cell-dot]');
  if (dotEl && dot) {
    dotEl.classList.remove(...CHIP_DOT_STATES);
    dotEl.classList.add(dot.stateClass || 'is-empty');
    dotEl.title = dot.title || '';
  }
}

/**
 * Ladezustand, solange ein Abruf laeuft: Punkt als Spinner, an der Zelle die
 * Klasse is-loading (Zellen mit Aktions-Slot zeigen darueber ihren Hinweis).
 * Getrennt von applyChipCellState, weil der Ladezustand nicht aus den Daten
 * kommt - er endet mit dem naechsten Neuaufbau der Zeile von selbst.
 */
export function setChipCellLoading(cell, loading) {
  if (!cell) return;
  cell.classList.toggle('is-loading', !!loading);
  cell.querySelector('[data-chip-cell-dot]')?.classList.toggle('is-loading', !!loading);
}

/** Zelle eines Datensatzes ueber Zellen-Name und ID finden. */
export function findChipCell(name, id) {
  if (!name || id == null || id === '') return null;
  return document.querySelector(
    `.chip-cell[data-chip-cell="${name}"][data-id="${id}"]`
  );
}
