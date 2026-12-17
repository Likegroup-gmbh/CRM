// Zelle „Ist-CPM“ nach Paper Entwurf D: Wort und Wert, fünf Segmente, schwarzer Punkt. Kennzahl nach
// „Ist-CPM · Kachel · Entwurf F“: volle Skala mit Grenzen, Stufe als Status-Tag.

import { describe, expect, it } from 'vitest';
import {
  aktiveGrenzen, cpmStatus, kennzahlLage, punktLinks, renderCpmKennzahl, renderCpmStatus, renderCpmZelle
} from '../modules/auswertung/auswertungCpmZelle.js';
import { cpmStufen } from '../modules/auswertung/auswertungCpm.js';

const nb = (text) => text.replace(/\u00a0/g, ' ');
const doc = (html) => new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html').body.firstElementChild;
const anteil = (cpm, video = { kosten: 250, aufrufe: 10000, posts: 1 }) => ({ cpm, video });
const zelle = (cpm, opts) => doc(renderCpmZelle(cpm == null ? null : anteil(cpm), opts));

describe('Ist-CPM-Zelle', () => {
  it('Wort, Wert und genau ein aktives Segment', () => {
    const el = zelle(26.78);
    expect(el.querySelector('.auswertung-cpm__wort').textContent).toBe('Günstig');
    expect(el.querySelector('.auswertung-cpm__wort').classList.contains('auswertung-cpm__wort--guenstig')).toBe(true);
    expect(nb(el.querySelector('.auswertung-cpm__wert').textContent)).toBe('26,78 €');
    const segmente = [...el.querySelectorAll('.auswertung-cpm__segment')];
    expect(segmente).toHaveLength(5);
    expect(segmente.filter(s => s.classList.contains('auswertung-cpm__segment--aktiv')).map(s => s.className))
      .toEqual(['auswertung-cpm__segment auswertung-cpm__segment--guenstig auswertung-cpm__segment--aktiv']);
    expect(nb(el.querySelector('.auswertung-cpm').getAttribute('aria-label'))).toBe('Ist-CPM 26,78 €, Günstig');
  });

  it('Rechenweg im Titel mit den Kosten des Videos, ohne Einkauf', () => {
    expect(nb(zelle(25).querySelector('.auswertung-cpm').getAttribute('title'))).toBe('250 € Kosten ÷ 10.000 Aufrufe × 1.000');
    const geteilt = doc(renderCpmZelle(anteil(25, { kosten: 250, aufrufe: 10000, posts: 2 })));
    expect(nb(geteilt.querySelector('.auswertung-cpm').getAttribute('title')))
      .toBe('250 € Kosten ÷ 10.000 Aufrufe × 1.000, Kosten des Videos auf 2 Posts nach Aufrufen verteilt');
    expect(geteilt.innerHTML).not.toMatch(/\bEK\b|Einkauf/);
  });

  it('der Punkt liegt anteilig in seiner Stufe und bleibt in der Skala', () => {
    const links = (cpm) => parseFloat(zelle(cpm).querySelector('.auswertung-cpm__punkt').style.left);
    expect(links(0)).toBe(0);
    expect(links(25)).toBe(44);
    expect(links(40)).toBe(78);
    expect(links(1000)).toBe(156);
  });

  it('jede Stufe hat ihr Wort', () => {
    const wort = (cpm) => zelle(cpm).querySelector('.auswertung-cpm__wort').textContent;
    expect([11.09, 26.78, 40.63, 55.89, 76.78].map(wort)).toEqual(['Top', 'Günstig', 'Üblich', 'Teuer', 'Sehr teuer']);
  });

  it('ohne Wert „–“ mit dem Grund als Hinweis', () => {
    const leer = zelle(null);
    expect(leer.textContent.trim()).toBe('–');
    expect(leer.querySelector('.auswertung-cpm--leer').getAttribute('title')).toBe('keine Kosten am Video');
    expect(leer.querySelector('.auswertung-cpm__skala')).toBeNull();
    expect(zelle(null, { leer: 'noch keine bestätigten Zahlen' }).querySelector('.auswertung-cpm--leer').getAttribute('title'))
      .toBe('noch keine bestätigten Zahlen');
  });

  it('Kennzahl: volle Skala ohne Wort, Grenzen darunter, die der Stufe dunkel', () => {
    const el = doc(renderCpmKennzahl(36.41));
    expect(el.querySelector('.auswertung-cpm__wort')).toBeNull();
    expect(nb(el.querySelector('.auswertung-cpm-kennzahl').getAttribute('aria-label'))).toBe('Ist-CPM 36,41 €, Üblich');
    expect(el.querySelector('.auswertung-cpm__skala--voll .auswertung-cpm__segment--aktiv').classList.contains('auswertung-cpm__segment--ueblich')).toBe(true);
    const grenzen = [...el.querySelectorAll('.auswertung-cpm__grenze')];
    expect(grenzen.map(g => nb(g.textContent))).toEqual(['20 €', '30 €', '50 €', '60 €']);
    expect(grenzen.filter(g => g.classList.contains('auswertung-cpm__grenze--aktiv')).map(g => nb(g.textContent))).toEqual(['30 €', '50 €']);
    expect(grenzen[1].getAttribute('style')).toBe('--cpm-lage: 0.4000; --cpm-luecken: 3px');
    expect(renderCpmKennzahl(null)).toBe('');
  });

  it('Kennzahl: der Punkt liegt anteilig über die volle Breite', () => {
    const punkt = (cpm) => doc(renderCpmKennzahl(cpm)).querySelector('.auswertung-cpm__punkt').getAttribute('style');
    // 40 € = Mitte von Üblich (Stufe 3 von 5): 2,5 / 5 der Segmentbreite plus zwei Lücken davor
    expect(punkt(40)).toBe('--cpm-lage: 0.5000; --cpm-luecken: 4px');
    expect(punkt(0)).toBe('--cpm-lage: 0.0000; --cpm-luecken: 0px');
    expect(punkt(1000)).toBe('--cpm-lage: 1.0000; --cpm-luecken: 8px');
  });

  it('Status: Wort der Stufe mit dem Ton für den Gruppenkopf', () => {
    expect([11.09, 26.78, 40.63, 55.89, 76.78].map(w => cpmStatus(w))).toEqual([
      { text: 'Top', ton: 'erfolg' }, { text: 'Günstig', ton: 'erfolg' }, { text: 'Üblich', ton: 'warnung' },
      { text: 'Teuer', ton: 'fehler' }, { text: 'Sehr teuer', ton: 'fehler' }
    ]);
    expect(cpmStatus(null)).toBeNull();
    const tag = doc(renderCpmStatus(36.41)).querySelector('.status-badge');
    expect(tag.textContent).toBe('Üblich');
    expect(tag.classList.contains('kennzahl-gruppe__status--warnung')).toBe(true);
    expect(renderCpmStatus(undefined)).toBe('');
  });
});

