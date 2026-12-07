// BreadcrumbSystem.js (ES6-Modul)
// Zentrale Breadcrumb-Navigation für das CRM.
// Module liefern die offizielle Kette ihrer Seite; liegt ein Klickpfad vor
// (breadcrumbTrail.js), wird die Seite an diesen Pfad gehängt.

import { getRouteConfig, leafInTitleRoot } from './breadcrumbRoutes.js';
import { entityIcon } from './icons/entityIcons.js';
import { icon } from '../core/icons/IconSystem.js';
import { shouldEnableSwitcher } from './breadcrumbSwitcher.js';
import { collapse, composeCrumbs, createLabelCache } from './breadcrumbTrail.js';
import { refreshDocumentTitle } from './documentTitle.js';
import { escapeHtml } from './format.js';
import { SwitcherPortal } from './switcherPortal.js';

const PLACEHOLDER = '...';

export class BreadcrumbSystem {
  constructor() {
    this._container = null;
    this._boundContainer = null;
    this._official = [];
    this._trail = [];
    this._editLeaf = null;
    this._expanded = false;
    this._labels = createLabelCache();
    this.currentBreadcrumbs = [];
    this.editButton = null;
    this.actionsHtml = '';
    this.navigationId = 0;
    this._switcherContext = null;
    this._leafInTitle = false;
    this._switcher = new SwitcherPortal({
      onSelect: (item) => this._labels.set(item.route, item.label)
    });
  }

  get container() {
    if (!this._container || !this._container.isConnected) {
      this._container = document.getElementById('breadcrumb-container');
    }
    return this._container;
  }

  get trail() {
    return this._trail;
  }

