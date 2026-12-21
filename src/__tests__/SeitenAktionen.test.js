// SeitenAktionen.test.js
// Teilen (Ghost), Kunde einladen (Secondary) und Anlegen (Main) als Buttons mit Icon, Seite für Seite:
// Topbar (Zone 1) und Werkzeugleiste (Zone 4) der Produktion. Nichts davon steht noch im ⋯.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderSeitenButton } from '../core/components/SeitenButton.js';
import { renderCastingActions, renderCastingMenu, renderCastingViewTools } from '../modules/creator-auswahl/castingTableRender.js';
import { renderKonzeptMenu } from '../modules/strategie/strategieToolbarActions.js';
import { renderProduktionHeaderActions } from '../modules/kampagne/kampagneHeaderActions.js';
import { renderMainPage } from '../modules/kampagne/KampagneDetailMainRenderer.js';
import { renderWerkzeugAktionen } from '../modules/kampagne/kampagneWerkzeugleiste.js';
import { renderViewGeruest } from '../modules/kampagne/workflowChromeGeruest.js';
import { produktListAktionen } from '../modules/produkt/produktListAktionen.js';
import { personaListAktionen } from '../modules/persona/personaListAktionen.js';

vi.mock('../modules/einladung/EinreichungInbox.js', () => ({
  istStaff: () => true,
  mountEinreichungInbox: vi.fn(async () => {})
}));

const { mountProduktEinladung } = await import('../modules/einladung/produktEinreichungen.js');

const parse = (html) => {
  const host = document.createElement('div');
  host.innerHTML = html;
  return host;
};
const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
const iconVon = (el) => el.querySelector('use')?.getAttribute('href');
const chrome = (html, tab) => parse(html).querySelector(`.kampagne-tab-chrome[data-chrome="${tab}"]`);

function alleRechte() {
  window.isAdmin = () => true;
  window.isInternal = () => true;
  window.canEdit = () => true;
  window.canCreate = () => true;
  window.canFeature = () => true;
  window.canViewPage = () => true;
  window.permissionSystem = { can: () => true };
  window.currentUser = { permissions: { produkt: { can_edit: true }, persona: { can_edit: true } } };
}

describe('renderSeitenButton', () => {
  it('rendert Icon links, Text rechts und die Variante als Klasse', () => {
    const ghost = parse(renderSeitenButton({ icon: 'teilen', label: 'Teilen', id: 'x' })).firstElementChild;
    const main = parse(renderSeitenButton({ icon: 'hinzufuegen', label: 'Anlegen', variant: 'main' })).firstElementChild;
    const secondary = parse(renderSeitenButton({ icon: 'kunde-einladen', label: 'Einladen', variant: 'secondary' })).firstElementChild;

    expect(ghost.className).toBe('mdc-btn mdc-btn--ghost');
    expect(ghost.id).toBe('x');
    expect(ghost.firstElementChild.tagName.toLowerCase()).toBe('svg');
    expect(iconVon(ghost)).toBe('#crm-icon-teilen');
    expect(main.className).toBe('mdc-btn');
    expect(secondary.className).toBe('mdc-btn mdc-btn--secondary');
  });

  it('sperrt mit Hinweis, setzt Attribute und escaped Text', () => {
    const el = parse(renderSeitenButton({
      icon: 'teilen', label: '<b>Teilen</b>', disabled: true, title: 'Folgt "bald"', attrs: { 'data-x': '' }
    })).firstElementChild;

    expect(el.disabled).toBe(true);
    expect(el.getAttribute('aria-disabled')).toBe('true');
    expect(el.title).toBe('Folgt "bald"');
    expect(el.hasAttribute('data-x')).toBe(true);
    expect(el.textContent).toBe('<b>Teilen</b>');
  });
});

