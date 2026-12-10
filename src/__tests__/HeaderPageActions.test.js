import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearHeaderPageActions,
  headerPageActionsRoot,
  mountHeaderPageActions,
  setHeaderPageWorkflow
} from '../core/navigation/headerPageActions.js';
import { renderToolbarMenu } from '../core/components/ToolbarMenu.js';
import {
  renderKampagneHeaderActions,
  renderProduktionHeaderActions
} from '../modules/kampagne/kampagneHeaderActions.js';
import { renderWerkzeugAktionen } from '../modules/kampagne/kampagneWerkzeugleiste.js';

function block(html, klasse, tab) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return doc.querySelector(`.${klasse}[data-chrome="${tab}"]`);
}

const chrome = (html, tab) => block(html, 'kampagne-tab-chrome', tab);
const aktionen = (tab) => block(renderWerkzeugAktionen({}, []), 'kampagne-tab-aktionen', tab);

describe('Topbar-Slot der Seite', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div class="header-actions"><button id="chat-toggle"></button></div>';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('hängt die Aktionen hinter den Chat-Button und spiegelt den Tab', () => {
    mountHeaderPageActions('<button id="a">A</button>', { workflow: 'casting' });
    const root = headerPageActionsRoot();

    expect(root.previousElementSibling.id).toBe('chat-toggle');
    expect(root.querySelector('#a')).not.toBeNull();
    expect(root.dataset.workflow).toBe('casting');

    setHeaderPageWorkflow('konzepte');
    expect(root.dataset.workflow).toBe('konzepte');
    setHeaderPageWorkflow(null);
    expect(root.hasAttribute('data-workflow')).toBe(false);
  });

  it('nutzt den Slot wieder statt einen zweiten anzulegen', () => {
    mountHeaderPageActions('<span>eins</span>');
    mountHeaderPageActions('<span>zwei</span>');

    expect(document.querySelectorAll('.header-page-actions')).toHaveLength(1);
    expect(headerPageActionsRoot().textContent).toBe('zwei');
  });

  it('räumt beim Routenwechsel ab und läuft ohne Topbar ins Leere', () => {
    mountHeaderPageActions('<span>x</span>');
    clearHeaderPageActions();
    expect(headerPageActionsRoot()).toBeNull();

    document.body.innerHTML = '';
    expect(mountHeaderPageActions('<span>x</span>')).toBeNull();
    expect(() => setHeaderPageWorkflow('casting')).not.toThrow();
  });
});

