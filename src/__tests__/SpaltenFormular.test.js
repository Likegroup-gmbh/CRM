import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SpaltenMenue } from '../core/table/SpaltenMenue.js';
import { EBENEN } from '../core/customColumns/spaltenFeldtypen.js';
import { ausloeser, enter, fakePflege, formularFeld, stubAnimationFrame, tippe, warte, zeilenIds } from './spaltenMenueTestKit.js';

function oeffne(pflege) {
  const onSpaltenGeaendert = vi.fn();
  const menue = new SpaltenMenue({
    spalten: () => pflege.spalten.map(col => ({ id: `custom:${col.id}`, label: col.name, eigeneId: col.id })),
    istSichtbar: () => true,
    onToggle: vi.fn(),
    pflege,
    onSpaltenGeaendert
  });
  menue.oeffne(ausloeser());
  return { menue, onSpaltenGeaendert };
}

const klick = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const neueSpalte = () => klick(document.querySelector('[data-spalte-hinzufuegen]'));
const bearbeite = (id) => klick(document.querySelector(`[data-spalte-bearbeiten="${id}"]`));
const typ = (wert) => klick(document.querySelector(`.spalten-formular [data-typ="${wert}"]`));
const typen = () => [...document.querySelectorAll('.spalten-formular [data-typ]')].map(btn => btn.dataset.typ);

beforeEach(() => {
  document.body.innerHTML = '';
  stubAnimationFrame(vi);
  window.toastSystem = { show: vi.fn() };
});

describe('SpaltenFormular: anlegen', () => {
  it('legt per Enter im Namen eine Textspalte an und springt zurück in die Liste', async () => {
    const pflege = fakePflege({ typen: ['text', 'link'] });
    const { onSpaltenGeaendert } = oeffne(pflege);
    neueSpalte();
    expect(document.querySelector('.spalten-formular__titel').textContent).toBe('Neue Spalte');
    expect(document.activeElement).toBe(formularFeld('name'));

    tippe(formularFeld('name'), '  Notiz ');
    enter(formularFeld('name'));
    await warte();

    expect(pflege.aufrufe).toEqual([['anlegen', { name: 'Notiz', field_type: 'text', visible_for_kunden: false }]]);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Spalte „Notiz" angelegt', 'success');
    expect(onSpaltenGeaendert).toHaveBeenCalledTimes(1);
    expect(zeilenIds()).toEqual(['custom:neu-1']);
  });

  it('verlangt einen Namen', async () => {
    const pflege = fakePflege();
    oeffne(pflege);
    neueSpalte();
    klick(formularFeld('speichern'));
    await warte();
    expect(pflege.aufrufe).toEqual([]);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Bitte einen Namen eingeben', 'warning');
  });

  it('sammelt Dropdown-Optionen und schreibt sie erst beim Anlegen, offene Eingabe inklusive', async () => {
    const pflege = fakePflege();
    oeffne(pflege);
    neueSpalte();
    tippe(formularFeld('name'), 'Status');
    typ('dropdown');
    tippe(formularFeld('option-neu'), 'Offen');
    enter(formularFeld('option-neu'));
    tippe(formularFeld('option-neu'), 'Offen');
    enter(formularFeld('option-neu'));
    expect(window.toastSystem.show).toHaveBeenCalledWith('Option existiert bereits', 'warning');
    tippe(formularFeld('option-neu'), 'Fertig');
    expect(pflege.aufrufe).toEqual([]);

    klick(formularFeld('speichern'));
    await warte(20);
    expect(pflege.aufrufe.map(a => a.slice(0, 3))).toEqual([
      ['anlegen', { name: 'Status', field_type: 'dropdown', visible_for_kunden: false }],
      ['option+', 'neu-1', 'Offen'],
      ['option+', 'neu-1', 'Fertig'],
      ['option~', 'opt-2', { position: 0 }],
      ['option~', 'opt-3', { position: 1 }]
    ]);
  });

  it('Kampagne: Ebene und „Kunde darf ausfüllen“ nur, wenn sichtbar und kein Upload', async () => {
    const pflege = fakePflege({ ebenen: EBENEN, kundeFuellt: true });
    oeffne(pflege);
    neueSpalte();
    expect(formularFeld('ebene-hinweis').textContent).toBe('Ein Wert pro Zeile. Später nicht änderbar.');
    klick(document.querySelector('[data-spalten-ebene-opt][data-value="video"]'));
    expect(formularFeld('ebene-hinweis').textContent).toBe('Ein Wert je Video, gestapelt. Später nicht änderbar.');

    expect(formularFeld('fuellt')).toBeNull();
    formularFeld('sichtbar').checked = true;
    formularFeld('sichtbar').dispatchEvent(new Event('change', { bubbles: true }));
    expect(formularFeld('fuellt')).not.toBeNull();
    typ('upload');
    expect(formularFeld('fuellt')).toBeNull();
    typ('text');
    formularFeld('fuellt').checked = true;
    formularFeld('fuellt').dispatchEvent(new Event('change', { bubbles: true }));

    tippe(formularFeld('name'), 'Hook');
    klick(formularFeld('speichern'));
    await warte();
    expect(pflege.aufrufe[0][1]).toEqual({
      name: 'Hook', field_type: 'text', visible_for_kunden: true, editable_by_kunden: true, entity_type: 'video'
    });
  });

  it('meldet einen Fehler und bleibt im Formular', async () => {
    const pflege = fakePflege({ fehler: 'anlegen' });
    oeffne(pflege);
    neueSpalte();
    tippe(formularFeld('name'), 'X');
    klick(formularFeld('speichern'));
    await warte();
    expect(window.toastSystem.show).toHaveBeenCalledWith('Fehler beim Anlegen der Spalte', 'error');
    expect(document.querySelector('.spalten-formular')).not.toBeNull();
  });
});

