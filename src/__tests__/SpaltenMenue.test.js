import { readFileSync } from 'fs';
import { resolve } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActionsDropdown } from '../core/ActionsDropdown.js';
import { SpaltenMenue } from '../core/table/SpaltenMenue.js';
import { ausloeser, checkbox, fakePflege, formularFeld, menueRoot, schalte, stubAnimationFrame, warte, zeile, zeilenIds, zieh } from './spaltenMenueTestKit.js';

const klick = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

function menue(cfg = {}) {
  const sichtbar = new Set(['a', 'b', 'c']);
  return new SpaltenMenue({
    spalten: () => [
      { id: 'fest', label: 'Fest', beweglich: false },
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'Eigene', eigeneId: 'uuid-c' }
    ],
    istSichtbar: (id) => sichtbar.has(id),
    onToggle: vi.fn((id, an) => { if (an) sichtbar.add(id); else sichtbar.delete(id); }),
    ...cfg
  });
}

beforeEach(() => {
  document.body.innerHTML = '';
  stubAnimationFrame(vi);
  window.toastSystem = { show: vi.fn() };
});

describe('SpaltenMenue: Liste', () => {
  it('öffnet als Portal am Auslöser und listet die Spalten mit Sichtbarkeit', () => {
    const button = ausloeser();
    menue().oeffne(button);

    expect(menueRoot()).not.toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(zeilenIds()).toEqual(['fest', 'a', 'b', 'c']);
    expect(checkbox('a').checked).toBe(true);
    expect(checkbox('fest').checked).toBe(false);
  });

  it('zeigt Griffe nur mit onReihenfolge und lässt feste Zeilen ohne Griff', () => {
    menue().oeffne(ausloeser());
    expect(document.querySelector('[data-spalte-griff]')).toBeNull();
    expect(document.body.textContent).not.toContain('Ziehen zum Sortieren');

    menue({ onReihenfolge: vi.fn() }).oeffne(ausloeser('b2'));
    expect(zeile('fest').querySelector('[data-spalte-griff]')).toBeNull();
    expect(zeile('a').querySelector('[data-spalte-griff]')).not.toBeNull();
  });

  it('zeigt Stift und „Eigene Spalte hinzufügen“ nur mit Spaltenpflege', () => {
    menue().oeffne(ausloeser());
    expect(document.querySelector('[data-spalte-hinzufuegen]')).toBeNull();
    expect(document.querySelector('[data-spalte-bearbeiten]')).toBeNull();

    menue({ pflege: { typen: [] } }).oeffne(ausloeser('b2'));
    expect(document.querySelector('[data-spalte-hinzufuegen]')).not.toBeNull();
    expect(zeile('c').querySelector('[data-spalte-bearbeiten]').dataset.spalteBearbeiten).toBe('uuid-c');
    expect(zeile('a').querySelector('[data-spalte-bearbeiten]')).toBeNull();
  });

  it('umschalten schließt über denselben Auslöser wieder', () => {
    const button = ausloeser();
    const m = menue();
    m.umschalten(button);
    expect(m.istOffen()).toBe(true);
    m.umschalten(button);
    expect(m.istOffen()).toBe(false);
  });

  it('destroy entfernt das Portal sofort', () => {
    const button = ausloeser();
    const m = menue();
    m.oeffne(button);
    m.destroy();
    expect(document.querySelector('.spalten-menue-portal')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('SpaltenMenue: Klick außerhalb', () => {
  it('bleibt offen, wenn ein Klick den Inhalt neu rendert (Liste ↔ Formular), schließt außerhalb', () => {
    const dd = new ActionsDropdown();
    dd.bindGlobalEvents();
    const m = menue({ pflege: fakePflege() });
    m.oeffne(ausloeser());

    klick(document.querySelector('[data-spalte-hinzufuegen]'));
    expect(m.istOffen()).toBe(true);
    expect(formularFeld('name')).not.toBeNull();

    klick(document.querySelector('.spalten-formular [data-typ="dropdown"]'));
    expect(m.istOffen()).toBe(true);

    klick(formularFeld('zurueck'));
    expect(m.istOffen()).toBe(true);
    expect(zeilenIds()).toEqual(['fest', 'a', 'b', 'c']);

    klick(document.body);
    expect(m.istOffen()).toBe(false);
    dd.destroy();
  });
});

describe('SpaltenMenue: Löschen-Rückfrage', () => {
  const css = (datei) => readFileSync(resolve(__dirname, `../../assets/styles/${datei}`), 'utf8');
  const zIndex = (quelle, selektor) => {
    const treffer = quelle.match(new RegExp(`(?:^|\\n)${selektor.replace(/[.[\]]/g, '\\$&')}\\s*\\{[^}]*?z-index:\\s*(\\d+)`));
    return treffer ? Number(treffer[1]) : null;
  };

  it('hält das Menü, solange die Rückfrage offen ist', async () => {
    let antwort;
    window.confirmationModal = { open: vi.fn(() => new Promise(resolve => { antwort = resolve; })) };
    const pflege = fakePflege({ spalten: [{ id: 'uuid-c', name: 'Eigene', field_type: 'text' }] });
    const m = menue({ pflege });
    m.oeffne(ausloeser());

    klick(document.querySelector('[data-spalte-bearbeiten]'));
    klick(formularFeld('loeschen'));
    await warte();
    expect(document.querySelector('.spalten-menue-portal').hasAttribute('data-menu-haelt')).toBe(true);

    antwort({ confirmed: false });
    await warte();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(document.querySelector('.spalten-menue-portal').hasAttribute('data-menu-haelt')).toBe(false);
  });

  it('legt das gehaltene Menü unter das Bestätigungs-Overlay, nicht darüber', () => {
    const halten = zIndex(css('dropdowns.css'), '.actions-dropdown-portal[data-menu-haelt]');
    const overlay = zIndex(css('modals-drawers.css'), '.overlay-modal');
    expect(overlay).not.toBeNull();
    expect(halten).not.toBeNull();
    expect(halten).toBeLessThan(overlay);
  });
});

describe('SpaltenMenue: Schalten', () => {
  it('meldet einen Schalter und gleicht danach mit dem Stand ab', async () => {
    const m = menue();
    m.oeffne(ausloeser());
    schalte('a', false);
    await warte();
    expect(m.onToggle).toHaveBeenCalledWith('a', false);
    expect(checkbox('a').checked).toBe(false);
  });

  it('dreht die Checkbox zurück, wenn der Stand sich nicht ändert (Rollback)', async () => {
    const m = menue({ onToggle: vi.fn(async () => {}) });
    m.oeffne(ausloeser());
    schalte('a', false);
    await warte();
    expect(checkbox('a').checked).toBe(true);
  });

  it('sperrt bis `laden` fertig ist und bleibt bei false gesperrt', async () => {
    let fertig;
    const m = menue({ laden: () => new Promise(resolve => { fertig = resolve; }) });
    m.oeffne(ausloeser());
    expect(checkbox('a').disabled).toBe(true);
    schalte('a', false);
    expect(m.onToggle).not.toHaveBeenCalled();
    expect(checkbox('a').checked).toBe(true);

    fertig(false);
    await warte();
    expect(checkbox('a').disabled).toBe(true);
  });

  it('entsperrt nach erfolgreichem Laden', async () => {
    menue({ laden: async () => true }).oeffne(ausloeser());
    await warte();
    expect(checkbox('a').disabled).toBe(false);
  });
});

describe('SpaltenMenue: Reihenfolge', () => {
  it('meldet die beweglichen Spalten nach dem Ziehen', async () => {
    const onReihenfolge = vi.fn(async () => true);
    menue({ onReihenfolge }).oeffne(ausloeser());
    zieh(zeile('b'), zeile('a'));
    await warte();
    expect(onReihenfolge).toHaveBeenCalledWith(['b', 'a', 'c']);
    expect(zeilenIds()).toEqual(['fest', 'b', 'a', 'c']);
  });

  it('stellt die alte Folge her, wenn das Speichern verworfen wird oder scheitert', async () => {
    menue({ onReihenfolge: async () => false }).oeffne(ausloeser());
    zieh(zeile('b'), zeile('a'));
    await warte();
    expect(zeilenIds()).toEqual(['fest', 'a', 'b', 'c']);

    menue({ onReihenfolge: async () => { throw new Error('Netz'); } }).oeffne(ausloeser('b2'));
    zieh(zeile('c'), zeile('a'));
    await warte();
    expect(zeilenIds()).toEqual(['fest', 'a', 'b', 'c']);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Reihenfolge konnte nicht gespeichert werden', 'error');
  });
});
