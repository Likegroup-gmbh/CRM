import { beforeEach, describe, expect, it } from 'vitest';
import { renderMainPage } from '../modules/kampagne/KampagneDetailMainRenderer.js';

function seite(state = {}) {
  const host = document.createElement('div');
  host.innerHTML = renderMainPage({ mode: 'workflow', kampagneData: {}, activeWorkflow: 'casting', linienDetail: {}, ...state });
  return host.querySelector('.kampagne-detail-body');
}

describe('Zonen der Produktionsseite', () => {
  beforeEach(() => {
    window.isAdmin = () => true;
    window.isInternal = () => true;
    window.canEdit = () => true;
    window.canCreate = () => true;
    window.canFeature = () => true;
    window.canViewPage = () => true;
    window.permissionSystem = { can: () => true };
    window.currentUser = { permissions: {} };
  });

  it('stellt die Werkzeugleiste zwischen Tab-Leiste und Inhalt', () => {
    const kinder = [...seite().children].map(el => el.className.split(' ').at(-1));

    expect(kinder).toEqual(['page-header', 'kampagne-workflow-tabs', 'kampagne-werkzeugleiste', 'content-section']);
  });

  it('lässt Tab-Leiste und Titelzeile frei von Werkzeugen', () => {
    const body = seite();

    expect(body.querySelector('.kampagne-workflow-tabs [data-workflow-liste-slot]')).toBeNull();
    expect(body.querySelector('.page-header [data-chrome]')).toBeNull();
  });

  it('setzt Liste-Slots und Suche links, Aktionen rechts und kein ⋯ in die Werkzeugleiste', () => {
    const leiste = seite().querySelector('.kampagne-werkzeugleiste');
    const links = leiste.querySelector('.kampagne-werkzeugleiste__links');
    const rechts = leiste.querySelector('.kampagne-werkzeugleiste__rechts');

    expect(links.querySelector('[data-workflow-liste-slot][data-chrome="casting"]')).not.toBeNull();
    expect(links.querySelector('#kampagne-casting-view')).not.toBeNull();
    expect(links.querySelector('#kampagne-koop-search-input')).not.toBeNull();
    expect(rechts.querySelector('#kampagne-casting-tools')).not.toBeNull();
    expect(rechts.querySelector('#btn-new-kooperation')).not.toBeNull();
    expect(rechts.querySelector('[data-offene-platzhalter]')).not.toBeNull();
    expect(leiste.querySelector('.toolbar-menu')).toBeNull();
  });
});
