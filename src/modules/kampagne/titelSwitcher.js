// titelSwitcher.js
// Großer Seitentitel (Kampagne bzw. Produktion) als Wechsler. Der Breadcrumb
// endet auf diesen Seiten eine Ebene davor (leafInTitle), der Name steht nur hier.

import { canViewSwitcher, getSwitcherConfig } from '../../core/breadcrumbSwitcher.js';
import { SwitcherPortal } from '../../core/switcherPortal.js';
import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml } from '../../core/format.js';

function sanitize(label) {
  return window.validatorSystem?.sanitizeHtml?.(String(label ?? '')) || escapeHtml(label);
}

/** Wechsler-Kontext der Seite: Geschwister-Produktionen bzw. Kampagnen. */
export function titelKontext({ mode, produktionId = null, kampagneId = null }) {
  if (mode === 'workflow') return produktionId ? { segment: 'produktion', id: produktionId, kampagneId } : null;
  return kampagneId ? { segment: 'kampagne', id: kampagneId } : null;
}

export function titelSwitcherErlaubt(context) {
  const config = context ? getSwitcherConfig(context.segment) : null;
  if (!config || !context.id) return false;
  const permKey = typeof config.permKey === 'function' ? config.permKey(context) : config.permKey;
  return canViewSwitcher(permKey);
}

/** Titel als Switcher-Button, ohne Recht als schlichtes h2. */
export function renderTitelSwitcher({ label, context }) {
  const text = sanitize(label);
  if (!titelSwitcherErlaubt(context)) {
    return `<h2 class="page-header-title">${text}</h2>`;
  }
  return `
    <button type="button" class="page-header-title page-header-switcher" data-titel-switcher
      aria-haspopup="listbox" aria-expanded="false" title="Wechseln">
      <span class="page-header-switcher-label">${text}</span>
      <span class="page-header-switcher-icon">${icon('switcher-chevrons', { className: 'icon-16' })}</span>
    </button>`;
}

/** Klick auf den Titel öffnet den Wechsler. getContext liest den aktuellen Stand der Seite. */
export function bindTitelSwitcher(getContext, signal) {
  const portal = new SwitcherPortal();
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest?.('[data-titel-switcher]');
    if (!trigger) return;
    e.preventDefault();
    portal.toggle(trigger, getContext());
  }, { signal });
  signal?.addEventListener('abort', () => portal.close(), { once: true });
}
