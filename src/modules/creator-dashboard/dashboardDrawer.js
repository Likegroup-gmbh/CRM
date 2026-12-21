// dashboardDrawer.js
// Drawer rechts im Dashboard (Paper: Konzept einreichen, Insights bearbeiten; 520 px):
// Kopf mit Titel und ×, Inhalt, Fuß. Escape, Overlay und × schließen.

import { escapeHtml } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';

/** sub ist HTML (Tags, Datum), der Titel wird escaped. */
export function drawerHtml({ titel, sub, inhalt, fuss }) {
  return `
    <div class="cdash-drawer__overlay" data-schliessen></div>
    <aside class="cdash-drawer__panel" role="dialog" aria-modal="true" aria-labelledby="cdash-drawer-titel" tabindex="-1">
      <header class="cdash-drawer__kopf">
        <div class="cdash-drawer__kopftext">
          <h2 class="cdash-drawer__titel" id="cdash-drawer-titel">${escapeHtml(titel)}</h2>
          ${sub ? `<p class="cdash-drawer__sub">${sub}</p>` : ''}
        </div>
        <button type="button" class="cdash-drawer__zu" data-schliessen aria-label="Schließen">${icon('x-mark', { size: 16 })}</button>
      </header>
      <div class="cdash-drawer__inhalt">${inhalt}</div>
      <footer class="cdash-drawer__fuss">${fuss}</footer>
    </aside>`;
}

/** @returns {{ el: HTMLElement, schliessen: () => void }} */
export function oeffneDrawer(html) {
  const el = document.createElement('div');
  el.className = 'cdash-drawer';
  el.innerHTML = html;
  document.body.appendChild(el);
  document.body.classList.add('cdash-drawer-offen');
  const taste = (e) => { if (e.key === 'Escape') schliessen(); };
  function schliessen() {
    document.removeEventListener('keydown', taste);
    document.body.classList.remove('cdash-drawer-offen');
    el.remove();
  }
  document.addEventListener('keydown', taste);
  el.querySelectorAll('[data-schliessen]').forEach((b) => b.addEventListener('click', schliessen));
  return { el, schliessen };
}
