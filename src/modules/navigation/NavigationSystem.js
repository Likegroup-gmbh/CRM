// NavigationSystem.js (ES6-Modul)
// Zentrale Navigation für das CRM

import { bindCollapsible, SIDEBAR_NARROW_QUERY } from '../../core/collapsiblePanel.js';
import { entityIcon } from '../../core/icons/entityIcons.js';
import { icon } from '../../core/icons/IconSystem.js';
import { startHoverPrefetch } from '../../core/budget/finanzbestandBoot.js';
import { NAV_SECTIONS, ADMIN_SECTIONS } from './navigationSections.js';
import { canViewNavItem } from './navigationRechte.js';
import { renderUserMenu, bindUserMenu, visibleUserMenuRoutes } from './userMenu.js';

export class NavigationSystem {
  constructor() {
    this.currentRoute = '/';
    this.navSections = NAV_SECTIONS;
    this.adminSections = ADMIN_SECTIONS;

    // 'main' | 'admin' — welcher Navigationsbereich gerade gerendert ist.
    this.area = 'main';
  }

  // Der Accounting-Bereich haengt am Pfad-Praefix, nicht an einem Nav-State —
  // so ueberlebt die Bereichswahl Reload und Browser-Zurueck.
  static areaForRoute(route) {
    return String(route || '').startsWith('/admin') ? 'admin' : 'main';
  }

