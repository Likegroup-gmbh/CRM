import { describe, it, expect, afterEach } from 'vitest';
import { linkZiel, renderLinkFeld, bindLinkFeld } from '../modules/kampagne/videoTableLinkFeld.js';
import { renderLinkSkriptInner } from '../modules/kampagne/videoTableFieldCells.js';

const ATTRS = 'data-entity="video" data-id="v1" data-field="link_skript"';
const feld = (opt) => renderLinkFeld({ attrs: ATTRS, inputClass: 'grid-input stacked-video-input', ...opt });

function dom(html) {
  const el = document.createElement('div');
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}

afterEach(() => { document.body.innerHTML = ''; });

describe('linkZiel', () => {
  it('ergänzt https:// und lässt vollständige Links stehen', () => {
    expect(linkZiel('docs.google.com/document/d/1')).toBe('https://docs.google.com/document/d/1');
    expect(linkZiel('https://notion.so/x')).toBe('https://notion.so/x');
  });

  it('verwirft Freitext, Wörter ohne Punkt und fremde Schemas', () => {
    expect(linkZiel('siehe Mail vom 12.12.')).toBe('');
    expect(linkZiel('Mail')).toBe('');
    expect(linkZiel('javascript:alert(1)')).toBe('');
    expect(linkZiel('   ')).toBe('');
    expect(linkZiel(null)).toBe('');
  });
});

describe('Link-Zelle', () => {
  it('leer: Feld mit Platzhalter, Button-Platz reserviert aber ohne Ziel', () => {
    const el = dom(feld({ value: '', editable: true }));
    const input = el.querySelector('input.link-feld__input');
    expect(input.getAttribute('placeholder')).toBe('Link einfügen');
    expect(input.dataset.field).toBe('link_skript');
    const button = el.querySelector('.link-feld__open');
    expect(button.classList.contains('is-leer')).toBe(true);
    expect(button.hasAttribute('href')).toBe(false);
  });

  it('mit Link: Button öffnet den Link in neuem Tab, Feld bleibt bearbeitbar', () => {
    const el = dom(feld({ value: 'docs.google.com/d/1', editable: true }));
    const button = el.querySelector('.link-feld__open');
    expect(button.getAttribute('href')).toBe('https://docs.google.com/d/1');
    expect(button.getAttribute('target')).toBe('_blank');
    expect(button.getAttribute('rel')).toBe('noopener noreferrer');
    expect(button.classList.contains('is-leer')).toBe(false);
    expect(el.querySelector('input').value).toBe('docs.google.com/d/1');
  });

  it('Freitext: Button bleibt leer', () => {
    const el = dom(feld({ value: 'siehe Mail', editable: true }));
    expect(el.querySelector('.link-feld__open').classList.contains('is-leer')).toBe(true);
  });

  it('Kunde: Text plus Button, kein Eingabefeld', () => {
    const el = dom(feld({ value: 'https://notion.so/x', editable: false }));
    expect(el.querySelector('input')).toBeNull();
    expect(el.querySelector('a.link-feld__text').getAttribute('href')).toBe('https://notion.so/x');
    expect(el.querySelector('a.link-feld__open').getAttribute('href')).toBe('https://notion.so/x');
  });

  it('Kunde: Freitext ohne Link, leer als Strich', () => {
    let el = dom(feld({ value: 'siehe Mail', editable: false }));
    expect(el.querySelector('a.link-feld__text')).toBeNull();
    expect(el.querySelector('span.link-feld__text').textContent).toBe('siehe Mail');
    document.body.innerHTML = '';
    el = dom(feld({ value: '', editable: false }));
    expect(el.querySelector('.stacked-video-empty')).not.toBeNull();
  });

  it('escaped Werte im Attribut', () => {
    const el = dom(feld({ value: 'a.de/"><b>', editable: true }));
    expect(el.querySelector('input').value).toBe('a.de/"><b>');
    expect(el.querySelector('b')).toBeNull();
  });

  it('Spalte Link Skript folgt dem Schreibrecht', () => {
    const ctx = (darf) => ({ t: { isFieldEditableForUser: () => darf } });
    const video = { id: 'v1', link_skript: 'notion.so/x' };
    expect(dom(renderLinkSkriptInner(ctx(true), video)).querySelector('input[data-field="link_skript"]')).not.toBeNull();
    document.body.innerHTML = '';
    expect(dom(renderLinkSkriptInner(ctx(false), video)).querySelector('input')).toBeNull();
  });
});

describe('Link-Zelle im Betrieb', () => {
  function binden(value = '') {
    const el = dom(feld({ value, editable: true }));
    const ctrl = new AbortController();
    bindLinkFeld(el, ctrl.signal);
    return { el, input: el.querySelector('input'), button: () => el.querySelector('.link-feld__open') };
  }

  it('Einfügen zeigt den Button sofort, Leeren versteckt ihn wieder', () => {
    const { input, button } = binden();
    input.value = 'notion.so/skript';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(button().getAttribute('href')).toBe('https://notion.so/skript');
    expect(button().classList.contains('is-leer')).toBe(false);

    input.value = '';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(button().classList.contains('is-leer')).toBe(true);
    expect(button().hasAttribute('href')).toBe(false);
  });

  it('Enter verlässt das Feld und speichert damit über den Blur', () => {
    const { input } = binden('notion.so/a');
    input.focus();
    expect(document.activeElement).toBe(input);
    const taste = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.dispatchEvent(taste);
    expect(taste.defaultPrevented).toBe(true);
    expect(document.activeElement).not.toBe(input);
  });

  it('Esc stellt den Wert vom Fokus wieder her und verlässt das Feld', () => {
    const { input, button } = binden('notion.so/a');
    input.focus();
    input.dataset.fieldBaseline = 'notion.so/a';
    input.value = 'tippfehler.de';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(input.value).toBe('notion.so/a');
    expect(button().getAttribute('href')).toBe('https://notion.so/a');
    expect(document.activeElement).not.toBe(input);
  });
});
