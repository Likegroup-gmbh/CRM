// liveMenuPortal.js
// Menues mit data-menu-live (Plus-Menue in den Toolbars) heben ihr echtes
// .actions-dropdown beim Oeffnen ins Portal, statt es zu klonen. Dadurch
// behalten die Eintraege ihre Listener und IDs, und Eingabefelder (TKP,
// Schalter) bleiben dieselben Elemente. Beim Schliessen kehrt das Element in
// seinen Container zurueck (menu.js ruft dafuer portal._restore()).

export function isLiveMenu(container) {
  return Boolean(container?.hasAttribute?.('data-menu-live'));
}

/**
 * @param {object} opts
 * @param {HTMLElement} opts.source das .actions-dropdown im Container
 * @param {HTMLElement} opts.toggle
 * @param {HTMLElement} opts.container
 * @param {() => void} opts.close schliesst das Menue nach Klick auf einen Eintrag
 * @returns {HTMLElement} das Portal (== source)
 */
export function mountLivePortal({ source, toggle, container, close }) {
  // Capture: der Eintrag laeuft danach normal weiter, auch wenn sein Handler
  // stopPropagation ruft. Submenue-Zeilen und Eingabezeilen schliessen nicht.
  const onItemClick = (e) => {
    const item = e.target.closest('.action-item');
    if (!item || item.closest('.action-submenu, .submenu')) return;
    close();
  };
  source.addEventListener('click', onItemClick, true);

  source.classList.remove('actions-dropdown');
  source.classList.add('actions-dropdown-portal');
  source._live = true;
  source._sourceToggle = toggle;
  source._sourceContainer = container;
  source._restore = () => {
    source.removeEventListener('click', onItemClick, true);
    source.classList.remove('actions-dropdown-portal');
    source.classList.add('actions-dropdown');
    source.removeAttribute('style');
    source.removeAttribute('data-menu');
    delete source.dataset.menuState;
    source.querySelectorAll('[data-menu-item]').forEach((row) => {
      row.removeAttribute('data-menu-item');
      row.style.removeProperty('opacity');
      row.style.removeProperty('transform');
      if (!row.getAttribute('style')) row.removeAttribute('style');
    });
    delete source._sourceToggle;
    delete source._sourceContainer;
    delete source._restore;
    container.appendChild(source);
  };

  document.body.appendChild(source);
  return source;
}