  static isAccountingDashboard(route) {
    const path = String(route || '').split(/[?#]/)[0];
    return path === '/admin' || path === '/admin/'
      || path === '/admin/dashboard' || path === '/admin/stakeholder';
  }

  // Wird von der ModuleRegistry nach jeder Navigation aufgerufen: wechselt
  // bei Bedarf zwischen Haupt- und Admin-Navigation und markiert die Route.
  syncWithRoute(route) {
    const area = NavigationSystem.areaForRoute(route);
    if (area !== this.area) {
      // Rendert neu und setzt this.area; danach faellt die Markierung
      // der aktiven Route auf das frische DOM.
      this.renderNavigation(route);
    }
    // /admin, /admin/dashboard und /admin/stakeholder sind dasselbe Dashboard.
    const effective = area === 'admin' && NavigationSystem.isAccountingDashboard(route)
      ? '/admin'
      : route;
    this.updateActiveRoute(effective);
  }

  // Navigation rendern
  renderNavigation(route = window.location.pathname) {
    const navElement = document.getElementById('main-nav');
    if (!navElement) {
      console.error('Navigation-Element nicht gefunden');
      return;
    }

    this.area = NavigationSystem.areaForRoute(route);
    const sections = this.area === 'admin' ? this.adminSections : this.navSections;

    const canView = (id) => canViewNavItem(id, this.area);

    const renderNavItem = (item) => `
      <li class="nav-item">
        <a href="${item.url}" class="nav-link" data-route="${item.url}">
          <span class="nav-icon">${this.getIcon(item.icon)}</span>
          <span class="nav-label">${item.label}</span>
        </a>
      </li>
    `;

    const chevronSvg = `
      ${icon('chevron-down')}
    `;

    const renderNavSubgroup = (item, visibleChildren) => `
      <li class="nav-subgroup" data-subgroup="${item.id}">
        <div class="nav-subgroup-header">
          <a href="${item.url}" class="nav-link nav-subgroup-link" data-route="${item.url}">
            <span class="nav-icon">${this.getIcon(item.icon)}</span>
            <span class="nav-label">${item.label}</span>
          </a>
          <button type="button" class="nav-subgroup-toggle" aria-label="Untergruppe ${item.label} ein-/ausklappen">
            <span class="nav-subgroup-chevron">${chevronSvg}</span>
          </button>
        </div>
        <ul class="nav-subgroup-list">
          ${visibleChildren.map(renderNavItem).join('')}
        </ul>
      </li>
    `;

    const renderItemsHtml = (items) => items.map(item => {
      if (Array.isArray(item.children) && item.children.length > 0) {
        const visibleChildren = item.children.filter(ch => canView(ch.id));
        const headerVisible = item.url ? canView(item.id) : false;
        if (visibleChildren.length === 0 && !headerVisible) return '';
        return renderNavSubgroup(item, visibleChildren);
      }
      return renderNavItem(item);
    }).join('');

    const sectionsHtml = sections
      .map(section => {
        const visibleItems = section.items.filter(it => {
          if (Array.isArray(it.children) && it.children.length > 0) {
            const visibleChildren = it.children.filter(ch => canView(ch.id));
            const headerVisible = it.url ? canView(it.id) : false;
            return visibleChildren.length > 0 || headerVisible;
          }
          return canView(it.id);
        });
        if (visibleItems.length === 0) return '';
        
        // Dashboard und title-less Sections ohne Section-Title
        if (section.title === 'Dashboard' || section.title === null) {
          return `
            <ul class="nav-list nav-list-standalone">
              ${renderItemsHtml(visibleItems)}
            </ul>`;
        }
        
        return `
          <div class="nav-section" data-section="${section.title}">
            <div class="nav-section-title">
              <span class="nav-section-chevron">${chevronSvg}</span>
              ${section.title}
            </div>
            <ul class="nav-list">
              ${renderItemsHtml(visibleItems)}
            </ul>
          </div>`;
      }).join('');

    const navHtml = `
      <div class="nav-sections">
        ${sectionsHtml}
      </div>
    `;

    navElement.innerHTML = navHtml;
    this.bindNavigationEvents();
    this.renderUserMenu();
  }

  // User-Menü unten in der Sidebar (#sidebar-user). Neu rendern nach Login,
  // Rollenwechsel oder Profiländerung (Avatar, E-Mail, sichtbare Punkte).
  renderUserMenu() {
    const host = document.getElementById('sidebar-user');
    if (!host) return;
    host.innerHTML = renderUserMenu(window.currentUser);
    this._unbindUserMenu ??= bindUserMenu({
      onNavigate: (route) => this.navigateTo(route),
      commands: {
        'cpm-rechner': () => import('../creator/CpmRechner.js').then((m) => m.openCpmRechner()),
        logout: () => window.handleLogout?.()
      }
    });
    this._markUserMenuTrigger();
  }

  // Navigation-Events binden
  bindNavigationEvents() {
    const navLinks = document.querySelectorAll('.nav-link[data-route]');
    navLinks.forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const route = link.getAttribute('data-route');
        this.navigateTo(route);
      });

      // Dashboard/Datenqualitaet: Load schon beim Anvisieren starten.
      const vorladen = () => {
        // Schon auf dieser Seite: der Klick lädt nichts Neues.
        if (link.getAttribute('data-route') === location.pathname) return;
        const darf = !!(window.canViewAccounting?.() || window.isAdmin?.());
        startHoverPrefetch(window.supabase, link.getAttribute('data-route'), darf);
      };
      link.addEventListener('pointerenter', vorladen);
      link.addEventListener('pointerdown', vorladen);
    });

    // Section-Toggle Events
    const sectionTitles = document.querySelectorAll('.nav-section-title');
    sectionTitles.forEach(title => {
      title.addEventListener('click', () => {
        const section = title.closest('.nav-section');
        section.classList.toggle('collapsed');
      });
    });

    // Subgroup-Toggle Events (Chevron neben dem Sub-Gruppen-Link)
    const subgroupToggles = document.querySelectorAll('.nav-subgroup-toggle');
    subgroupToggles.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const subgroup = btn.closest('.nav-subgroup');
        if (subgroup) subgroup.classList.toggle('collapsed');
      });
    });
  }

  // Navigation zu Route
  navigateTo(route) {
    console.log(`🧭 Navigation zu: ${route}`);
    this.currentRoute = route;
    
    // Aktive Route markieren
    this.updateActiveRoute(route);
    
    // Route über ModuleRegistry verarbeiten
    if (window.navigateTo) {
      window.navigateTo(route);
    } else {
      // Fallback: Hash-basierte Navigation
      window.location.hash = route;
    }
  }

  // Aktive Route markieren
  updateActiveRoute(route) {
    const navLinks = document.querySelectorAll('.nav-link');
    
    navLinks.forEach(link => {
      const linkRoute = link.getAttribute('data-route');
      if (linkRoute === route) {
        link.classList.add('active');
      } else {
        link.classList.remove('active');
      }
    });

    this._activeRoute = route;
    this._markUserMenuTrigger();
  }

  // Trigger des User-Menüs leuchtet, wenn die Seite aus dem Menü stammt
  _markUserMenuTrigger() {
    document.querySelector('.sidebar-user-toggle')
      ?.classList.toggle('active', visibleUserMenuRoutes().includes(this._activeRoute));
  }

  // Icon basierend auf Icon-Name zurückgeben (über zentrales IconSystem)
  getIcon(iconName) {
    return entityIcon(iconName, { stroke: 1.5 });
  }


  // Initialisiere Navigation

  init() {
    console.log('🧭 NavigationSystem: Initialisiere Navigation');
    this._bindSidebarToggle();
    try {
      this.renderNavigation();
    } catch (err) {
      console.error('NavigationSystem: Fehler beim Rendern der Navigation', err);
    }
  }

  _bindSidebarToggle() {
    const appRoot = document.getElementById('app-root');
    const btn = document.getElementById('sidebar-toggle');
    if (!appRoot || !btn || btn._sidebarBound) return;
    btn._sidebarBound = true;
    this._sidebarCollapse = bindCollapsible({
      root: appRoot,
      toggleBtn: btn,
      collapsedClass: 'sidebar-collapsed',
      storageKey: 'sidebar-collapsed'
    });
    this._bindSidebarAutoCollapse('sidebar-collapsed');
  }

  // Schmaler Viewport (SIDEBAR_NARROW_QUERY): Die Sidebar klappt von alleine
  // zur Icon-Leiste ein, damit sie nicht über dem Inhalt liegt. Die
  // gespeicherte Nutzer-Präferenz wird dabei nicht angefasst; zurück auf
  // breitem Viewport gilt wieder sie (Default: ausgeklappt). Manuelles
  // Auf-/Zuklappen per Toggle bleibt jederzeit möglich. Die Klasse
  // sidebar-narrow steuert Overlay-Hintergrund und Content-Margin in layout.css.
  _bindSidebarAutoCollapse(storageKey) {
    if (!this._sidebarCollapse || this._sidebarAutoCollapseMq) return;
    if (typeof window.matchMedia !== 'function') return; // z. B. jsdom
    const mq = window.matchMedia(SIDEBAR_NARROW_QUERY);
    const sync = () => {
      const root = document.getElementById('app-root');
      root?.classList.toggle('sidebar-narrow', mq.matches);
      if (mq.matches) {
        this._sidebarCollapse.setCollapsed(true, { persist: false });
      } else {
        this._sidebarCollapse.setCollapsed(
          localStorage.getItem(storageKey) === 'true',
          { persist: false }
        );
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
    } else if (typeof mq.addListener === 'function') {
      mq.addListener(sync); // ältere Browser
    }
    this._sidebarAutoCollapseMq = mq;
    this._sidebarAutoCollapseSync = sync;
    sync();
  }

  // Cleanup
  destroy() {
    if (this._sidebarAutoCollapseMq && this._sidebarAutoCollapseSync) {
      if (typeof this._sidebarAutoCollapseMq.removeEventListener === 'function') {
        this._sidebarAutoCollapseMq.removeEventListener('change', this._sidebarAutoCollapseSync);
      } else if (typeof this._sidebarAutoCollapseMq.removeListener === 'function') {
        this._sidebarAutoCollapseMq.removeListener(this._sidebarAutoCollapseSync);
      }
      this._sidebarAutoCollapseMq = null;
      this._sidebarAutoCollapseSync = null;
    }
    this._sidebarCollapse?.destroy();
    this._sidebarCollapse = null;
    this._unbindUserMenu?.();
    this._unbindUserMenu = null;
    console.log('🗑️ NavigationSystem: Destroy aufgerufen');
  }
}

// Exportiere Instanz für globale Nutzung
export const navigationSystem = new NavigationSystem();