  getIconForUrl(url) {
    if (!url) return null;
    const segment = url.split(/[?#]/)[0].split('/').filter(Boolean)[0];
    if (!segment) return null;
    const entity = getRouteConfig(segment, window.currentUser?.rolle?.toLowerCase()).entity;
    return entity ? entityIcon(entity, { stroke: 1.5 }) : null;
  }

  init() {
    this._container = document.getElementById('breadcrumb-container');
    if (!this._container) console.warn('⚠️ BreadcrumbSystem: Container nicht gefunden');
  }

  // Offizielle Kette der Seite setzen.
  // editButton: { id, canEdit, actionsHtml } - optional
  // options.switcher: Context für den letzten Crumb, oder null zum Abschalten.
  // Ohne options.switcher bleibt der Context aus setFromRoute.
  // options.leafInTitle: Die Seite zeigt das Blatt selbst (Titel). Es bleibt in
  // currentBreadcrumbs (Klickpfad, Dokumenttitel), wird aber nicht gerendert.
  updateBreadcrumb(crumbs, editButton = null, options = {}) {
    if (!this.container) return;
    this._official = Array.isArray(crumbs) ? crumbs.map((crumb) => ({ ...crumb })) : [];
    this._editLeaf = null;
    this._leafInTitle = options.leafInTitle === true;
    this._setEditButton(editButton);
    if (Object.prototype.hasOwnProperty.call(options, 'switcher')) {
      this._switcherContext = options.switcher;
    }
    this.render();
  }

  // Vom Router: offizielle Kette aus der Route + Klickpfad aus history.state.
  setFromRoute(segment, id, options = {}) {
    if (!this.container) return;

    this.navigationId++;
    this._setEditButton(null);
    this._editLeaf = null;
    this._expanded = false;
    this._trail = Array.isArray(options.trail) ? options.trail : [];

    const rolle = options.rolle || window.currentUser?.rolle?.toLowerCase();
    const action = options.action || null;
    const config = getRouteConfig(segment, rolle);
    const url = `/${segment}`;
    const child = id ? config.children?.[id] : null;
    // Titel-Seite (Kampagne, Produktion): Blatt und Wechsler stehen im Seitentitel. Schon
    // beim Laden gilt das, sonst blitzen "..." und Switcher auf und verschwinden wieder.
    const titleRoot = (id && id !== 'new' && !action && !child) ? leafInTitleRoot(segment) : null;
    this._leafInTitle = Boolean(titleRoot);
    this._switcherContext = (!child && !titleRoot && shouldEnableSwitcher(segment, id, { action, isChild: Boolean(child) }))
      ? { segment, id }
      : null;

    if (titleRoot) {
      this._official = [
        { label: getRouteConfig(titleRoot, rolle).label, url: `/${titleRoot}`, clickable: true },
        { label: PLACEHOLDER, url: `${url}/${id}`, clickable: false },
      ];
    } else if (child) {
      const childUrl = `${url}/${id}`;
      this._official = [
        { label: config.label, url, clickable: true },
        { label: child.label, url: childUrl, clickable: Boolean(action) },
      ];
      if (action) {
        this._official.push({ label: action === 'new' ? 'Neu' : PLACEHOLDER, url: `${childUrl}/${action}`, clickable: false });
      }
    } else if (id) {
      const entityUrl = `${url}/${id}`;
      const leafUrl = action ? `${entityUrl}/${action}` : entityUrl;
      this._official = [{ label: config.label, url, clickable: true }];
      const entityLabel = this._labels.get(entityUrl);
      if (action && entityLabel) {
        this._official.push({ label: entityLabel, url: entityUrl, clickable: true });
      }
      this._official.push({ label: this._labels.get(leafUrl) || PLACEHOLDER, url: leafUrl, clickable: false });
    } else {
      this._official = [{ label: config.label, url, clickable: false }];
    }

    this.render();
  }

  // Blatt-Label der Seite setzen (Platzhalter ersetzen).
  updateDetailLabel(label, editButton = null, navId) {
    if (!this.container) return;
    if (navId !== undefined && navId !== this.navigationId) return;

    const leaf = this._official[this._official.length - 1];
    if (leaf && (this._official.length >= 2 || this._trail.length)) leaf.label = label;
    this._editLeaf = null;
    this._setEditButton(editButton);
    this.render();
  }

  // Bearbeiten-Ansicht: Auf einer Edit-Route wird das Blatt umbenannt, auf der
  // Detailseite (Inline-Edit) hängt ein Extra-Crumb dran — das Entitäts-Label
  // bleibt so für Pfad und Label-Cache erhalten.
  showEditLeaf(label = 'Bearbeiten') {
    if (!this.container) return;
    const leaf = this._official[this._official.length - 1];
    const onEditRoute = /\/edit$/.test(String(leaf?.url || '').split(/[?#]/)[0]);
    if (onEditRoute) {
      leaf.label = label;
      this._editLeaf = null;
    } else {
      this._editLeaf = { label, clickable: false };
    }
    this._setEditButton(null);
    this.render();
  }

  _setEditButton(editButton) {
    this.editButton = editButton;
    this.actionsHtml = editButton?.actionsHtml || '';
  }

  _composed() {
    const crumbs = composeCrumbs(this._trail, this._official).map((crumb) => (
      crumb.label === PLACEHOLDER && crumb.url
        ? { ...crumb, label: this._labels.get(crumb.url) || PLACEHOLDER }
        : crumb
    ));
    if (!this._editLeaf || !crumbs.length) return crumbs;
    const last = crumbs[crumbs.length - 1];
    return [...crumbs.slice(0, -1), { ...last, clickable: Boolean(last.url) }, this._editLeaf];
  }

  render() {
    this.closeSwitcher();
    const container = this.container;
    this.currentBreadcrumbs = this._composed();
    refreshDocumentTitle(undefined, this.currentBreadcrumbs);

    if (!container) return;
    if (!this.currentBreadcrumbs.length) {
      container.innerHTML = '';
      return;
    }

    this.currentBreadcrumbs.forEach((crumb) => this._labels.set(crumb.url, crumb.label));

    const hideLeaf = this._leafInTitle && !this._editLeaf && this.currentBreadcrumbs.length >= 2;
    const shown = hideLeaf ? this.currentBreadcrumbs.slice(0, -1) : this.currentBreadcrumbs;
    const total = this.currentBreadcrumbs.length;
    const { visible, hidden } = this._expanded
      ? { visible: shown, hidden: [] }
      : collapse(shown);
    const separator = `<span class="breadcrumb-separator">${icon('chevron-right', { className: 'icon-14' })}</span>`;

    const breadcrumbHtml = visible.map((crumb, index) => {
      if (crumb.collapsed) {
        const title = escapeHtml(hidden.map((c) => c.label).join(' › '));
        return `<button type="button" class="breadcrumb-item breadcrumb-link breadcrumb-collapsed" title="${title}">…</button>${separator}`;
      }

      const isFirst = index === 0;
      const isLast = index === visible.length - 1;
      const label = window.validatorSystem?.sanitizeHtml?.(crumb.label) || escapeHtml(crumb.label);
      const iconHtml = isFirst ? this.getIconForUrl(crumb.url) : null;
      const iconPrefix = iconHtml ? `<span class="breadcrumb-icon">${iconHtml}</span>` : '';

      if (isLast && hideLeaf) {
        return crumb.clickable && crumb.url
          ? `<a href="${escapeHtml(crumb.url)}" class="breadcrumb-item breadcrumb-link" data-route="${escapeHtml(crumb.url)}">${iconPrefix}${label}</a>`
          : `<span class="breadcrumb-item">${iconPrefix}${label}</span>`;
      }

      if (isLast && this._switcherContext && !this._editLeaf && total >= 2) {
        return `
          <button type="button" class="breadcrumb-item breadcrumb-current breadcrumb-switcher" aria-haspopup="listbox" aria-expanded="false">
            <span class="breadcrumb-switcher-label">${label}</span>
            <span class="breadcrumb-switcher-icon">${icon('switcher-chevrons', { className: 'icon-14' })}</span>
          </button>
        `;
      }

      if (isLast) {
        return `<span class="breadcrumb-item breadcrumb-current">${iconPrefix}${label}</span>`;
      }
      if (!crumb.clickable || !crumb.url) {
        return `<span class="breadcrumb-item">${iconPrefix}${label}</span>${separator}`;
      }
      return `<a href="${escapeHtml(crumb.url)}" class="breadcrumb-item breadcrumb-link" data-route="${escapeHtml(crumb.url)}">${iconPrefix}${label}</a>${separator}`;
    }).join('');

    const editButtonHtml = this.editButton?.canEdit
      ? `<button id="${escapeHtml(this.editButton.id)}" class="breadcrumb-edit-button">${icon('pencil-square')}<span>Bearbeiten</span></button>`
      : '';
    const trailingHtml = (editButtonHtml || this.actionsHtml)
      ? `<div class="breadcrumb-actions">${editButtonHtml}${this.actionsHtml}</div>`
      : '';

    container.innerHTML = `<nav class="breadcrumb" aria-label="Breadcrumb">${breadcrumbHtml}${trailingHtml}</nav>`;
    this._bindContainer(container);
  }

  // Ein Listener pro Container statt pro Render.
  _bindContainer(container) {
    if (this._boundContainer === container) return;
    this._boundContainer = container;
    container.addEventListener('click', (e) => this._onClick(e));
  }

  _onClick(e) {
    const target = e.target;
    if (!(target instanceof Element)) return;

    if (target.closest('.breadcrumb-collapsed')) {
      e.preventDefault();
      this._expanded = true;
      this.render();
      return;
    }

    const link = target.closest('.breadcrumb-link');
    if (link) {
      e.preventDefault();
      const route = link.getAttribute('data-route');
      if (route && window.navigateTo) window.navigateTo(route);
      return;
    }

    const switcher = target.closest('.breadcrumb-switcher');
    if (switcher) {
      e.preventDefault();
      e.stopPropagation();
      this.toggleSwitcher(switcher);
      return;
    }

    const editBtn = this.editButton && target.closest('.breadcrumb-edit-button');
    if (editBtn && editBtn.id === this.editButton.id) {
      e.preventDefault();
      window.dispatchEvent(new CustomEvent('breadcrumbEditClick', {
        detail: { buttonId: this.editButton.id }
      }));
    }
  }

  toggleSwitcher(trigger) {
    this._switcher.toggle(trigger, this._switcherContext);
  }

  openSwitcher(trigger) {
    this._switcher.open(trigger, this._switcherContext);
  }

  closeSwitcher() {
    this._switcher.close();
  }

}

export const breadcrumbSystem = new BreadcrumbSystem();