describe('Zone 1: Teilen und Kunde einladen als Buttons vor dem ⋯', () => {
  beforeEach(alleRechte);

  it('Kooperationen, Skripte und Auswertung: Teilen als Ghost mit Icon', () => {
    const html = renderProduktionHeaderActions({ kampagneId: 'k1', produktion: { id: 'p1', name: 'P', koopAnzahl: 0 } });

    for (const [tab, selektor] of [['kooperationen', '#btn-share-kampagne'], ['skripte', '[data-share-open][data-entity-type="skript_paket"]'], ['auswertung', '.mdc-btn--ghost']]) {
      const knopf = chrome(html, tab).querySelector(selektor);
      expect(knopf.classList.contains('mdc-btn--ghost'), tab).toBe(true);
      expect(text(knopf), tab).toBe('Teilen');
      expect(iconVon(knopf), tab).toBe('#crm-icon-teilen');
      expect(chrome(html, tab).querySelector(`.toolbar-menu ${selektor}`), tab).toBeNull();
    }
  });

  it('Briefing: Teilen-Slot, Kunde einladen als Secondary mit Icon, dann ⋯-Slot und Ausweichmenü', () => {
    const block = chrome(renderProduktionHeaderActions({ produktion: { id: 'p1', name: 'P', koopAnzahl: 0 } }), 'briefing');
    const knopf = block.querySelector('[data-create-action="kundeEinladen"]');

    expect(knopf.classList.contains('mdc-btn--secondary')).toBe(true);
    expect(iconVon(knopf)).toBe('#crm-icon-kunde-einladen');
    expect(block.firstElementChild.id).toBe('kampagne-briefing-teilen');
    expect(knopf.previousElementSibling).toBe(block.firstElementChild);
    expect(knopf.nextElementSibling.id).toBe('kampagne-briefing-menu');
    expect(block.lastElementChild.classList.contains('toolbar-menu--produktion')).toBe(true);
  });

  it('Teilen steht ohne Berechtigung nicht da', () => {
    window.isInternal = () => false;
    window.isAdmin = () => false;
    const html = renderProduktionHeaderActions({});

    expect(chrome(html, 'kooperationen').querySelector('#btn-share-kampagne')).toBeNull();
    expect(chrome(html, 'skripte').querySelector('[data-skripte-teilen]')).toBeNull();
  });
});

describe('Zone 1 und 4: Casting und Konzepte im Produktionsflow', () => {
  beforeEach(alleRechte);

  const casting = { canCreate: true, imFlow: true, liste: {} };
  const konzept = { canEdit: true, canCreate: true, imFlow: true, strategie: {} };

  it('Casting: Spalten und Kategorien als Ghost links, Teilen, Spalten und Kategorien nicht mehr im ⋯', () => {
    const view = parse(renderCastingViewTools(casting));
    const menu = parse(renderCastingMenu(casting));

    expect(text(view.querySelector('#btn-sourcing-tabelle-anpassen'))).toBe('Spalten');
    expect(iconVon(view.querySelector('#btn-sourcing-tabelle-anpassen'))).toBe('#crm-icon-spalten');
    expect(text(view.querySelector('#btn-sourcing-kategorien'))).toBe('Kategorien');
    expect(iconVon(view.querySelector('#btn-sourcing-kategorien'))).toBe('#crm-icon-kategorien');
    expect([...view.querySelectorAll('.mdc-btn--ghost')].map(text)).toEqual(['Spalten', 'Kategorien']);
    expect(menu.querySelector('#btn-share-sourcing')).toBeNull();
    expect(menu.querySelector('#btn-sourcing-tabelle-anpassen')).toBeNull();
    expect(menu.querySelector('#btn-sourcing-kategorien')).toBeNull();
  });

  it('Casting auf der eigenen Seite: Teilen, Kategorien und Tabelle anpassen bleiben im ⋯', () => {
    const eigen = { canCreate: true, liste: {} };

    expect(parse(renderCastingMenu(eigen)).querySelector('.toolbar-menu #btn-share-sourcing')).not.toBeNull();
    expect(parse(renderCastingMenu(eigen)).querySelector('#btn-sourcing-tabelle-anpassen')).not.toBeNull();
    expect(parse(renderCastingMenu(eigen)).querySelector('#btn-sourcing-kategorien')).not.toBeNull();
    expect(parse(renderCastingViewTools(eigen)).querySelector('#btn-sourcing-kategorien')).toBeNull();
  });

  it('Creator anschreiben: Ghost mit Mail-Icon im Flow, Main auf der eigenen Seite', () => {
    const geruest = parse(renderWerkzeugAktionen({}, [])).querySelector('#kampagne-casting-tools');
    const knopf = [...geruest.querySelectorAll('button')].find(b => text(b) === 'Creator anschreiben');
    const eigen = parse(renderCastingActions({ canCreate: true })).querySelector('#btn-creator-anfrage');

    expect(knopf.classList.contains('mdc-btn--ghost')).toBe(true);
    expect(iconVon(knopf)).toBe('#crm-icon-email-senden');
    expect(eigen.className).toBe('mdc-btn');
  });

  it('Konzepte: Spalten und Kategorien als Ghost links, Casting verknüpfen nur im ⋯ der eigenen Seite', () => {
    const view = parse(renderViewGeruest('konzepte', {}));
    const labels = [...view.querySelectorAll('.mdc-btn--ghost')].map(text);

    expect(labels).toEqual(['Spalten', 'Kategorien']);
    expect(view.querySelector('#btn-strategie-casting-link')).toBeNull();
    expect(view.querySelector('.filter-column-toggle')).not.toBeNull();
    expect(renderKonzeptMenu(konzept)).toBe('');
    expect(parse(renderKonzeptMenu({ canEdit: true })).querySelectorAll('.action-item')).toHaveLength(4);
  });
});

