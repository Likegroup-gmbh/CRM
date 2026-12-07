// userMenu.js
// User-Menü unten in der Sidebar: Avatar + E-Mail als Trigger, darüber die
// sekundären Punkte. Öffnen, Positionieren (klappt am unteren Rand nach oben),
// Schliessen und Animation übernimmt das ActionsDropdown-Portal
// (.actions-toggle + .actions-dropdown). Hier liegen nur Markup und Klick-Ziele.

import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml } from '../../core/format.js';
import { AvatarBubbles } from '../../core/components/AvatarBubbles.js';
import { canViewNavItem } from './navigationRechte.js';

const isKunde = () => typeof window.isKunde === 'function' && window.isKunde();
const canViewAccounting = () => typeof window.canViewAccounting === 'function' && window.canViewAccounting();
// Der CPM-Rechner rechnet mit Preis und TKP und sucht in den Creatorn: nur wer Preise sehen darf.
const canSeePricing = () => typeof window.canSeePricing === 'function' && window.canSeePricing();

// Gruppen mit Titel bekommen eine Zwischenüberschrift, ohne Titel einen
// Trenner davor. Gruppen ohne sichtbare Punkte fallen weg.
export const USER_MENU_GROUPS = [
  {
    title: 'Konto',
    items: [
      { id: 'profile', label: 'Mein Profil', icon: 'user', route: '/profile', visible: () => true },
      { id: 'education', label: 'Education', icon: 'building-library', route: '/education', visible: () => !isKunde() }
    ]
  },
  {
    title: 'Werkzeuge',
    items: [
      { id: 'admin', label: 'Accounting', icon: 'shield', route: '/admin', visible: canViewAccounting },
      { id: 'cpm-rechner', label: 'CPM-Rechner', icon: 'currency-euro', command: 'cpm-rechner', visible: canSeePricing }
    ]
  },
  {
    title: 'Verwaltung',
    items: [
      { id: 'mitarbeiter', label: 'Mitarbeiter', icon: 'users', route: '/mitarbeiter' },
      { id: 'kunden-admin', label: 'Kunden', icon: 'user-circle', route: '/kunden-admin' }
    ]
  },
  {
    title: 'Feedback & Nutzung',
    items: [
      { id: 'feedback', label: 'Feedback', icon: 'chat-bubble', route: '/feedback' },
      { id: 'shares', label: 'Geteilte Listen', icon: 'shared-list', route: '/shares' },
      { id: 'ki-usage', label: 'KI-Nutzung', icon: 'document-currency', route: '/ki-usage' }
    ]
  },
  {
    title: null,
    items: [
      { id: 'logout', label: 'Abmelden', icon: 'arrow-left-on-rectangle', command: 'logout', visible: () => true }
    ]
  }
];

const isVisible = (item) => (item.visible ? item.visible() : canViewNavItem(item.id, 'main'));

/** Routen der sichtbaren Menüpunkte; markiert den Trigger als aktiv. */
export function visibleUserMenuRoutes() {
  return USER_MENU_GROUPS.flatMap((group) => group.items).filter((item) => item.route && isVisible(item)).map((item) => item.route);
}

function renderItem(item) {
  const target = item.route
    ? `href="${escapeHtml(item.route)}" data-route="${escapeHtml(item.route)}"`
    : `href="#" data-command="${escapeHtml(item.command)}"`;
  return `<a ${target} class="action-item" data-action="user-menu" role="menuitem">${icon(item.icon)}${escapeHtml(item.label)}</a>`;
}

function renderAvatar(user) {
  const imageUrl = user?.profile_image_url || user?.avatar_url || '';
  const safeUrl = imageUrl ? (window.validatorSystem?.sanitizeUrl?.(imageUrl) ?? imageUrl) : '';
  if (safeUrl) {
    return `<span class="avatar-bubble avatar-bubble--with-logo"><img src="${escapeHtml(safeUrl)}" alt="" class="avatar-bubble-logo" width="24" height="24" decoding="async"></span>`;
  }
  const initials = AvatarBubbles.getInitials(user?.name || user?.email || '', 'person');
  return `<span class="avatar-bubble">${escapeHtml(initials)}</span>`;
}

/** Trigger und Menü-Vorlage. Leer, solange kein User geladen ist. */
export function renderUserMenu(user = window.currentUser) {
  if (!user) return '';
  const label = user.email || user.name || 'Konto';
  const groups = USER_MENU_GROUPS
    .map((group) => ({ title: group.title, items: group.items.filter(isVisible) }))
    .filter((group) => group.items.length > 0)
    .map((group) => {
      const kopf = group.title
        ? `<div class="action-section-title">${escapeHtml(group.title)}</div>`
        : '<div class="action-separator"></div>';
      return kopf + group.items.map(renderItem).join('');
    });

  return `
    <div class="actions-dropdown-container sidebar-user-menu">
      <button type="button" class="actions-toggle nav-link sidebar-user-toggle" aria-expanded="false" aria-haspopup="true" title="${escapeHtml(label)}">
        <span class="nav-icon sidebar-user-avatar">${renderAvatar(user)}</span>
        <span class="nav-label">${escapeHtml(label)}</span>
        <span class="sidebar-user-chevron">${icon('switcher-chevrons')}</span>
      </button>
      <div class="actions-dropdown" role="menu">
        ${groups.join('')}
      </div>
    </div>`;
}

/**
 * Klicks im geöffneten Portal. ActionsDropdown schliesst das Menü selbst
 * (data-action ist keine globale Aktion), hier nur das Ziel ausführen.
 * @param {{ onNavigate: (route: string) => void, commands: Record<string, () => void> }} opts
 * @returns {() => void} Cleanup
 */
export function bindUserMenu({ onNavigate, commands }) {
  const controller = new AbortController();
  document.addEventListener('click', (e) => {
    const item = e.target.closest?.('.actions-dropdown-portal .action-item[data-action="user-menu"]');
    if (!item) return;
    e.preventDefault();
    if (item.dataset.route) onNavigate(item.dataset.route);
    else commands[item.dataset.command]?.();
  }, { signal: controller.signal });
  return () => controller.abort();
}
