// SeitenButton.js
// Button der Seitenaktionen in Topbar (Zone 1) und Werkzeugleiste (Zone 4):
// Hugeicon links, Text rechts. Ghost (Teilen, Spalten), Secondary (Kunde einladen) oder Main (Anlegen).
// Größe SM setzen die Zonen per CSS (produktion-zonen.css).

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';

const KLASSE = {
  ghost: 'mdc-btn mdc-btn--ghost',
  secondary: 'mdc-btn mdc-btn--secondary',
  main: 'mdc-btn'
};

/**
 * @param {object} opts
 * @param {string} opts.label
 * @param {string} opts.icon - Icon-Key (Hugeicons, seitenAktionIcons.js)
 * @param {'ghost'|'secondary'|'main'} [opts.variant='ghost']
 * @param {string} [opts.id]
 * @param {string} [opts.title]
 * @param {boolean} [opts.disabled] - mit `title` als Hinweis
 * @param {string} [opts.klasse] - weitere Klassen, z. B. 'mdc-btn--disabled' (Paper: Button SM / Main · deaktiviert)
 * @param {Record<string, string>} [opts.attrs] - weitere Attribute, z. B. { 'data-skripte-teilen': '' }
 * @returns {string}
 */
export function renderSeitenButton({ label, icon: iconKey, variant = 'ghost', id = '', title = '', disabled = false, klasse = '', attrs = {} }) {
  const attribute = [
    id ? `id="${escapeHtml(id)}"` : '',
    title ? `title="${escapeHtml(title)}"` : '',
    ...Object.entries(attrs).map(([name, wert]) => `${name}="${escapeHtml(wert)}"`),
    disabled ? 'disabled aria-disabled="true"' : ''
  ].filter(Boolean).join(' ');
  const klassen = [KLASSE[variant] || KLASSE.ghost, klasse].filter(Boolean).join(' ');
  return `<button type="button" class="${escapeHtml(klassen)}"${attribute ? ` ${attribute}` : ''}>${icon(iconKey)}<span>${escapeHtml(label)}</span></button>`;
}
