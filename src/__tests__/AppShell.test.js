import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { startAppServices } from '../core/appShell.js';
import { actionsDropdown } from '../core/ActionsDropdown.js';
import { splitButton } from '../core/components/SplitButton.js';
import { bulkActionSystem } from '../core/BulkActionSystem.js';
import { breadcrumbSystem } from '../core/BreadcrumbSystem.js';
import { submitGuard } from '../core/SubmitGuard.js';
import { permissionSystem } from '../core/PermissionSystem.js';
import { NavigationSystem } from '../modules/navigation/NavigationSystem.js';

// Globale Dienste der eingeloggten App. Beim Login per Formular gibt es keinen
// Reload, der Boot in main.js lief nie: ohne startAppServices() tut das
// User-Menü in der Sidebar nichts.

describe('startAppServices', () => {
  beforeEach(() => {
    document.body.innerHTML = '<nav id="main-nav"></nav><div id="sidebar-user"></div><div id="breadcrumb-container"></div>';
  });

  it('startet jeden Dienst genau einmal, auch bei mehreren Logins', () => {
    const spies = [actionsDropdown, splitButton, bulkActionSystem, breadcrumbSystem, submitGuard]
      .map((dienst) => vi.spyOn(dienst, 'init'));

    startAppServices();
    startAppServices();

    spies.forEach((spy) => expect(spy).toHaveBeenCalledTimes(1));
    spies.forEach((spy) => spy.mockRestore());
  });
});

describe('User-Menü nach frischem Login als Kunde', () => {
  let nav;

  beforeEach(() => {
    document.body.innerHTML = '<nav id="main-nav"></nav><div id="sidebar-user"></div>';
    window.currentUser = { name: 'Kai Kunde', email: 'kai@kunde.de', rolle: 'kunde', freigeschaltet: true };
    permissionSystem.setUserPermissions(window.currentUser);
    window.navigateTo = vi.fn();
    window.handleLogout = vi.fn();
    nav = new NavigationSystem();
  });

  afterEach(() => {
    nav.destroy();
    delete window.navigateTo;
    delete window.handleLogout;
    document.querySelectorAll('.actions-dropdown-portal').forEach((portal) => portal.remove());
  });

  it('öffnet sich und zeigt dem Kunden nur Profil und Abmelden', () => {
    startAppServices();
    nav.renderNavigation('/dashboard');

    document.querySelector('.sidebar-user-toggle').click();

    const portal = document.querySelector('.actions-dropdown-portal');
    expect(portal).not.toBeNull();
    const eintraege = [...portal.querySelectorAll('.action-item')].map((a) => a.textContent.trim());
    expect(eintraege).toEqual(['Mein Profil', 'Abmelden']);
  });

  it('meldet über das geöffnete Menü ab', () => {
    startAppServices();
    nav.renderNavigation('/dashboard');
    document.querySelector('.sidebar-user-toggle').click();

    const abmelden = [...document.querySelectorAll('.actions-dropdown-portal .action-item')]
      .find((a) => a.textContent.trim() === 'Abmelden');
    abmelden.click();

    expect(window.handleLogout).toHaveBeenCalledTimes(1);
  });
});
