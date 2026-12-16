import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KategorienMenue } from '../core/table/KategorienMenue.js';
import { ausloeser, enter, stubAnimationFrame, warte } from './spaltenMenueTestKit.js';

const klick = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
const namen = () => [...document.querySelectorAll('.kategorien-menue__zeile')].map(row => row.dataset.kategorie);
const zeile = (name) => [...document.querySelectorAll('.kategorien-menue__zeile')].find(row => row.dataset.kategorie === name);
const feld = (name) => document.querySelector(`[data-kategorie-formular="${name}"]`);

function fakePflege(start = ['Reels', 'Stories'], { fehler = null } = {}) {
  let liste = [...start];
  const aufrufe = [];
  const schreibe = (art, fn) => {
    aufrufe.push(art);
    if (fehler === art[0]) throw new Error(art[0]);
    fn();
  };
  return {
    aufrufe,
    loeschHinweis: 'Einträge landen in „Ohne Kategorie“.',
    kategorien: () => liste,
    pruefe: (name, { ausser } = {}) => {
      if (!name) return 'Bitte Kategorie-Name eingeben';
      return liste.some(k => k === name && k !== ausser) ? 'Diese Kategorie existiert bereits' : null;
    },
    anlegen: async (name) => schreibe(['anlegen', name], () => { liste = [...liste, name]; }),
    umbenennen: async (alt, neu) => schreibe(['umbenennen', alt, neu], () => { liste = liste.map(k => (k === alt ? neu : k)); }),
    loeschen: async (name) => schreibe(['loeschen', name], () => { liste = liste.filter(k => k !== name); }),
    sortieren: async (neu) => schreibe(['sortieren', neu], () => { liste = [...neu]; })
  };
}

function oeffne(pflege = fakePflege(), cfg = {}) {
  const menue = new KategorienMenue({ pflege, onGeaendert: vi.fn(), ...cfg });
  const button = ausloeser('btn-kategorien');
  menue.oeffne(button);
  return { menue, pflege, button };
}

beforeEach(() => {
  document.body.innerHTML = '';
  stubAnimationFrame(vi);
  window.toastSystem = { show: vi.fn() };
  window.confirmationModal = { open: vi.fn(async () => ({ confirmed: true })) };
});

describe('KategorienMenue: Liste', () => {
  it('öffnet in der Hülle des Spalten-Menüs mit Griff, Name und Stift je Kategorie', () => {
    const { button } = oeffne();
    expect(document.querySelector('.spalten-menue-portal .kategorien-menue')).not.toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(namen()).toEqual(['Reels', 'Stories']);
    expect(zeile('Reels').querySelector('[data-kategorie-griff]')).not.toBeNull();
    expect(zeile('Reels').querySelector('[data-kategorie-bearbeiten]')).not.toBeNull();
    expect(document.body.textContent).toContain('Ziehen zum Sortieren');
    expect(document.querySelector('[data-kategorie-hinzufuegen]').textContent).toContain('Kategorie hinzufügen');
  });

  it('zeigt ohne Kategorien einen Leerhinweis und trotzdem „Kategorie hinzufügen“', () => {
    oeffne(fakePflege([]));
    expect(namen()).toEqual([]);
    expect(document.body.textContent).toContain('Noch keine Kategorien');
    expect(document.body.textContent).not.toContain('Ziehen zum Sortieren');
    expect(document.querySelector('[data-kategorie-hinzufuegen]')).not.toBeNull();
  });

  it('räumt beim destroy das Portal ab', () => {
    const { menue } = oeffne();
    menue.destroy();
    expect(document.querySelector('.kategorien-menue')).toBeNull();
    expect(menue.istOffen()).toBe(false);
  });
});

