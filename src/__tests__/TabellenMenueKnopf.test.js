import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  renderKategorienKnopf,
  renderKategorienMenuEintrag,
  renderSpaltenKnopf,
  renderSpaltenMenuEintrag,
  umschalteTabellenMenue
} from '../core/table/tabellenMenueKnopf.js';
import { renderAddSection } from '../modules/creator-auswahl/castingTableRender.js';
import { renderWerkzeugleiste } from '../modules/kampagne/kampagneWerkzeugleiste.js';
import { renderMasterlisteWerkzeugleiste } from '../modules/creator/masterlisteKopf.js';
import { ausloeser } from './spaltenMenueTestKit.js';

const doc = (html) => new DOMParser().parseFromString(html, 'text/html');

function fakeMenue(name) {
  const portal = document.createElement('div');
  portal.className = 'actions-dropdown-portal';
  return {
    name,
    portal,
    offen: false,
    istOffen() { return this.offen; },
    oeffne: vi.fn(function (anker) { this.offen = true; portal._sourceToggle = anker; document.body.appendChild(portal); }),
    schliesse: vi.fn(function () { this.offen = false; portal.remove(); }),
    destroy: vi.fn(function () { this.offen = false; portal.remove(); })
  };
}

beforeEach(() => {
  document.body.innerHTML = '';
  window.isInternal = () => true;
  window.isKunde = () => false;
});

describe('Spalten- und Kategorien-Knopf', () => {
  it('rendert überall denselben Knopf mit Menü-Attributen', () => {
    const spalten = doc(renderSpaltenKnopf({ id: 'x' })).getElementById('x');
    const kategorien = doc(renderKategorienKnopf({ id: 'y' })).getElementById('y');
    expect(spalten.textContent.trim()).toBe('Spalten');
    expect(spalten.getAttribute('aria-haspopup')).toBe('dialog');
    expect(spalten.getAttribute('aria-expanded')).toBe('false');
    expect(kategorien.textContent.trim()).toBe('Kategorien');
    expect(kategorien.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('nennt die Einträge im ⋯-Menü wie die Knöpfe', () => {
    expect(doc(renderSpaltenMenuEintrag({ id: 'x' })).getElementById('x').textContent.trim()).toBe('Spalten');
    expect(doc(renderKategorienMenuEintrag({ id: 'y' })).getElementById('y').textContent.trim()).toBe('Kategorien');
  });

  it('steht so in Casting, Kooperationen und Masterliste', () => {
    window.canFeature = (name) => name === 'kampagneTableLayout';
    const casting = doc(renderAddSection({ isKunde: false, canCreate: true, liste: {} }));
    const koop = doc(renderWerkzeugleiste({ linienDetail: {}, kooperationen: [] }));
    const master = doc(renderMasterlisteWerkzeugleiste({ searchQuery: '', filterToggle: '', canManage: true }));

    for (const knopf of [
      casting.getElementById('btn-sourcing-tabelle-anpassen'),
      koop.getElementById('btn-column-visibility'),
      master.querySelector('[data-action="masterliste-spalten"]')
    ]) {
      expect(knopf.textContent.trim()).toBe('Spalten');
    }
    expect(casting.getElementById('btn-sourcing-kategorien').textContent.trim()).toBe('Kategorien');
    expect(casting.body.innerHTML).not.toContain('Tabelle anpassen');
  });
});

describe('umschalteTabellenMenue', () => {
  it('öffnet, schließt beim zweiten Klick und baut beim nächsten Öffnen neu', () => {
    const halter = {};
    const button = ausloeser();
    let n = 0;
    const erstelle = () => fakeMenue(++n);

    const erstes = umschalteTabellenMenue(halter, 'menue', erstelle, button);
    expect(erstes.oeffne).toHaveBeenCalledWith(button);
    expect(halter.menue).toBe(erstes);

    umschalteTabellenMenue(halter, 'menue', erstelle, button);
    expect(erstes.schliesse).toHaveBeenCalled();
    expect(n).toBe(1);

    const zweites = umschalteTabellenMenue(halter, 'menue', erstelle, button);
    expect(erstes.destroy).toHaveBeenCalled();
    expect(zweites.name).toBe(2);
  });

  it('verwendet mit behalten das vorhandene Menü wieder, bis der Scope wechselt', () => {
    const halter = {};
    const button = ausloeser();
    let scope = 'a';
    let n = 0;
    const erstelle = () => Object.assign(fakeMenue(++n), { scope });
    const behalten = (m) => m.scope === scope;

    const erstes = umschalteTabellenMenue(halter, 'menue', erstelle, button, { behalten });
    umschalteTabellenMenue(halter, 'menue', erstelle, button, { behalten });
    umschalteTabellenMenue(halter, 'menue', erstelle, button, { behalten });
    expect(n).toBe(1);
    expect(erstes.oeffne).toHaveBeenCalledTimes(2);

    scope = 'b';
    const zweites = umschalteTabellenMenue(halter, 'menue', erstelle, button, { behalten });
    expect(erstes.destroy).toHaveBeenCalled();
    expect(zweites.scope).toBe('b');
    expect(zweites.oeffne).toHaveBeenCalledWith(button);
  });

  it('öffnet aus dem ⋯-Menü am ⋯-Knopf', () => {
    const container = document.createElement('div');
    container.className = 'actions-dropdown-container';
    container.innerHTML = '<button class="actions-toggle"></button><button id="eintrag"></button>';
    document.body.appendChild(container);
    const menue = umschalteTabellenMenue({}, 'menue', () => fakeMenue(1), container.querySelector('#eintrag'));
    expect(menue.oeffne).toHaveBeenCalledWith(container.querySelector('.actions-toggle'));
  });
});