describe('Ist-CPM mit eigener Ampel', () => {
  const eigen = cpmStufen([10, 25, 40, 45]);

  it('Zelle: Wort, Segment und Punkt folgen den Grenzen der Kampagne', () => {
    const el = zelle(26.78, { stufen: eigen });
    expect(el.querySelector('.auswertung-cpm__wort').textContent).toBe('Üblich');
    expect(el.querySelector('.auswertung-cpm__segment--aktiv').classList.contains('auswertung-cpm__segment--ueblich')).toBe(true);
    expect(nb(el.querySelector('.auswertung-cpm').getAttribute('aria-label'))).toBe('Ist-CPM 26,78 €, Üblich');
    expect(parseFloat(el.querySelector('.auswertung-cpm__punkt').style.left)).toBeCloseTo(punktLinks(26.78, eigen), 1);
  });

  it('Kennzahl: Grenzen zeigen die eigenen Werte, Status-Tag die eigene Stufe', () => {
    const el = doc(renderCpmKennzahl(36.41, eigen));
    expect([...el.querySelectorAll('[data-cpm-grenze-zahl]')].map(z => z.textContent)).toEqual(['10', '25', '40', '45']);
    expect([...el.querySelectorAll('.auswertung-cpm__grenze--aktiv')].map(g => g.dataset.cpmGrenze)).toEqual(['1', '2']);
    expect(cpmStatus(36.41, eigen)).toEqual({ text: 'Üblich', ton: 'warnung' });
    expect(cpmStatus(46, eigen)).toEqual({ text: 'Sehr teuer', ton: 'fehler' });
  });

  it('data-Attribute für die Bewegung: Wert, Wort, Punkt, Grenzen', () => {
    const el = zelle(26.78);
    expect(el.querySelector('.auswertung-cpm').dataset.cpmWert).toBe('26.78');
    expect(el.querySelector('[data-cpm-wort] > span').textContent).toBe('Günstig');
    expect(el.querySelector('[data-cpm-punkt]')).not.toBeNull();
    const kennzahl = doc(renderCpmKennzahl(36.41)).querySelector('.auswertung-cpm-kennzahl');
    expect(kennzahl.dataset.cpmWert).toBe('36.41');
    expect(kennzahl.querySelectorAll('[data-cpm-grenze]')).toHaveLength(4);
  });

  it('Lage und aktive Grenzen als reine Rechnung', () => {
    expect(kennzahlLage(40)).toEqual({ lage: 0.5, luecken: 4 });
    expect(kennzahlLage(40, eigen)).toEqual({ lage: 0.6, luecken: 4 });
    expect([...aktiveGrenzen(eigen, eigen[0])]).toEqual([0]);
    expect([...aktiveGrenzen(eigen, eigen[4])]).toEqual([3]);
  });
});
