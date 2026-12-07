import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../core/App.js';
import { BreadcrumbSystem } from '../core/BreadcrumbSystem.js';

const CRUMBS = [
  { label: 'Kampagnen', url: '/kampagne', clickable: true },
  { label: 'Sommer', url: '/kampagne/k1', clickable: true },
  { label: 'Senf 2.0', url: '/produktion/p1', clickable: false }
];

function labels(container) {
  return [...container.querySelectorAll('.breadcrumb-item')].map((el) => el.textContent.trim());
}

describe('Breadcrumb endet vor dem Titel (leafInTitle)', () => {
  let container;
  let system;

  beforeEach(() => {
    App.reset();
    document.body.innerHTML = '<div id="breadcrumb-container"></div>';
    container = document.getElementById('breadcrumb-container');
    system = new BreadcrumbSystem();
    system.init();
  });

  it('blendet das Blatt aus, behält es aber für Trail und Dokumenttitel', () => {
    system.updateBreadcrumb(CRUMBS, null, { switcher: null, leafInTitle: true });

    expect(labels(container)).toEqual(['Kampagnen', 'Sommer']);
    expect(system.currentBreadcrumbs.at(-1).label).toBe('Senf 2.0');
    const letzter = container.querySelector('.breadcrumb-item:last-of-type');
    expect(letzter.getAttribute('data-route')).toBe('/kampagne/k1');
    expect(container.querySelector('.breadcrumb-switcher')).toBeNull();
  });

  it('zeigt die volle Kette ohne Option und nach setFromRoute', () => {
    system.updateBreadcrumb(CRUMBS);
    expect(labels(container)).toEqual(['Kampagnen', 'Sommer', 'Senf 2.0']);

    system.updateBreadcrumb(CRUMBS, null, { leafInTitle: true });
    system.setFromRoute('creator');
    expect(labels(container)).toEqual(['Creator']);
  });

  it('lässt einen einzelnen Crumb stehen', () => {
    system.updateBreadcrumb([CRUMBS[0]], null, { leafInTitle: true });
    expect(labels(container)).toEqual(['Kampagnen']);
  });

  it('zeigt beim Inline-Bearbeiten wieder die ganze Kette', () => {
    system.updateBreadcrumb(CRUMBS, null, { leafInTitle: true });
    system.showEditLeaf();
    expect(labels(container)).toEqual(['Kampagnen', 'Sommer', 'Senf 2.0', 'Bearbeiten']);
  });
});

describe('Breadcrumb beim Laden einer Titel-Seite', () => {
  let container;
  let system;

  beforeEach(() => {
    App.reset();
    window.currentUser = { id: 'a', rolle: 'admin' };
    document.body.innerHTML = '<div id="breadcrumb-container"></div>';
    container = document.getElementById('breadcrumb-container');
    system = new BreadcrumbSystem();
    system.init();
  });

  afterEach(() => {
    window.currentUser = null;
  });

  it.each([
    ['kampagne', 'k1'],
    ['produktion', 'p1']
  ])('zeigt auf /%s/:id weder Platzhalter noch Switcher', (segment, id) => {
    system.setFromRoute(segment, id);

    expect(labels(container)).toEqual(['Kampagnen']);
    expect(container.textContent).not.toContain('...');
    expect(container.querySelector('.breadcrumb-switcher')).toBeNull();
    expect(container.querySelector('.breadcrumb-link').getAttribute('data-route')).toBe('/kampagne');
  });

  it('übernimmt den Klickpfad schon beim Laden', () => {
    const trail = [
      { label: 'Kampagnen', url: '/kampagne' },
      { label: 'Sommer', url: '/kampagne/k1' }
    ];
    system.setFromRoute('produktion', 'p1', { trail });

    expect(labels(container)).toEqual(['Kampagnen', 'Sommer']);
    expect(system.currentBreadcrumbs.at(-1).url).toBe('/produktion/p1');
  });

  it('benennt die Wurzel für Kunden um', () => {
    window.currentUser = { id: 'k', rolle: 'kunde' };
    system.setFromRoute('kampagne', 'k1');
    expect(labels(container)).toEqual(['Meine Kampagnen']);
  });

  it('bleibt beim Seitenaufbau ohne Platzhalter-Sprung', () => {
    system.setFromRoute('kampagne', 'k1');
    const geladen = [
      { label: 'Kampagnen', url: '/kampagne', clickable: true },
      { label: 'ACME', url: '/kampagne?unternehmen=u1', clickable: true },
      { label: 'Sommer', url: '/kampagne/k1', clickable: false }
    ];
    system.updateBreadcrumb(geladen, null, { switcher: null, leafInTitle: true });

    expect(labels(container)).toEqual(['Kampagnen', 'ACME']);
    expect(container.querySelector('.breadcrumb-switcher')).toBeNull();
  });

  it('setzt einen Crumb im Skript- oder Katalog-Detail nicht zum Switcher', () => {
    system.setFromRoute('produktion', 'p1');
    system.updateBreadcrumb(CRUMBS);
    expect(labels(container)).toEqual(['Kampagnen', 'Sommer', 'Senf 2.0']);
    expect(container.querySelector('.breadcrumb-switcher')).toBeNull();
  });

  it('lässt Aktionen und Neu-Routen als volle Kette stehen', () => {
    system.setFromRoute('kampagne', 'k1', { action: 'edit' });
    expect(labels(container)).toEqual(['Kampagnen', '...']);
  });

  it('andere Seiten behalten Platzhalter und Switcher', () => {
    system.setFromRoute('unternehmen', 'u1');
    expect(labels(container).at(-1)).toContain('...');
    expect(container.querySelector('.breadcrumb-switcher')).not.toBeNull();
  });
});
