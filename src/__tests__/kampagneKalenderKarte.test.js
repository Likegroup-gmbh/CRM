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
  it('Karte nennt Plattform und Typ aus dem Content-Format, ohne Video-Nr.', () => {
    expect(text(karte('v1'), '.kk-karte__format')).toBe('Reel · UGC');
    expect(karte('v1').querySelector('.kk-karte__format [data-icon]')).not.toBeNull();
    expect(text(karte('v2'), '.kk-karte__format')).toBe('TikTok');
  });

  it('Kompakt zeigt neben dem Titel auch Creator und Plattform · Typ', () => {
    const kompakt = karte('v1', 'kompakt');
    expect(kompakt.querySelector('.kk-karte--kompakt')).not.toBeNull();
    expect(text(kompakt, '.kk-karte__titel')).toBe('Herbst-Look');
    expect(text(kompakt, '.kk-karte__creator')).toBe('Lea');
    expect(text(kompakt, '.kk-karte__format')).toBe('Reel · UGC');
  });

  it('ohne Format keine Formatzeile, mit Art ohne Plattform die Art', () => {
    expect(karte('v4').querySelector('.kk-karte__format')).toBeNull();
    expect(text(karte('v3'), '.kk-karte__format')).toBe('Unboxing');
  });

  it('der Name verlinkt das Instagram-Profil, ohne Account bleibt er Text', () => {
    const el = document.createElement('div');
    el.innerHTML = karteHtml({ ...eintrag('v1'), instagramUrl: 'https://www.instagram.com/lea/' }, 'kompakt');
    const link = el.querySelector('.kk-karte__creator a');
    expect(link.textContent).toBe('Lea');
    expect(link.getAttribute('href')).toBe('https://www.instagram.com/lea/');
    expect(link.target).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(karte('v1').querySelector('a')).toBeNull();
  });

  it('der volle Name steht im Markup, nichts wird gekürzt', () => {
    const lang = { ...eintrag('v1'), creator: 'Maximilian von Eschenbach-Rothenburg' };
    const el = document.createElement('div');
    el.innerHTML = karteHtml(lang, 'kompakt');
    expect(text(el, '.kk-karte__creator')).toBe('Maximilian von Eschenbach-Rothenburg');
  });
});
