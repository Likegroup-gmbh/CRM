import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { headerPageActionsRoot } from '../core/navigation/headerPageActions.js';
import {
  mountMasterlisteSeitenAktionen,
  renderMasterlisteSeitenAktionen,
  renderMasterlisteTitel,
  renderMasterlisteWerkzeugleiste
} from '../modules/creator/masterlisteKopf.js';

const LISTE = { listId: 'l1', name: 'Beauty Q3' };

function dom(html) {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
}

describe('Masterliste · Seitenaktionen in der Topbar', () => {
  beforeEach(() => { window.isInternal = () => true; });
  afterEach(() => {
    delete window.isInternal;
    document.body.innerHTML = '';
  });

  it('Teilen (Ghost) vor Bearbeiten (Secondary)', () => {
    const el = dom(renderMasterlisteSeitenAktionen({ ...LISTE, canManage: true }));
    const [teilen, bearbeiten] = el.querySelectorAll('.header-page-actions__group > button');

    expect(teilen.hasAttribute('data-share-open')).toBe(true);
    expect(teilen.dataset.entityType).toBe('creator_list');
    expect(teilen.dataset.entityId).toBe('l1');
    expect(teilen.classList.contains('mdc-btn--ghost')).toBe(true);
    expect(bearbeiten.dataset.action).toBe('edit-masterliste');
    expect(bearbeiten.classList.contains('mdc-btn--secondary')).toBe(true);
  });

  it('ohne Verwaltungsrecht nur Teilen, für Externe nichts', () => {
    expect(dom(renderMasterlisteSeitenAktionen({ ...LISTE, canManage: false }))
      .querySelector('[data-action="edit-masterliste"]')).toBeNull();

    window.isInternal = () => false;
    expect(dom(renderMasterlisteSeitenAktionen({ ...LISTE, canManage: false })).querySelector('button')).toBeNull();
  });

  it('hängt in den Topbar-Slot', () => {
    document.body.innerHTML = '<div class="header-actions"></div>';
    mountMasterlisteSeitenAktionen({ ...LISTE, canManage: true });
    expect(headerPageActionsRoot().querySelector('[data-action="edit-masterliste"]')).not.toBeNull();
  });
});

describe('Masterliste · Titel (Z2)', () => {
  it('escaped Name und Beschreibung, „Nur ansehen“ nur ohne Verwaltungsrecht', () => {
    const intern = dom(renderMasterlisteTitel({ name: '<b>X</b>', beschreibung: 'a & b', canManage: true }));
    expect(intern.querySelector('h1').textContent).toBe('<b>X</b>');
    expect(intern.querySelector('.masterliste-beschreibung').textContent).toBe('a & b');
    expect(intern.querySelector('.masterliste-nur-ansehen')).toBeNull();

    const kunde = dom(renderMasterlisteTitel({ name: 'X', beschreibung: '', canManage: false }));
    expect(kunde.querySelector('.masterliste-nur-ansehen')).not.toBeNull();
    expect(kunde.querySelector('.masterliste-beschreibung')).toBeNull();
  });
});

describe('Masterliste · Werkzeugleiste (Z4)', () => {
  const filterToggle = '<div class="filter-tools"><button class="mdc-btn--dashed">Sortierung</button></div>';

  it('links Suche, Sortierung | Filter, Spalten · rechts nur der Main-Button', () => {
    const el = dom(renderMasterlisteWerkzeugleiste({ searchQuery: '', filterToggle, canManage: true }));
    const links = el.querySelector('.kampagne-werkzeugleiste__links');
    const rechts = el.querySelector('.kampagne-werkzeugleiste__rechts');

    expect(links.querySelector('input')).not.toBeNull();
    expect(links.querySelector('.filter-tools')).not.toBeNull();
    expect(links.querySelector('[data-action="masterliste-spalten"]').classList.contains('mdc-btn--ghost')).toBe(true);
    expect(rechts.querySelectorAll('button')).toHaveLength(1);
    expect(rechts.querySelector('[data-action="add-masterliste-member"]').className).toBe('mdc-btn');
    expect(el.textContent).not.toContain('Tabelle anpassen');
    expect(el.querySelector('[data-action="edit-masterliste"], [data-share-open]')).toBeNull();
  });

  it('ohne Verwaltungsrecht weder Spalten noch Hinzufügen', () => {
    const el = dom(renderMasterlisteWerkzeugleiste({ searchQuery: 'a', filterToggle, canManage: false }));
    expect(el.querySelector('[data-action="masterliste-spalten"]')).toBeNull();
    expect(el.querySelector('.kampagne-werkzeugleiste__rechts')).toBeNull();
  });
});
