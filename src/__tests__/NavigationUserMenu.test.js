import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NavigationSystem } from '../modules/navigation/NavigationSystem.js';

// User-Menü unten in der Sidebar: Avatar + E-Mail als Trigger, darüber die
// sekundären Punkte, die früher rechts oben und im Sidebar-Footer lagen.

function labels() {
  return [...document.querySelectorAll('#sidebar-user .action-item')].map((a) => a.textContent.trim());
}

function klickeImPortal(label) {
  const vorlage = document.querySelector('#sidebar-user .actions-dropdown');
  const portal = vorlage.cloneNode(true);
  portal.className = 'actions-dropdown-portal';
  document.body.appendChild(portal);
  const item = [...portal.querySelectorAll('.action-item')].find((a) => a.textContent.trim() === label);
  item.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('NavigationSystem User-Menü', () => {
  let nav;

  beforeEach(() => {
    document.body.innerHTML = '<nav id="main-nav"></nav><div id="sidebar-user"></div>';
    window.currentUser = { name: 'Ada Lovelace', email: 'ada@likebase.de', permissions: {} };
    window.canViewPage = () => undefined;
    window.canCreateProject = () => false;
    window.isInternal = () => true;
    window.isAdmin = () => true;
    window.isKunde = () => false;
    window.canViewAccounting = () => true;
    window.canSeePricing = () => true;
    window.navigateTo = vi.fn();
    window.handleLogout = vi.fn();
    nav = new NavigationSystem();
  });

  afterEach(() => {
    nav.destroy();
    delete window.navigateTo;
    delete window.handleLogout;
  });

  it('zeigt E-Mail, Initiale und Chevron im Trigger', () => {
    nav.renderNavigation('/dashboard');
    const toggle = document.querySelector('#sidebar-user .sidebar-user-toggle');
    expect(toggle.classList.contains('actions-toggle')).toBe(true);
    expect(toggle.querySelector('.nav-label').textContent).toBe('ada@likebase.de');
    expect(toggle.querySelector('.avatar-bubble').textContent).toBe('A');
    expect(toggle.querySelector('.sidebar-user-chevron svg')).not.toBeNull();
  });

  it('nimmt das Profilbild statt der Initiale', () => {
    window.currentUser.profile_image_url = 'https://cdn.example.com/ada.webp';
    nav.renderNavigation('/dashboard');
    const img = document.querySelector('#sidebar-user .avatar-bubble img');
    expect(img.getAttribute('src')).toBe('https://cdn.example.com/ada.webp');
  });

  it('fuehrt fuer Admins alle sekundaeren Punkte unter Zwischenueberschriften, Abmelden hinter einem Trenner', () => {
    nav.renderNavigation('/dashboard');
    expect(labels()).toEqual([
      'Mein Profil', 'Education',
      'Accounting', 'CPM-Rechner',
      'Mitarbeiter', 'Kunden',
      'Feedback', 'Geteilte Listen', 'KI-Nutzung',
      'Abmelden'
    ]);
    const titel = [...document.querySelectorAll('#sidebar-user .action-section-title')].map((t) => t.textContent);
    expect(titel).toEqual(['Konto', 'Werkzeuge', 'Verwaltung', 'Feedback & Nutzung']);
    const trenner = document.querySelectorAll('#sidebar-user .action-separator');
    expect(trenner).toHaveLength(1);
    expect(trenner[0].nextElementSibling.textContent.trim()).toBe('Abmelden');
    expect(document.querySelectorAll('#sidebar-user .action-item svg')).toHaveLength(10);
  });

  it('zeigt Kunden nur Profil und Abmelden, ohne den CPM-Rechner (Preise, Creator-Suche)', () => {
    window.isAdmin = () => false;
    window.isInternal = () => false;
    window.isKunde = () => true;
    window.canViewAccounting = () => false;
    window.canSeePricing = () => false;
    nav.renderNavigation('/dashboard');
    expect(labels()).toEqual(['Mein Profil', 'Abmelden']);
    const titel = [...document.querySelectorAll('#sidebar-user .action-section-title')].map((t) => t.textContent);
    expect(titel).toEqual(['Konto']);
  });

  it('zeigt Investoren Accounting ohne Verwaltung, Listen und KI', () => {
    window.isAdmin = () => false;
    window.isInternal = () => false;
    window.currentUser.permissions = { feedback: { can_view: true } };
    nav.renderNavigation('/dashboard');
    expect(labels()).toEqual(['Mein Profil', 'Education', 'Accounting', 'CPM-Rechner', 'Feedback', 'Abmelden']);
  });

  it('bleibt im Accounting-Bereich erhalten, ohne die Accounting-Nav zu fuellen', () => {
    nav.renderNavigation('/admin');
    expect(labels()).toContain('Mitarbeiter');
    expect(document.getElementById('main-nav').innerHTML).not.toContain('Mitarbeiter');
  });

  it('navigiert ueber das Portal und meldet ab', () => {
    nav.renderNavigation('/dashboard');
    klickeImPortal('Feedback');
    expect(window.navigateTo).toHaveBeenCalledWith('/feedback');

    klickeImPortal('Abmelden');
    expect(window.handleLogout).toHaveBeenCalledTimes(1);
  });

  it('markiert den Trigger auf Seiten aus dem Menue', () => {
    nav.renderNavigation('/dashboard');
    const toggle = () => document.querySelector('.sidebar-user-toggle');
    nav.syncWithRoute('/mitarbeiter');
    expect(toggle().classList.contains('active')).toBe(true);

    nav.syncWithRoute('/kampagne');
    expect(toggle().classList.contains('active')).toBe(false);

    nav.syncWithRoute('/profile');
    nav.renderUserMenu();
    expect(toggle().classList.contains('active')).toBe(true);
  });

  it('rendert ohne geladenen User nichts', () => {
    window.currentUser = null;
    nav.renderNavigation('/dashboard');
    expect(document.getElementById('sidebar-user').innerHTML).toBe('');
  });
});