describe('Zone 4: Anlegen als Main mit Plus, Übernehmen als Ghost', () => {
  beforeEach(alleRechte);

  it('Produkte und Personas: Plus-Icon, Übernehmen mit Download-Icon als Ghost', () => {
    const produkte = parse(produktListAktionen({ canEdit: true, kannUebernehmen: true }));
    const uebernehmen = produkte.querySelector('#btn-produkt-uebernehmen');
    const anlegen = produkte.querySelector('#btn-produkt-new');

    expect(uebernehmen.classList.contains('mdc-btn--ghost')).toBe(true);
    expect(iconVon(uebernehmen)).toBe('#crm-icon-herunterladen');
    expect(anlegen.className).toBe('mdc-btn');
    expect(iconVon(anlegen)).toBe('#crm-icon-hinzufuegen');
    expect(iconVon(parse(personaListAktionen({ canEdit: true })))).toBe('#crm-icon-hinzufuegen');
  });

  it('Kooperationen, Briefing, Skripte und Verträge: Plus-Icon, Kooperationen mit Spalten links', () => {
    const body = parse(renderMainPage({ mode: 'workflow', kampagneData: {}, activeWorkflow: 'kooperationen', linienDetail: {} }));
    const leiste = body.querySelector('.kampagne-werkzeugleiste');
    const anlegen = leiste.querySelector('#btn-new-kooperation');

    expect(iconVon(anlegen)).toBe('#crm-icon-hinzufuegen');
    expect(leiste.querySelector('[data-chrome="kooperationen"] #btn-column-visibility').classList.contains('mdc-btn--ghost')).toBe(true);

    const html = renderWerkzeugAktionen({}, []);
    for (const aktion of ['briefing', 'skripte', 'vertraege']) {
      const knopf = parse(html).querySelector(`[data-create-action="${aktion}"]`);
      expect(iconVon(knopf), aktion).toBe('#crm-icon-hinzufuegen');
    }
  });
});

describe('Produkte-Tab: Kunde einladen in der Topbar', () => {
  beforeEach(() => {
    alleRechte();
    document.body.innerHTML = '<div id="menu"><div class="kampagne-tab-geruest" inert><button class="mdc-btn" data-produkt-kunde-einladen>Gerüst</button></div></div><div id="root"></div>';
  });

  it('ersetzt das Gerüst durch den Live-Button, ohne data-create-action', async () => {
    const list = {
      canEdit: true,
      embedScope: { unternehmenId: 'u1', briefingId: 'b1' },
      embedChrome: { menuRoot: document.getElementById('menu'), chromeRoot: null },
      mountRoot: document.getElementById('root')
    };
    await mountProduktEinladung(list);
    await mountProduktEinladung(list);

    const knopfe = document.querySelectorAll('#menu [data-produkt-kunde-einladen]');
    expect(knopfe).toHaveLength(1);
    expect(knopfe[0].closest('[inert]')).toBeNull();
    expect(knopfe[0].classList.contains('mdc-btn--secondary')).toBe(true);
    expect(knopfe[0].hasAttribute('data-create-action')).toBe(false);
    expect(document.querySelector('#menu .toolbar-menu')).toBeNull();
  });

  it('räumt das Gerüst ohne Recht weg', async () => {
    await mountProduktEinladung({ canEdit: false, embedChrome: { menuRoot: document.getElementById('menu') }, mountRoot: document.getElementById('root') });

    expect(document.getElementById('menu').innerHTML).toBe('');
  });
});
