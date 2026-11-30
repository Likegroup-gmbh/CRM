// mehrfachAuswahlPopover.js
// Checkbox-Liste als Popover am Anker (Portal an body). Gespeichert wird beim Schließen,
// nur wenn sich die Auswahl geändert hat. Klick daneben und Escape schließen.

import { escapeHtml } from '../format.js';

const POPOVER_CLASS = 'mehrfach-popover';
const ABSTAND = 6;
const RAND = 8;

let offen = null;

function schliesse(speichern = true) {
  if (!offen) return;
  const { el, start, onClose, ac } = offen;
  offen = null;
  ac.abort();
  const auswahl = [...el.querySelectorAll('input[type="checkbox"]:checked')].map(i => i.value);
  el.remove();
  const geaendert = auswahl.length !== start.length || auswahl.some(v => !start.includes(v));
  if (speichern && geaendert) onClose?.(auswahl);
}

function platziere(el, anker) {
  const r = anker.getBoundingClientRect();
  const hoehe = el.offsetHeight;
  const breite = el.offsetWidth;
  const unten = window.innerHeight - r.bottom - ABSTAND - RAND;
  const top = hoehe > unten && r.top > unten ? r.top - ABSTAND - hoehe : r.bottom + ABSTAND;
  const left = Math.min(Math.max(RAND, r.left), window.innerWidth - breite - RAND);
  el.style.top = `${Math.max(RAND, Math.round(top))}px`;
  el.style.left = `${Math.round(left)}px`;
}

/**
 * @param {object} opts
 * @param {Element} opts.anker
 * @param {string[]} opts.optionen
 * @param {string[]} opts.auswahl
 * @param {string} [opts.hinweis]   Zeile über der Liste, z. B. zum Altwert
 * @param {(auswahl: string[]) => void} opts.onClose
 */
export function oeffneMehrfachAuswahl({ anker, optionen, auswahl = [], hinweis = '', onClose }) {
  const warOffenFuer = offen?.anker;
  schliesse();
  if (warOffenFuer === anker) return;

  const el = document.createElement('div');
  el.className = POPOVER_CLASS;
  el.setAttribute('role', 'dialog');
  el.innerHTML = `
    ${hinweis ? `<p class="${POPOVER_CLASS}__hinweis">${escapeHtml(hinweis)}</p>` : ''}
    ${optionen.map(o => `
      <label class="${POPOVER_CLASS}__option">
        <input type="checkbox" value="${escapeHtml(o)}"${auswahl.includes(o) ? ' checked' : ''}>
        <span>${escapeHtml(o)}</span>
      </label>`).join('')}`;
  document.body.appendChild(el);
  platziere(el, anker);

  const ac = new AbortController();
  offen = { el, anker, start: [...auswahl], onClose, ac };
  setTimeout(() => {
    document.addEventListener('pointerdown', (e) => {
      if (!el.contains(e.target) && !anker.contains(e.target)) schliesse();
    }, { signal: ac.signal, capture: true });
  }, 0);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') schliesse();
  }, { signal: ac.signal });
  window.addEventListener('scroll', (e) => {
    if (!el.contains(e.target)) schliesse();
  }, { signal: ac.signal, capture: true, passive: true });
  el.querySelector('input')?.focus();
}

export function schliesseMehrfachAuswahl() {
  schliesse();
}