describe('Aktionen von Kampagne und Produktion', () => {
  beforeEach(() => {
    window.canCreate = () => true;
    window.canEdit = () => true;
    window.canFeature = () => true;
    window.isInternal = () => true;
    window.isAdmin = () => true;
  });

  it('Kampagne: Bearbeiten sekundär vor Produktion anlegen', () => {
    const doc = new DOMParser().parseFromString(renderKampagneHeaderActions(), 'text/html');
    const buttons = [...doc.querySelectorAll('button')];

    expect(buttons.map(b => b.id)).toEqual(['btn-edit-kampagne', 'btn-new-produktion']);
    expect(buttons[0].classList.contains('mdc-btn--secondary')).toBe(true);
    expect(buttons[1].classList.contains('mdc-btn--secondary')).toBe(false);
  });

  it('Kooperationen: Primär in der Werkzeugleiste, Teilen als Ghost, Platzhalter im ⋯ der Topbar', () => {
    const block = chrome(renderProduktionHeaderActions({}), 'kooperationen');
    const menu = block.querySelector('.toolbar-menu');

    expect(aktionen('kooperationen').querySelector('#btn-new-kooperation')).not.toBeNull();
    expect(block.querySelector('#btn-new-kooperation')).toBeNull();
    expect(menu.querySelector('.actions-toggle use').getAttribute('href')).toBe('#crm-icon-ellipsis-horizontal');
    expect(menu.querySelector('#btn-new-platzhalter').textContent).toContain('Platzhalter anlegen');
    expect(block.querySelector('#btn-share-kampagne').classList.contains('mdc-btn--ghost')).toBe(true);
    expect(menu.querySelector('#btn-share-kampagne')).toBeNull();
    expect(menu.querySelector('#btn-column-visibility')).toBeNull();
    expect(block.querySelector('#btn-download-finale')).toBeNull();
  });

  it('lässt das Overflow ohne Einträge weg', () => {
    window.canCreate = () => false;
    window.isInternal = () => false;
    window.canFeature = () => false;
    const block = chrome(renderProduktionHeaderActions({}), 'kooperationen');

    expect(block.querySelector('.toolbar-menu:not(.toolbar-menu--produktion)')).toBeNull();
    expect(aktionen('kooperationen').querySelector('#btn-new-kooperation')).toBeNull();
  });

  it('gibt jedem Tab einen Topbar-Block, Menü-Slots in der Topbar, Aktions-Slots in der Werkzeugleiste', () => {
    const html = renderProduktionHeaderActions({});
    for (const tab of ['budget', 'briefing', 'skripte', 'vertraege', 'videos', 'auswertung']) {
      expect(chrome(html, tab), tab).not.toBeNull();
    }
    expect(chrome(html, 'casting').querySelector('#kampagne-casting-menu')).not.toBeNull();
    expect(chrome(html, 'konzepte').querySelector('#kampagne-konzept-menu')).not.toBeNull();
    expect(chrome(html, 'produkte').querySelector('#kampagne-produkte-menu')).not.toBeNull();
    expect(html).not.toContain('-tools');
    expect(aktionen('casting').querySelector('#kampagne-casting-tools')).not.toBeNull();
    expect(aktionen('konzepte').querySelector('#kampagne-konzept-tools')).not.toBeNull();
    expect(aktionen('produkte').querySelector('#kampagne-produkte-tools')).not.toBeNull();
    expect(aktionen('personas').querySelector('#kampagne-personas-tools')).not.toBeNull();
  });

  it('Briefing: Kunde einladen in der Topbar, Briefing anlegen in der Werkzeugleiste', () => {
    const erstellt = (el) => [...el.querySelectorAll('[data-create-action]')].map(b => b.dataset.createAction);

    expect(erstellt(chrome(renderProduktionHeaderActions({}), 'briefing'))).toEqual(['kundeEinladen']);
    expect(erstellt(aktionen('briefing'))).toEqual(['briefing']);
  });

  describe('Produktion im ⋯-Menü', () => {
    const produktion = { id: 'p1', name: 'Next Magenta', koopAnzahl: 0 };
    const titel = (menu) => [...menu.querySelectorAll('.action-section-title')].map(t => t.textContent);
    const eintraege = (menu) => [...menu.querySelectorAll('.action-item')].map(b => b.textContent.trim());

    afterEach(() => {
      clearHeaderPageActions();
    });

    it('Kooperationen: erst die Einträge des Tabs, dann „Produktion“ mit Name, Budget und Löschen', () => {
      const block = chrome(renderProduktionHeaderActions({ produktion }), 'kooperationen');
      const menu = block.querySelector('.toolbar-menu:not(.toolbar-menu--produktion)');

      expect(titel(menu)).toEqual(['Kooperationen', 'Produktion']);
      expect(eintraege(menu)).toEqual([
        'Platzhalter anlegen',
        'Name bearbeiten', 'Produktionsbudget anpassen', 'Löschen'
      ]);
      expect(menu.querySelector('[data-action="produktion-name"]').dataset.id).toBe('p1');
      expect(menu.querySelector('[data-produktion-loeschen="p1"]').classList.contains('action-danger')).toBe(true);
    });

    it('das ⋯ steht in jedem Block als Letztes, ganz rechts', () => {
      const html = renderProduktionHeaderActions({ produktion });
      for (const tab of ['kooperationen', 'briefing', 'skripte', 'vertraege', 'auswertung']) {
        expect(chrome(html, tab).lastElementChild.classList.contains('toolbar-menu'), tab).toBe(true);
      }
    });

    it('Tabs ohne eigenes Menü bekommen ein ⋯ nur mit „Produktion“', () => {
      const html = renderProduktionHeaderActions({ produktion });
      for (const tab of ['briefing', 'vertraege', 'produkte', 'personas', 'budget', 'videos']) {
        const menu = chrome(html, tab).querySelector('.toolbar-menu--produktion');
        expect(titel(menu), tab).toEqual(['Produktion']);
        expect(eintraege(menu), tab).toEqual(['Name bearbeiten', 'Produktionsbudget anpassen', 'Löschen']);
      }
    });

    it('Löschen fehlt, solange Kooperationen an der Produktion hängen', () => {
      const block = chrome(renderProduktionHeaderActions({ produktion: { ...produktion, koopAnzahl: 3 } }), 'briefing');

      expect(eintraege(block.querySelector('.toolbar-menu'))).toEqual(['Name bearbeiten', 'Produktionsbudget anpassen']);
    });

    it('Menüs von Kunden und Finanzen-Sicht bekommen keinen Produktions-Abschnitt', () => {
      window.isInternal = () => false;
      window.isAdmin = () => false;
      const html = renderProduktionHeaderActions({ produktion });

      expect(html).not.toContain('produktion-name');
      expect(html).not.toContain('toolbar-menu--produktion');
    });

    it('später gerenderte Tab-Menüs übernehmen den Abschnitt, Menüs ohne Sektion nicht', () => {
      mountHeaderPageActions(renderProduktionHeaderActions({ produktion }));
      const spaeter = renderToolbarMenu({ itemsHtml: '<button class="action-item">Eins</button>', sektion: 'Casting' });
      const fremd = renderToolbarMenu({ itemsHtml: '<button class="action-item">Eins</button>' });

      expect(spaeter).toContain('Produktionsbudget anpassen');
      expect(fremd).not.toContain('Produktionsbudget anpassen');

      clearHeaderPageActions();
      expect(renderToolbarMenu({ itemsHtml: '<button class="action-item">Eins</button>', sektion: 'Casting' }))
        .not.toContain('Produktionsbudget anpassen');
    });
  });

  it('Auswertung: Freigabe und Teilen gesperrt, CSV im ⋯ der Topbar (PDF sitzt neben den Filtern)', () => {
    const block = chrome(renderProduktionHeaderActions({}), 'auswertung');
    const items = [...block.querySelectorAll('.actions-dropdown .action-item')].map(b => b.textContent.trim());
    const teilen = block.querySelector('.mdc-btn--ghost');

    expect(block.textContent).not.toContain('Für Kunden freigeben');
    expect(aktionen('auswertung').querySelector('button[disabled]').textContent).toContain('Für Kunden freigeben');
    expect(teilen.textContent.trim()).toBe('Teilen');
    expect(teilen.disabled).toBe(true);
    expect(items).toEqual(['CSV']);
  });
});
