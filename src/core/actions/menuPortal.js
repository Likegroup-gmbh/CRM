// menuPortal.js
// Hülle, Position und Animation der Portale aus ActionsDropdown (.actions-dropdown-portal).
// oeffneMenuPortal hängt eigenen, interaktiven Inhalt (Spalten-Menü) in dieselbe Hülle.
// Klick außerhalb, Escape, Scroll und Resize schließen bzw. setzen das Portal über die
// globalen Listener von ActionsDropdown. Der Auslöser eines eigenen Portals schaltet selbst
// um (offenesMenuPortal), ein Klick darauf zählt nicht als „außerhalb“.

import { closeMenu, discardMenu, playMenu } from '../animation/menu.js';

const PORTAL = '.actions-dropdown-portal';

export function offenesMenuPortal(toggle) {
  const portal = document.querySelector(`${PORTAL}:not([data-menu-state="closing"])`);
  return portal && portal._sourceToggle === toggle ? portal : null;
}

/** Klick auf den Auslöser eines offenen Portals: der Auslöser entscheidet selbst. */
export function istAusloeserOffenesPortal(target) {
  return [...document.querySelectorAll(PORTAL)].some(portal => (
    portal._eigenerAusloeser && portal._sourceToggle?.contains?.(target)
  ));
}

// Über den Event-Pfad statt e.target.closest: rendert das Menü im Klick neu (Liste ↔ Formular),
// hängt das Ziel beim globalen Listener schon nicht mehr im DOM und zählte sonst als „außerhalb“.
export function klickInMenu(e) {
  const pfad = e.composedPath?.() || [e.target];
  return pfad.some(el => el.classList?.contains('actions-dropdown-container') || el.classList?.contains('actions-dropdown-portal'));
}

/**
 * Anker für ein Menü, das aus einem Menüeintrag heraus öffnet (⋯ › Tabelle anpassen):
 * der Knopf des offenen Menüs, sonst das Element selbst.
 */
export function menuAnker(element) {
  const portal = element?.closest?.(PORTAL);
  if (portal?._sourceToggle?.isConnected) return portal._sourceToggle;
  const container = element?.closest?.('.actions-dropdown-container');
  return container?.querySelector('.actions-toggle') || element;
}

/** Solange ein Dialog aus dem Portal heraus offen ist (z. B. Löschen bestätigen), bleibt es stehen. */
export function haeltMenuPortal() {
  return Boolean(document.querySelector(`${PORTAL}[data-menu-haelt]`));
}

// Freigabe erst im nächsten Task: der Klick, der den Dialog schließt, läuft sonst
// nach dem Promise noch als „Klick außerhalb“ durch und schließt das Menü mit.
export async function mitGehaltenemPortal(portal, fn) {
  if (portal) portal.dataset.menuHaelt = '';
  try {
    return await fn();
  } finally {
    if (portal) setTimeout(() => { delete portal.dataset.menuHaelt; }, 0);
  }
}

export function schliesseAlleMenuPortale({ sofort = false } = {}) {
  document.querySelectorAll(PORTAL).forEach(portal => {
    if (sofort) discardMenu(portal);
    else closeMenu(portal);
  });
  document.querySelectorAll('.actions-toggle').forEach(toggle => {
    toggle.setAttribute('aria-expanded', 'false');
  });
}

/**
 * Eigenen Inhalt als Menü am Auslöser öffnen.
 * @param {object} opts
 * @param {HTMLElement} opts.toggle Auslöser, bekommt aria-expanded
 * @param {HTMLElement} opts.inhalt
 * @param {string} [opts.klasse] Zusatzklasse am Portal
 * @param {() => void} [opts.onClose] läuft, sobald das Portal entfernt ist
 * @returns {HTMLElement} das Portal
 */
export function oeffneMenuPortal({ toggle, inhalt, klasse = '', onClose }) {
  schliesseAlleMenuPortale({ sofort: true });
  const portal = document.createElement('div');
  portal.className = ['actions-dropdown-portal', klasse].filter(Boolean).join(' ');
  portal.setAttribute('role', 'dialog');
  portal._sourceToggle = toggle;
  portal._eigenerAusloeser = true;
  portal._restore = () => {
    delete portal._restore;
    portal.remove();
    toggle?.setAttribute('aria-expanded', 'false');
    onClose?.();
  };
  portal.appendChild(inhalt);
  document.body.appendChild(portal);
  positioniereAmAusloeser(portal);
  portal.dataset.menuState = 'open';
  playMenu(portal, true);
  toggle?.setAttribute('aria-expanded', 'true');
  return portal;
}

/** Nach einem Wechsel des Inhalts (Liste ↔ Formular) neu ausrichten. */
export function positioniereAmAusloeser(portal) {
  const toggle = portal?._sourceToggle;
  if (!toggle?.isConnected) return;
  positioniereMenuPortal(portal, toggle.getBoundingClientRect());
}

// Rechts am Button ausrichten, aber im Viewport halten. Die Aktions-Spalte
// im Kooperationen-Tab klebt am rechten Rand. Reicht die Hoehe nicht, wird
// das Menue zuerst enger gesetzt, damit Eintraege wie Loeschen sichtbar
// bleiben, und nur danach scrollbar.
export function positioniereMenuPortal(portal, anchorRect) {
  const margin = 8;
  const gap = 4;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const maxWidth = Math.max(160, viewportWidth - margin * 2);

  portal.style.maxWidth = `${maxWidth}px`;
  portal.style.right = 'auto';
  portal.style.bottom = 'auto';
  portal.style.maxHeight = 'none';
  portal.style.overflowY = 'visible';
  portal.classList.remove('is-compact', 'is-scrollable');

  const portalWidth = Math.min(portal.offsetWidth || portal.scrollWidth || 260, maxWidth);
  let left = anchorRect.right - portalWidth;
  left = Math.min(left, viewportWidth - portalWidth - margin);
  left = Math.max(margin, left);
  portal.style.left = `${left}px`;

  const measure = () => Math.max(portal.offsetHeight, portal.scrollHeight) || 300;
  let portalHeight = measure();
  const roomBelow = () => viewportHeight - anchorRect.bottom - gap;
  const roomAbove = () => anchorRect.top - gap;
  let openUp = roomBelow() < portalHeight && roomAbove() > roomBelow();
  let available = openUp
    ? Math.max(0, anchorRect.top - gap - margin)
    : Math.max(0, viewportHeight - (anchorRect.bottom + gap) - margin);

  if (portalHeight > available) {
    portal.classList.add('is-compact');
    portalHeight = measure();
    openUp = roomBelow() < portalHeight && roomAbove() > roomBelow();
    available = openUp
      ? Math.max(0, anchorRect.top - gap - margin)
      : Math.max(0, viewportHeight - (anchorRect.bottom + gap) - margin);
  }

  if (openUp) {
    const height = Math.min(portalHeight, available);
    portal.style.top = `${Math.max(margin, anchorRect.top - gap - height)}px`;
    portal.style.transformOrigin = 'bottom right';
  } else {
    portal.style.top = `${Math.max(margin, anchorRect.bottom + gap)}px`;
    portal.style.transformOrigin = 'top right';
  }

  if (portalHeight > available) {
    portal.style.maxHeight = `${available}px`;
    portal.style.overflowY = 'scroll';
    portal.classList.add('is-scrollable');
  } else {
    portal.style.maxHeight = '';
    portal.style.overflowY = '';
  }
}
