import { beforeEach, describe, expect, it } from 'vitest';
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
