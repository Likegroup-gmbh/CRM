import { describe, it, expect } from 'vitest';
import {
  renderAddSection,
  renderCastingActions,
  renderCastingMenu,
  renderCastingViewTools
} from '../modules/creator-auswahl/castingTableRender.js';

describe('Sourcing – Kopfzeile der Detailtabelle', () => {
  window.isInternal = () => true;

  function kopf(ctx = {}) {
    // Interner Default hat create-Recht; Kunden-/Investor-Faelle setzen canCreate:false.
    const html = renderAddSection({ isKunde: false, canCreate: true, ...ctx });
    return new DOMParser().parseFromString(html, 'text/html');
  }

  it('fuehrt zum Drawer statt ein eigenes TKP-Feld neben der Suche zu zeigen', () => {
    const doc = kopf({ liste: { tkp: 40 } });

    expect(doc.querySelector('#btn-sourcing-tabelle-anpassen').textContent.trim())
      .toBe('Tabelle anpassen');
    expect(doc.querySelector('#sourcing-tkp-input')).toBeNull();
    expect(doc.querySelector('.add-item-actions-right > #sourcing-listen-tkp')).toBeNull();
  });

  it('zeigt den TKP oben im Plus-Menü, 40 wenn gesetzt und 25 sonst', () => {
    const mit = kopf({ liste: { tkp: 40 } });
    const feld = mit.querySelector('#sourcing-listen-tkp');

    expect(feld.closest('.toolbar-menu .actions-dropdown')).not.toBeNull();
    expect(feld.closest('.toolbar-menu .actions-dropdown').firstElementChild).toBe(feld.closest('.toolbar-tkp-zeile'));
    expect(feld.classList.contains('form-input')).toBe(false);
    expect(feld.closest('.toolbar-tkp-zeile').querySelector('svg')).not.toBeNull();
    expect(feld.value).toBe('40');
    expect(feld.parentElement.textContent).toContain('€');

    expect(kopf({ liste: {} }).querySelector('#sourcing-listen-tkp').value).toBe('25');
    expect(kopf({ liste: { tkp: null } }).querySelector('#sourcing-listen-tkp').value).toBe('25');
    expect(kopf({ isKunde: true, canCreate: false }).querySelector('#sourcing-listen-tkp')).toBeNull();
  });

  it('zeigt das Logo des Unternehmens im linken Block', () => {
    const doc = kopf({
      liste: { unternehmen: { firmenname: 'Meta Glasses', logo_url: 'https://cdn.test/logo.png' } }
    });
    const logo = doc.querySelector('.toolbar-entity-logo');

    expect(logo.getAttribute('src')).toBe('https://cdn.test/logo.png');
    expect(logo.getAttribute('alt')).toBe('Meta Glasses');
    expect(logo.getAttribute('title')).toBe('Meta Glasses');
    expect(logo.closest('.add-item-actions-left')).not.toBeNull();
  });

  it('laesst den Logo-Platz weg, wenn kein Logo hinterlegt ist', () => {
    expect(kopf({ liste: { unternehmen: { firmenname: 'Ohne Logo' } } })
      .querySelector('.toolbar-entity-logo')).toBeNull();
    expect(kopf({ liste: {} }).querySelector('.toolbar-entity-logo')).toBeNull();
    expect(kopf().querySelector('.toolbar-entity-logo')).toBeNull();
  });

  it('zeigt den Listennamen auch ohne Logo neben dem Logo-Platz', () => {
    const doc = kopf({ liste: { name: 'Sommer <Kampagne>' } });
    const name = doc.querySelector('.toolbar-listen-name');

    expect(name.textContent).toBe('Sommer <Kampagne>');
    expect(name.closest('.toolbar-listen-kopf')).not.toBeNull();
    expect(name.closest('.add-item-actions-left')).not.toBeNull();
  });

  it('Suche, dann Vorschlag | Creator anschreiben (primär) | Overflow; Kunden sehen nur die Suche', () => {
    const doc = kopf();
    const rechts = doc.querySelector('.add-item-actions-right');
    const kinder = Array.from(rechts.children);

    expect(doc.querySelector('#btn-open-add-drawer')).toBeNull();
    expect(kinder[0].querySelector('#sourcing-item-search-input')).not.toBeNull();
    expect(kinder[1].id).toBe('casting-vorschlag-block');
    expect(kinder[2].id).toBe('btn-creator-anfrage');
    expect(kinder[2].textContent).toContain('Creator anschreiben');
    expect(kinder[2].classList.contains('mdc-btn--secondary')).toBe(false);
    expect(kinder[3].classList.contains('toolbar-menu')).toBe(true);
    expect(kinder[3].querySelector('#btn-management-anfrage')).not.toBeNull();

    const kundenDoc = kopf({ isKunde: true, canCreate: false });
    expect(kundenDoc.querySelector('#sourcing-item-search-input')).not.toBeNull();
    expect(kundenDoc.querySelector('#btn-creator-anfrage')).toBeNull();
    expect(kundenDoc.querySelector('#btn-management-anfrage')).toBeNull();
    expect(kundenDoc.querySelector('.toolbar-menu')).toBeNull();
    expect(kundenDoc.querySelector('.sourcing-status-filter-submenu')).toBeNull();
  });

  it('teilt sich für den Produktionsflow in Ansicht (Suche), Aktionen und ⋯-Menü', () => {
    const ctx = { isKunde: false, canCreate: true, filterToggleHtml: '<button id="filter-toggle"></button>' };
    const ansicht = new DOMParser().parseFromString(renderCastingViewTools(ctx), 'text/html');
    const aktionen = new DOMParser().parseFromString(renderCastingActions(ctx), 'text/html');
    const menu = new DOMParser().parseFromString(renderCastingMenu(ctx), 'text/html');

    expect(ansicht.querySelector('#sourcing-item-search-input')).not.toBeNull();
    expect(ansicht.querySelector('#filter-toggle')).not.toBeNull();
    expect(ansicht.querySelector('#btn-creator-anfrage')).toBeNull();
    expect(aktionen.querySelector('#sourcing-item-search-input')).toBeNull();
    expect(aktionen.querySelector('#btn-creator-anfrage')).not.toBeNull();
    expect(aktionen.querySelector('.toolbar-menu')).toBeNull();
    expect(menu.querySelector('#btn-sourcing-toolbar-menu use').getAttribute('href')).toBe('#crm-icon-ellipsis-horizontal');
    expect(renderCastingMenu({ canCreate: false })).toBe('');
  });

  it('legt die Toolbar-Actions ins Plus-Dropdown, den Statusfilter nicht mehr', () => {
    const doc = kopf({ kundenCallActive: true });
    const dropdown = doc.querySelector('.toolbar-menu .actions-dropdown');

    expect(doc.getElementById('btn-sourcing-toolbar-menu').classList.contains('actions-toggle')).toBe(true);
    expect(doc.querySelector('.toolbar-menu').hasAttribute('data-menu-live')).toBe(true);
    expect(dropdown.querySelector('.sourcing-status-filter-submenu')).toBeNull();
    expect(dropdown.querySelector('#btn-share-sourcing')).not.toBeNull();
    expect(dropdown.querySelector('#btn-kunden-call-toggle').classList.contains('active')).toBe(true);
    expect(dropdown.querySelector('#btn-sourcing-tabelle-anpassen')).not.toBeNull();
    expect(dropdown.querySelector('#btn-sourcing-custom-columns')).toBeNull();
    expect(dropdown.querySelector('#btn-manage-kategorien')).toBeNull();
    expect(dropdown.querySelector('#btn-open-add-drawer')).toBeNull();
  });
});
