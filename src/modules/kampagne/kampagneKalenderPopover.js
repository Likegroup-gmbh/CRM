// kampagneKalenderPopover.js
// Popover der Kalender-Leiste (Produktionen, PDF-Export; Paper „Kampagne · 00 Übersicht · Kalender · … offen“):
// hängt am Pane 4 px unter seinem Knopf, links- oder rechtsbündig mit ihm, und scrollt mit. Der Knopf trägt
// aria-expanded, der Fokus springt ins Popover und mit Escape zurück. Klick daneben schließt es, ein Klick
// ins Menü eines Auswahlfelds (Portal an document.body) nicht. Optik in kampagne-kalender-popover.css.

const ABSTAND = 4;
const PORTAL = '.table-select__portal';

function platziere(el, pane, knopf, ausrichtung) {
  const p = pane.getBoundingClientRect();
  const k = knopf.getBoundingClientRect();
  el.style.top = `${Math.round(k.bottom - p.top + pane.scrollTop + ABSTAND)}px`;
  if (ausrichtung === 'rechts') el.style.right = `${Math.round(p.right - k.right)}px`;
  else el.style.left = `${Math.round(k.left - p.left + pane.scrollLeft)}px`;
}

/**
 * `entferne` nimmt das Popover aus dem DOM, z. B. erst nach einer Ausblende-Animation.
 * @param {{ pane: HTMLElement, knopf: HTMLElement, klasse: string, titelId: string, html: string,
 *   ausrichtung?: 'links'|'rechts', onZu?: () => void, entferne?: (el: HTMLElement) => void }} opts
 * @returns {{ el: HTMLElement, schliesse: (opts?: { fokus?: boolean }) => void }}
 */
export function oeffneLeistenPopover({ pane, knopf, klasse, titelId, html, ausrichtung = 'links', onZu, entferne = (el) => el.remove() }) {
  const el = document.createElement('div');
  el.className = `kk-popover ${klasse}`;
  el.id = `${titelId}-dialog`;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-labelledby', titelId);
  el.innerHTML = html;
  pane.appendChild(el);
  platziere(el, pane, knopf, ausrichtung);
  knopf.setAttribute('aria-controls', el.id);
  knopf.setAttribute('aria-expanded', 'true');

  const ac = new AbortController();
  const schliesse = ({ fokus = false } = {}) => {
    if (ac.signal.aborted) return;
    ac.abort();
    entferne(el);
    knopf.setAttribute('aria-expanded', 'false');
    knopf.removeAttribute('aria-controls');
    if (fokus) knopf.focus();
    onZu?.();
  };
  document.addEventListener('pointerdown', (e) => {
    if (el.contains(e.target) || knopf.contains(e.target) || e.target.closest?.(PORTAL)) return;
    schliesse();
  }, { signal: ac.signal, capture: true });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    // Erst schließt Escape ein offenes Menü (TableSelect) oder Datumspanel im Popover, dann das Popover
    if (document.querySelector(PORTAL) || el.querySelector('.custom-date-picker.is-open')) return;
    e.stopPropagation();
    schliesse({ fokus: true });
  }, { signal: ac.signal, capture: true });

  el.querySelector('input, button')?.focus({ preventScroll: true });
  return { el, schliesse };
}