describe('SpaltenFormular: bearbeiten', () => {
  const spalten = () => [
    { id: 'a', name: 'Notiz', field_type: 'text', entity_type: 'video' },
    { id: 'b', name: 'Datum', field_type: 'date' }
  ];

  it('erlaubt bei Text nur Text, Kommentar, Link und sperrt die Ebene', () => {
    oeffne(fakePflege({ spalten: spalten(), ebenen: EBENEN }));
    bearbeite('a');
    expect(document.querySelector('.spalten-formular__titel').textContent).toBe('Spalte bearbeiten');
    expect(typen()).toEqual(['text', 'comment', 'link']);
    expect(formularFeld('ebene-hinweis').textContent).toBe('Lässt sich nachträglich nicht ändern.');
    const ebenen = [...document.querySelectorAll('[data-spalten-ebene-opt]')];
    expect(ebenen.every(btn => btn.disabled)).toBe(true);
    expect(ebenen.find(btn => btn.getAttribute('aria-checked') === 'true').dataset.value).toBe('video');
  });

  it('sperrt andere Typen ganz', () => {
    oeffne(fakePflege({ spalten: spalten() }));
    bearbeite('b');
    expect(typen()).toEqual(['date']);
    expect(document.querySelector('.spalten-formular [data-typ="date"]').disabled).toBe(true);
    expect(document.body.textContent).toContain('Bei Datum nicht mehr änderbar.');
  });

  it('speichert ohne entity_type und Abbrechen schreibt nichts', async () => {
    const pflege = fakePflege({ spalten: spalten(), ebenen: EBENEN });
    oeffne(pflege);
    bearbeite('a');
    tippe(formularFeld('name'), 'Anders');
    klick(formularFeld('abbrechen'));
    expect(pflege.aufrufe).toEqual([]);
    expect(zeilenIds()).toEqual(['custom:a', 'custom:b']);

    bearbeite('a');
    typ('link');
    klick(formularFeld('speichern'));
    await warte();
    expect(pflege.aufrufe).toEqual([['speichern', 'a', { name: 'Notiz', field_type: 'link', visible_for_kunden: false }]]);
  });

  it('ordnet Optionen per Griff und schreibt Positionen und Texte beim Speichern', async () => {
    const pflege = fakePflege({ spalten: [{ id: 'd', name: 'Status', field_type: 'dropdown', _dropdownOptions: [
      { id: 'o1', label: 'Offen', position: 0 },
      { id: 'o2', label: 'Fertig', position: 1 }
    ] }] });
    oeffne(pflege);
    bearbeite('d');
    const zeilen = () => [...document.querySelectorAll('.spalten-formular__option')];
    expect(zeilen().map(z => z.querySelector('[data-option-label]').value)).toEqual(['Offen', 'Fertig']);

    const [offen, fertig] = zeilen();
    fertig.querySelector('[data-option-griff]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    for (const [type, ziel] of [['dragstart', fertig], ['dragover', offen], ['dragend', fertig]]) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      event.dataTransfer = { effectAllowed: '', dropEffect: '', setData() {}, setDragImage() {} };
      ziel.dispatchEvent(event);
    }
    await warte();
    tippe(zeilen()[1].querySelector('[data-option-label]'), 'Offen!');
    klick(zeilen()[0].querySelector('[data-option-entfernen]'));
    expect(pflege.aufrufe).toEqual([]);

    klick(formularFeld('speichern'));
    await warte(20);
    expect(pflege.aufrufe.slice(1)).toEqual([['option-', 'o2'], ['option~', 'o1', { label: 'Offen!' }]]);
  });

  it('löscht erst nach Rückfrage', async () => {
    const pflege = fakePflege({ spalten: spalten() });
    window.confirmationModal = { open: vi.fn().mockResolvedValueOnce({ confirmed: false }).mockResolvedValueOnce({ confirmed: true }) };
    oeffne(pflege);
    bearbeite('a');
    klick(formularFeld('loeschen'));
    await warte();
    expect(pflege.aufrufe).toEqual([]);
    expect(window.confirmationModal.open).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Spalte löschen', danger: true, message: 'Spalte „Notiz" wirklich löschen? Alle eingegebenen Werte gehen verloren.'
    }));

    klick(formularFeld('loeschen'));
    await warte();
    expect(pflege.aufrufe).toEqual([['loeschen', 'a']]);
    expect(zeilenIds()).toEqual(['custom:b']);
  });
});
