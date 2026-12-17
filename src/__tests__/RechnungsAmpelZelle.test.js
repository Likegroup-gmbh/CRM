import { describe, it, expect } from 'vitest';
import {
  renderRechnungsAmpel,
  renderRechnungsAmpelKopf,
  platziereRechnungsAmpelTooltip,
} from '../modules/auftrag/rechnungsAmpelZelle.js';

function zelle(farbe, zaehler = {}) {
  const html = renderRechnungsAmpel({
    farbe,
    anzahlKoops: 2,
    anzahlBezahlt: 1,
    anzahlOhneRechnung: 1,
    ...zaehler,
  });
  const wrap = document.createElement('div');
  wrap.innerHTML = html;
  return wrap.firstElementChild;
}

describe('renderRechnungsAmpelKopf', () => {
  it('zeigt Titel, Fragezeichen und je Farbe einen Punkt mit Text', () => {
    const wrap = document.createElement('div');
    wrap.innerHTML = renderRechnungsAmpelKopf();

    const hint = wrap.querySelector('.card-hint');
    expect(hint.getAttribute('aria-label')).toBe('Was bedeuten die Farben?');
    expect(wrap.querySelector('.card-hint-tooltip strong').textContent).toBe('Stand der Creator-Rechnungen');

    const eintraege = [...wrap.querySelectorAll('.kennzahl-legende li')].map((li) => ({
      farbe: li.querySelector('.kennzahl-legende__punkt').getAttribute('style'),
      text: li.textContent.trim(),
    }));
    expect(eintraege).toEqual([
      { farbe: '--kz-farbe:var(--gray-400)', text: 'Noch keine Kooperation' },
      { farbe: '--kz-farbe:var(--error-500)', text: 'Noch keine Rechnung gestellt' },
      { farbe: '--kz-farbe:var(--orange-500)', text: 'Gestellt, nicht alle bezahlt' },
      { farbe: '--kz-farbe:var(--success-500)', text: 'Alle bezahlt' },
    ]);
  });
});

describe('platziereRechnungsAmpelTooltip', () => {
  function kopfImDom() {
    document.body.innerHTML = renderRechnungsAmpelKopf();
    const knopf = document.querySelector('.card-hint');
    const tooltip = document.querySelector('.card-hint-tooltip');
    Object.defineProperty(tooltip, 'offsetWidth', { value: 200, configurable: true });
    return { knopf, tooltip };
  }

  it('setzt das Fenster mittig unter das Fragezeichen', () => {
    const { knopf, tooltip } = kopfImDom();
    knopf.getBoundingClientRect = () => ({ left: 500, width: 16, bottom: 40 });

    platziereRechnungsAmpelTooltip(knopf.querySelector('svg') || knopf);

    expect(tooltip.style.top).toBe('46px');
    expect(tooltip.style.left).toBe('508px');
  });

  it('hält das Fenster am rechten Rand im Bild', () => {
    const { knopf, tooltip } = kopfImDom();
    knopf.getBoundingClientRect = () => ({ left: window.innerWidth - 10, width: 16, bottom: 40 });

    platziereRechnungsAmpelTooltip(knopf);

    expect(tooltip.style.left).toBe(`${window.innerWidth - 8 - 100}px`);
  });

  it('ignoriert Hover außerhalb des Spaltenkopfs', () => {
    document.body.innerHTML = '<div class="card-hint"><span class="card-hint-tooltip"></span></div>';
    const tooltip = document.querySelector('.card-hint-tooltip');

    platziereRechnungsAmpelTooltip(document.querySelector('.card-hint'));

    expect(tooltip.style.top).toBe('');
  });
});

describe('renderRechnungsAmpel', () => {
  it('zeigt ohne Daten einen Strich', () => {
    expect(renderRechnungsAmpel(undefined)).toBe('-');
    expect(renderRechnungsAmpel(null)).toBe('-');
  });

  it('faerbt den Punkt und setzt den Tooltip je Farbe', () => {
    const faelle = [
      ['grau', 'var(--gray-400)', 'Noch keine Kooperation', { anzahlKoops: 0, anzahlBezahlt: 0, anzahlOhneRechnung: 0 }],
      ['rot', 'var(--error-500)', '2 Kooperationen, noch keine Rechnung', { anzahlBezahlt: 0, anzahlOhneRechnung: 2 }],
      ['orange', 'var(--orange-500)', '1 von 2 bezahlt, 1 ohne Rechnung', {}],
      ['gruen', 'var(--success-500)', 'Alle 2 Kooperationen bezahlt', { anzahlBezahlt: 2, anzahlOhneRechnung: 0 }],
    ];

    faelle.forEach(([farbe, hintergrund, hinweis, zaehler]) => {
      const el = zelle(farbe, zaehler);
      expect(el.getAttribute('title')).toBe(hinweis);
      expect(el.getAttribute('aria-label')).toBe(hinweis);
      expect(el.querySelector('.auftrag-ampel__dot').getAttribute('style')).toContain(hintergrund);
    });
  });
});