describe('KategorienMenue: Formular', () => {
  it('legt über das Formular an und springt zurück in die Liste', async () => {
    const { pflege, menue } = oeffne();
    klick(document.querySelector('[data-kategorie-hinzufuegen]'));
    expect(document.querySelector('.kategorien-formular').textContent).toContain('Neue Kategorie');
    expect(feld('loeschen')).toBeNull();

    feld('name').value = '  Shorts ';
    enter(feld('name'));
    await warte();

    expect(pflege.aufrufe).toEqual([['anlegen', 'Shorts']]);
    expect(namen()).toEqual(['Reels', 'Stories', 'Shorts']);
    expect(menue.onGeaendert).toHaveBeenCalledTimes(1);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Kategorie „Shorts" angelegt', 'success');
  });

  it('hält bei ungültigem Namen an und schreibt nichts', async () => {
    const { pflege } = oeffne();
    klick(document.querySelector('[data-kategorie-hinzufuegen]'));
    feld('name').value = 'Reels';
    klick(feld('speichern'));
    await warte();

    expect(pflege.aufrufe).toEqual([]);
    expect(document.querySelector('.kategorien-formular')).not.toBeNull();
    expect(window.toastSystem.show).toHaveBeenCalledWith('Diese Kategorie existiert bereits', 'warning');
  });

  it('benennt über den Stift um, ohne Änderung schreibt es nichts', async () => {
    const { pflege } = oeffne();
    klick(zeile('Reels').querySelector('[data-kategorie-bearbeiten]'));
    expect(feld('name').value).toBe('Reels');
    klick(feld('speichern'));
    await warte();
    expect(pflege.aufrufe).toEqual([]);
    expect(namen()).toEqual(['Reels', 'Stories']);

    klick(zeile('Reels').querySelector('[data-kategorie-bearbeiten]'));
    feld('name').value = 'Reels kurz';
    klick(feld('speichern'));
    await warte();
    expect(pflege.aufrufe).toEqual([['umbenennen', 'Reels', 'Reels kurz']]);
    expect(namen()).toEqual(['Reels kurz', 'Stories']);
  });

  it('löscht erst nach Rückfrage und hält das Menü dabei offen', async () => {
    const { pflege, menue } = oeffne();
    let gehalten = null;
    window.confirmationModal.open = vi.fn(async (opts) => {
      gehalten = menue.portal.hasAttribute('data-menu-haelt');
      expect(opts.message).toContain('Einträge landen in „Ohne Kategorie“.');
      return { confirmed: true };
    });
    klick(zeile('Stories').querySelector('[data-kategorie-bearbeiten]'));
    klick(feld('loeschen'));
    await warte();

    expect(gehalten).toBe(true);
    expect(pflege.aufrufe).toEqual([['loeschen', 'Stories']]);
    expect(namen()).toEqual(['Reels']);
  });

  it('löscht nicht, wenn die Rückfrage abgebrochen wird', async () => {
    window.confirmationModal.open = vi.fn(async () => ({ confirmed: false }));
    const { pflege } = oeffne();
    klick(zeile('Stories').querySelector('[data-kategorie-bearbeiten]'));
    klick(feld('loeschen'));
    await warte();
    expect(pflege.aufrufe).toEqual([]);
    expect(document.querySelector('.kategorien-formular')).not.toBeNull();
  });

  it('bleibt bei Schreibfehler im Formular und meldet den Fehler', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { pflege } = oeffne(fakePflege(['A'], { fehler: 'anlegen' }));
    klick(document.querySelector('[data-kategorie-hinzufuegen]'));
    feld('name').value = 'B';
    klick(feld('speichern'));
    await warte();

    expect(pflege.aufrufe).toEqual([['anlegen', 'B']]);
    expect(document.querySelector('.kategorien-formular')).not.toBeNull();
    expect(window.toastSystem.show).toHaveBeenCalledWith('Fehler beim Anlegen der Kategorie', 'error');
  });

  it('Zurück und Abbrechen führen ohne Schreiben in die Liste', () => {
    const { pflege } = oeffne();
    klick(document.querySelector('[data-kategorie-hinzufuegen]'));
    klick(feld('zurueck'));
    expect(namen()).toEqual(['Reels', 'Stories']);
    klick(zeile('Reels').querySelector('[data-kategorie-bearbeiten]'));
    klick(feld('abbrechen'));
    expect(namen()).toEqual(['Reels', 'Stories']);
    expect(pflege.aufrufe).toEqual([]);
  });
});

describe('KategorienMenue: Reihenfolge', () => {
  function zieh(quelle, ziel) {
    quelle.querySelector('[data-kategorie-griff]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    const dataTransfer = { effectAllowed: '', dropEffect: '', setData() {} };
    for (const [type, target] of [['dragstart', quelle], ['dragover', ziel], ['dragend', quelle]]) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      event.dataTransfer = dataTransfer;
      target.dispatchEvent(event);
    }
  }

  it('speichert die gezogene Reihenfolge', async () => {
    const { pflege, menue } = oeffne(fakePflege(['A', 'B', 'C']));
    zieh(zeile('C'), zeile('A'));
    await warte();
    expect(pflege.aufrufe).toEqual([['sortieren', ['C', 'A', 'B']]]);
    expect(menue.onGeaendert).toHaveBeenCalledTimes(1);
  });

  it('stellt bei Fehler die alte Reihenfolge wieder her', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    oeffne(fakePflege(['A', 'B', 'C'], { fehler: 'sortieren' }));
    zieh(zeile('C'), zeile('A'));
    await warte();
    expect(namen()).toEqual(['A', 'B', 'C']);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Reihenfolge konnte nicht gespeichert werden', 'error');
  });
});
