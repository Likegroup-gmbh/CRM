// „Ampel anpassen“ (ADR 0104): Knopf, Popover mit Stepper, Zähler, Zurücksetzen, Speichern.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAmpelKnopf, renderAmpelLabel, renderAmpelPopover } from '../modules/auswertung/auswertungAmpelPopover.js';
import { bindeAmpel } from '../modules/auswertung/auswertungAmpelBinden.js';

const nb = (text) => text.replace(/\u00a0/g, ' ');

describe('Ampel: HTML', () => {
  const doc = (html) => new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').body.firstElementChild;

  it('Knopf und Label', () => {
    const knopf = doc(renderAmpelKnopf()).querySelector('button');
    expect(knopf.textContent.trim()).toBe('Ampel anpassen');
    expect(knopf.getAttribute('aria-haspopup')).toBe('dialog');
    expect(knopf.hasAttribute('data-auswertung-ampel')).toBe(true);
    expect(doc(renderAmpelLabel(false)).textContent).toBe('Standard-Ampel');
    expect(doc(renderAmpelLabel(true)).textContent).toBe('Eigene Ampel');
  });

  it('fünf Stufen, vier Stepper, die letzte ohne Limit', () => {
    const el = doc(renderAmpelPopover([20, 30, 50, 60], [20, 30, 50, 60]));
    const zeilen = [...el.querySelectorAll('[data-ampel-zeile]')];
    expect(zeilen.map(z => z.querySelector('.status-badge').textContent)).toEqual(['Top', 'Günstig', 'Üblich', 'Teuer', 'Sehr teuer']);
    expect([...el.querySelectorAll('[data-ampel-eingabe]')].map(i => i.value)).toEqual(['20', '30', '50', '60']);
    expect(zeilen[4].textContent).toContain('kein Limit');
    expect(nb(el.querySelector('[data-ampel-bereich="4"]').textContent)).toBe('über 60 €');
    expect(el.querySelector('[data-ampel-speichern]').disabled).toBe(true);
    expect(el.querySelector('[data-ampel-standard]').disabled).toBe(true);
  });

  it('mit Entwurf: Zähler und Speichern an, Minus an der Nachbargrenze aus', () => {
    const el = doc(renderAmpelPopover([20, 21, 50, 60], [20, 30, 50, 60]));
    expect(el.querySelector('[data-ampel-zaehler]').textContent).toBe('1 Änderung');
    expect(el.querySelector('[data-ampel-speichern]').disabled).toBe(false);
    expect(el.querySelector('[data-ampel-stepper="1"] [data-ampel-schritt="-1"]').disabled).toBe(true);
    expect(el.querySelector('[data-ampel-standard]').disabled).toBe(false);
  });
});

describe('Ampel: Verhalten', () => {
  let root;
  let loese;
  let toast;

  beforeEach(() => {
    window.matchMedia = () => ({ matches: true });
    toast = vi.fn();
    window.toastSystem = { show: toast };
    root = document.createElement('div');
    root.innerHTML = renderAmpelKnopf();
    document.body.appendChild(root);
  });

  afterEach(() => {
    loese?.();
    root.remove();
    delete window.matchMedia;
    delete window.toastSystem;
    vi.restoreAllMocks();
  });

  const binde = (opts = {}) => {
    const nachher = vi.fn();
    const speichere = opts.speichere || vi.fn(async g => g);
    loese = bindeAmpel(root, { grenzen: () => opts.grenzen || [20, 30, 50, 60], speichere, nachher });
    return { nachher, speichere };
  };
  const knopf = () => root.querySelector('[data-auswertung-ampel]');
  const pop = () => root.querySelector('.kk-popover.auswertung-ampel');
  const q = (sel) => pop().querySelector(sel);
  const plus = (i) => q(`[data-ampel-stepper="${i}"] [data-ampel-schritt="1"]`);

  it('öffnet und schließt per Knopf, aria-expanded folgt', () => {
    binde();
    knopf().click();
    expect(pop()).not.toBeNull();
    expect(knopf().getAttribute('aria-expanded')).toBe('true');
    knopf().click();
    expect(pop()).toBeNull();
    expect(knopf().getAttribute('aria-expanded')).toBe('false');
  });

  it('Plus per Tastatur: Wert, Bereich und Zähler ziehen nach', () => {
    binde();
    knopf().click();
    plus(0).click();
    plus(0).click();
    expect(q('[data-ampel-eingabe="0"]').value).toBe('22');
    expect(nb(q('[data-ampel-bereich="1"]').textContent)).toBe('über 22 bis 30 €');
    expect(q('[data-ampel-zaehler]').textContent).toBe('1 Änderung');
    expect(q('[data-ampel-speichern]').disabled).toBe(false);
  });

  it('Eingabe: nur Ziffern, beim Übernehmen in die Spanne gezwungen', () => {
    binde();
    knopf().click();
    const feld = q('[data-ampel-eingabe="1"]');
    feld.value = '7a0';
    feld.dispatchEvent(new Event('input', { bubbles: true }));
    expect(feld.value).toBe('70');
    feld.dispatchEvent(new Event('change', { bubbles: true }));
    expect(feld.value).toBe('49');
    feld.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', shiftKey: true, bubbles: true }));
    expect(feld.value).toBe('44');
  });

  it('Zurücksetzen holt den Standard', () => {
    binde({ grenzen: [18, 30, 50, 60] });
    knopf().click();
    expect(q('[data-ampel-standard]').disabled).toBe(false);
    q('[data-ampel-standard]').click();
    expect(q('[data-ampel-eingabe="0"]').value).toBe('20');
    expect(q('[data-ampel-zaehler]').textContent).toBe('1 Änderung');
    expect(q('[data-ampel-standard]').disabled).toBe(true);
  });

  it('Abbrechen und Escape verwerfen den Entwurf', () => {
    const { speichere } = binde();
    knopf().click();
    plus(3).click();
    q('[data-ampel-abbrechen]').click();
    expect(pop()).toBeNull();
    knopf().click();
    expect(q('[data-ampel-eingabe="3"]').value).toBe('60');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(pop()).toBeNull();
    expect(speichere).not.toHaveBeenCalled();
  });

  it('Speichern: schreibt, schließt, meldet die gespeicherten Grenzen', async () => {
    const { speichere, nachher } = binde();
    knopf().click();
    plus(1).click();
    q('[data-ampel-speichern]').click();
    await vi.waitFor(() => expect(nachher).toHaveBeenCalledWith([20, 31, 50, 60]));
    expect(speichere).toHaveBeenCalledWith([20, 31, 50, 60]);
    expect(pop()).toBeNull();
  });

  it('Fehler beim Speichern: Toast, Popover bleibt mit dem Entwurf offen', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { nachher } = binde({ speichere: vi.fn(async () => { throw new Error('keine Berechtigung'); }) });
    knopf().click();
    plus(1).click();
    q('[data-ampel-speichern]').click();
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('Ampel nicht gespeichert: keine Berechtigung', 'error'));
    expect(nachher).not.toHaveBeenCalled();
    expect(q('[data-ampel-speichern]').disabled).toBe(false);
    expect(q('[data-ampel-speichern]').textContent).toBe('Speichern');
    expect(q('[data-ampel-eingabe="1"]').value).toBe('31');
  });
});
