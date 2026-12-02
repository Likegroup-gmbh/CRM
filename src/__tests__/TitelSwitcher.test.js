import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderTitelSwitcher, titelKontext, titelSwitcherErlaubt } from '../modules/kampagne/titelSwitcher.js';

function parse(html) {
  return new DOMParser().parseFromString(html, 'text/html').body.firstElementChild;
}

describe('Seitentitel als Wechsler', () => {
  beforeEach(() => {
    window.canViewPage = () => true;
  });

  afterEach(() => {
    delete window.canViewPage;
  });

  it('wählt auf der Produktion die Geschwister-Produktionen, sonst die Kampagnen', () => {
    expect(titelKontext({ mode: 'workflow', produktionId: 'p1', kampagneId: 'k1' }))
      .toEqual({ segment: 'produktion', id: 'p1', kampagneId: 'k1' });
    expect(titelKontext({ mode: 'overview', kampagneId: 'k1' })).toEqual({ segment: 'kampagne', id: 'k1' });
    expect(titelKontext({ mode: 'workflow', kampagneId: 'k1' })).toBeNull();
    expect(titelKontext({ mode: 'overview' })).toBeNull();
  });

  it('rendert den Namen als Button mit Chevron', () => {
    const el = parse(renderTitelSwitcher({ label: 'Sommer', context: { segment: 'kampagne', id: 'k1' } }));

    expect(el.tagName).toBe('BUTTON');
    expect(el.hasAttribute('data-titel-switcher')).toBe(true);
    expect(el.getAttribute('aria-haspopup')).toBe('listbox');
    expect(el.querySelector('.page-header-switcher-label').textContent).toBe('Sommer');
    expect(el.querySelector('.page-header-switcher-icon svg')).not.toBeNull();
  });

  it('bleibt ohne Recht oder Kontext ein schlichter Titel', () => {
    window.canViewPage = () => false;
    const ohneRecht = parse(renderTitelSwitcher({ label: 'Sommer', context: { segment: 'kampagne', id: 'k1' } }));
    expect(ohneRecht.tagName).toBe('H2');
    expect(ohneRecht.textContent).toBe('Sommer');

    window.canViewPage = () => true;
    expect(parse(renderTitelSwitcher({ label: 'Sommer', context: null })).tagName).toBe('H2');
    expect(titelSwitcherErlaubt({ segment: 'gibtsnicht', id: 'x' })).toBe(false);
  });

  it('escaped den Namen', () => {
    const el = parse(renderTitelSwitcher({ label: '<img src=x onerror=1>', context: null }));
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img');
  });
});
