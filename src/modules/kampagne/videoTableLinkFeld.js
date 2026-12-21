// videoTableLinkFeld.js
// Link-Zelle der Kooperationstabelle: "Link Skript / Briefing" und eigene Link-Spalten.
// Das Feld bleibt ein Feld (Klick bearbeitet wie bisher), rechts sitzt ein fester
// Oeffnen-Button, der den Link in einem neuen Tab oeffnet. Der Platz ist immer
// reserviert, damit beim Einfuegen nichts springt. Kunden sehen den Link als Text
// plus Button, ohne Eingabefeld. Steht dort kein Link (Freitext), bleibt der Button leer.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { normalizeUrl } from '../../core/UrlHelper.js';

const OEFFNEN_ICON = icon('arrow-top-right');
const OEFFNEN_TITEL = 'Link in neuem Tab öffnen';
const FELD_SELEKTOR = '.link-feld__input';

/**
 * Macht aus der Eingabe ein Ziel fuer den Button. Leer, wenn es kein Link ist:
 * Freitext mit Leerzeichen ("siehe Mail") oder ein Wort ohne Punkt zaehlt nicht.
 * Fehlt http(s)://, wird https:// ergaenzt, andere Schemas (javascript:) fallen raus.
 */
export function linkZiel(wert) {
  const text = String(wert ?? '').trim();
  if (!text || /\s/.test(text)) return '';
  if (!/^https?:\/\//i.test(text) && !text.includes('.')) return '';
  return normalizeUrl(text);
}

function oeffnenHtml(ziel) {
  if (!ziel) return `<a class="link-feld__open is-leer" aria-hidden="true" tabindex="-1">${OEFFNEN_ICON}</a>`;
  return `<a class="link-feld__open" href="${escapeHtml(ziel)}" target="_blank" rel="noopener noreferrer" title="${OEFFNEN_TITEL}" aria-label="${OEFFNEN_TITEL}">${OEFFNEN_ICON}</a>`;
}

/**
 * @param {object} opt
 * @param {string} opt.attrs data-Attribute des Feldes (Entity, Id, Feldname)
 * @param {string} [opt.value]
 * @param {boolean} opt.editable
 * @param {string} opt.inputClass Klassen des Eingabefeldes (Speichern haengt daran)
 * @param {string} [opt.placeholder]
 */
export function renderLinkFeld({ attrs, value, editable, inputClass, placeholder = 'Link einfügen' }) {
  const wert = value || '';
  const ziel = linkZiel(wert);

  if (!editable) {
    if (!wert) return '<span class="stacked-video-empty">-</span>';
    const text = ziel
      ? `<a class="link-feld__text" href="${escapeHtml(ziel)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(wert)}">${escapeHtml(wert)}</a>`
      : `<span class="link-feld__text" title="${escapeHtml(wert)}">${escapeHtml(wert)}</span>`;
    return `<div class="link-feld link-feld--lesen">${text}${oeffnenHtml(ziel)}</div>`;
  }

  return `<div class="link-feld">
    <input type="text" class="${inputClass} link-feld__input" ${attrs}
      value="${escapeHtml(wert)}" placeholder="${escapeHtml(placeholder)}" autocomplete="off"/>
    ${oeffnenHtml(ziel)}
  </div>`;
}

/** Zieht den Button nach, wenn sich der Text im Feld aendert. */
export function linkFeldAktualisieren(input) {
  const button = input.closest('.link-feld')?.querySelector('.link-feld__open');
  if (!button) return;
  const ziel = linkZiel(input.value);
  button.classList.toggle('is-leer', !ziel);
  if (ziel) {
    button.setAttribute('href', ziel);
    button.setAttribute('target', '_blank');
    button.setAttribute('rel', 'noopener noreferrer');
    button.setAttribute('title', OEFFNEN_TITEL);
    button.setAttribute('aria-label', OEFFNEN_TITEL);
    button.removeAttribute('aria-hidden');
    button.removeAttribute('tabindex');
  } else {
    ['href', 'target', 'rel', 'title', 'aria-label'].forEach((a) => button.removeAttribute(a));
    button.setAttribute('aria-hidden', 'true');
    button.setAttribute('tabindex', '-1');
  }
}

/**
 * Haengt Button-Nachzug und Tastatur an die Tabelle: Eingabe und Verlassen des
 * Feldes aktualisieren den Button, Enter speichert (Feld verlassen), Esc verwirft
 * (Wert vom Fokus zurueck, der Basiswert verhindert das Speichern).
 */
export function bindLinkFeld(container, signal) {
  const feldVon = (e) => e.target?.closest?.(FELD_SELEKTOR) || null;

  const nachziehen = (e) => {
    const feld = feldVon(e);
    if (feld) linkFeldAktualisieren(feld);
  };
  container.addEventListener('input', nachziehen, { signal });
  container.addEventListener('focusout', nachziehen, { signal });

  container.addEventListener('keydown', (e) => {
    const feld = feldVon(e);
    if (!feld) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      feld.blur();
    } else if (e.key === 'Escape') {
      if (feld.dataset.fieldBaseline !== undefined) feld.value = feld.dataset.fieldBaseline;
      linkFeldAktualisieren(feld);
      feld.blur();
    }
  }, { signal });
}
