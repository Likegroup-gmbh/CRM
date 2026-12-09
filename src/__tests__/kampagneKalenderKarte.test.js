import { describe, it, expect, vi } from 'vitest';
import { kalenderModell } from '../modules/kampagne/kampagneKalenderModell.js';
import { PRODUKTIONEN, ROWS } from './kampagneKalenderTestKit.js';

vi.mock('../core/icons/IconSystem.js', () => ({ icon: (name) => `<svg data-icon="${name}"></svg>` }));
vi.mock('../core/media/PosterCache.js', () => ({ peekPoster: () => null }));

const { karteHtml } = await import('../modules/kampagne/kampagneKalenderRender.js');

const modell = kalenderModell(ROWS, { produktionen: PRODUKTIONEN });
const eintrag = id => modell.eintraege.find(e => e.id === id);
const karte = (id, dichte) => {
  const el = document.createElement('div');
  el.innerHTML = karteHtml(eintrag(id), dichte);
  return el;
};
const text = (el, selektor) => el.querySelector(selektor)?.textContent;

describe('Kampagnen-Kalender: Karte', () => {
  it('Karte nennt Plattform, Typ und Video-Nr. aus dem Content-Format', () => {
    expect(text(karte('v1'), '.kk-karte__format')).toBe('Reel · UGC · Video 1');
    expect(karte('v1').querySelector('.kk-karte__format [data-icon]')).not.toBeNull();
    expect(text(karte('v2'), '.kk-karte__format')).toBe('TikTok · Video 2');
  });

  it('Kompakt zeigt neben dem Titel auch Creator und Plattform · Typ', () => {
    const kompakt = karte('v1', 'kompakt');
    expect(kompakt.querySelector('.kk-karte--kompakt')).not.toBeNull();
    expect(text(kompakt, '.kk-karte__titel')).toBe('Herbst-Look');
    expect(text(kompakt, '.kk-karte__creator')).toBe('Lea');
    expect(text(kompakt, '.kk-karte__format')).toBe('Reel · UGC · Video 1');
  });

  it('ohne Format steht nur die Video-Nr., mit Art ohne Plattform die Art', () => {
    expect(text(karte('v4'), '.kk-karte__format')).toBe('Video 2');
    expect(text(karte('v3'), '.kk-karte__format')).toBe('Unboxing · Video 1');
  });

  it('der volle Name steht im Markup, nichts wird gekürzt', () => {
    const lang = { ...eintrag('v1'), creator: 'Maximilian von Eschenbach-Rothenburg' };
    const el = document.createElement('div');
    el.innerHTML = karteHtml(lang, 'kompakt');
    expect(text(el, '.kk-karte__creator')).toBe('Maximilian von Eschenbach-Rothenburg');
  });
});
