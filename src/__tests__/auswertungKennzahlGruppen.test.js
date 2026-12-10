// Kennzahlen der Auswertung auf der Kampagnenseite als Gruppen (Paper „Kennzahlen Entwurf 3“):
// Reichweite, Reaktionen, Wirkung & Kosten mit Balken je Plattform und Legende in der Werkzeugleiste.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import { anteileJeKategorie } from '../modules/auswertung/auswertungKategorien.js';
import { renderReport } from '../modules/auswertung/auswertungReport.js';
import { bindeAnsicht, neuerZustand, renderAnsicht } from '../modules/auswertung/auswertungAnsicht.js';

const einheit = (id, art = 'video') => ({
  id: `${art}:${id}`, art, label: `Hook ${id}`, titel: `Titel ${id}`, erwartet: true,
  produktion: { id: 'p1', name: 'Produktion 1' }, creator: { id: 'c1', name: 'Lea Berg' },
  dateien: [{ id: `${id}-916`, ratio: '9:16' }], tags: { persona: [], ansatz: [], plattform: [] }
});
const post = (id, einheitId, plattform, metrics) => ({ id, einheitId, plattform, status: 'confirmed', postedAt: '2026-11-01', metrics });

const einheiten = [einheit('a'), einheit('b', 'still'), einheit('c'), einheit('d', 'story')];
const posts = [
  post('p1', 'video:a', 'ig_reel', { views: 1000, likes: 100, reach: 800, avgWatchSec: 6 }),
  post('p2', 'still:b', 'ig_post', { views: 400, likes: 50, reach: 300 }),
  post('p3', 'video:c', 'tiktok', { views: 5000, likes: 400, comments: 30, shares: 20, saves: 50, avgWatchSec: 8 }),
  post('p4', 'story:d', 'ig_story', { views: 700, reach: 600, linkClicks: 25, stickerTaps: 9 })
];
const modell = () => baueModell({ einheiten, posts, kostenJeVideo: {}, produktionen: [{ id: 'p1', name: 'Produktion 1', linien: [] }] }, { ebene: 'produktion', produktionId: 'p1' });

const doc = html => new DOMParser().parseFromString(html, 'text/html');
const gruppe = (d, key) => d.querySelector(`[data-kennzahl-gruppe="${key}"]`);
const labels = el => [...el.querySelectorAll('.kennzahl__label > span')].map(l => l.textContent);

describe('Auswertung: Kennzahlen als Gruppen', () => {
  it('Aufrufe und Interaktionen je Plattform aus den bestätigten Posts', () => {
    expect(anteileJeKategorie(posts).map(a => [a.value, a.aufrufe, a.interaktionen])).toEqual([
      ['instagram', 1400, 150], ['tiktok', 5000, 500], ['stories', 700, 0]
    ]);
  });

  it('drei Gruppen mit Hauptwert und Nebenwerten, ohne Preis-Sicht führt Link-Klicks', () => {
    const d = doc(renderReport(modell(), { team: true, gruppiert: true }));
    expect(d.querySelector('.auswertung-stats')).toBeNull();
    expect([...d.querySelectorAll('.kennzahl-gruppe h3')].map(h => h.textContent)).toEqual(['Reichweite', 'Reaktionen', 'Wirkung & Kosten']);
    expect(labels(gruppe(d, 'reichweite'))).toEqual(['Aufrufe', 'Betrachter', 'Ø Wiedergabe']);
    expect(labels(gruppe(d, 'reaktionen'))).toEqual(['Interaktionen', 'Likes', 'Kommentare']);
    expect(labels(gruppe(d, 'wirkung'))).toEqual(['Link-Klicks', 'Sticker-Taps']);
    expect(gruppe(d, 'reichweite').querySelector('[data-count="aufrufe"]').dataset.countValue).toBe('7100');
  });

  it('mit Preis-Sicht führt Kosten pro 1.000 Aufrufe, ohne Kosten am Video leer mit Leertext', () => {
    const d = doc(renderReport(modell(), { team: true, gruppiert: true, zeigeKosten: true }));
    const wirkung = gruppe(d, 'wirkung');
    expect(labels(wirkung)).toEqual(['Kosten pro 1.000 Aufrufe', 'Link-Klicks', 'Sticker-Taps']);
    const kosten = wirkung.querySelector('.kennzahl--haupt .kennzahl__wert');
    expect(kosten.textContent).toBe('–');
    expect(kosten.classList.contains('auswertung-stat__leer')).toBe(true);
    expect(wirkung.querySelector('.kennzahl--haupt .kennzahl__sub').textContent).toBe('noch kein Video mit Kosten und Zahlen');
    expect(wirkung.querySelector('.kennzahl__zusatz')).toBeNull();
    expect(wirkung.querySelector('.kennzahl-gruppe__status')).toBeNull();
  });

  it('mit Kosten am Video: Stufe als Tag im Gruppenkopf, Skala über die volle Breite', () => {
    const mitEk = baueModell(
      { einheiten: einheiten.map(e => ({ ...e, videoId: e.id })), posts, kostenJeVideo: { 'video:c': 125 }, produktionen: [{ id: 'p1', name: 'Produktion 1', linien: [] }] },
      { ebene: 'produktion', produktionId: 'p1' }
    );
    // nur das TikTok (5.000 Aufrufe) hat Kosten: 125 € ÷ 5.000 × 1.000 = 25 €
    const d = doc(renderReport(mitEk, { team: true, gruppiert: true, zeigeKosten: true }));
    const haupt = gruppe(d, 'wirkung').querySelector('.kennzahl--haupt');
    expect(haupt.querySelector('[data-count="kosten"]').dataset.countValue).toBe('25');
    expect(haupt.querySelector('.kennzahl__sub').textContent.replace(/\u00a0/g, ' ')).toBe('125 € Kosten aus 1 Video');
    const tag = gruppe(d, 'wirkung').querySelector('.kennzahl-gruppe__kopf .kennzahl-gruppe__status');
    expect(tag.textContent).toBe('Günstig');
    expect(tag.classList.contains('kennzahl-gruppe__status--erfolg')).toBe(true);
    expect(haupt.querySelector('.auswertung-cpm__wort')).toBeNull();
    expect(haupt.querySelector('.kennzahl__zusatz .auswertung-cpm__skala--voll .auswertung-cpm__segment--aktiv').classList.contains('auswertung-cpm__segment--guenstig')).toBe(true);
    expect(haupt.querySelectorAll('.auswertung-cpm__grenze--aktiv')).toHaveLength(2);
  });

  it('Balken teilen Aufrufe und Interaktionen nach Plattform, Interaktionen je 100 Aufrufe', () => {
    const d = doc(renderReport(modell(), { team: true, gruppiert: true }));
    const aufrufe = gruppe(d, 'reichweite').querySelector('.kennzahl-balken');
    expect(aufrufe.getAttribute('aria-label')).toBe('Aufrufe je Plattform: Instagram 1,4K, TikTok 5,0K, Stories 700');
    expect([...aufrufe.children].map(t => t.style.flexBasis)).toEqual(['19.72%', '70.42%', '9.86%']);
    const reaktionen = gruppe(d, 'reaktionen');
    expect(reaktionen.querySelectorAll('.kennzahl-balken__teil')).toHaveLength(2);
    expect(reaktionen.querySelector('.kennzahl__balkentext--werte').textContent).toBe('150 · 500');
    expect(reaktionen.querySelector('.kennzahl--haupt .kennzahl__sub').textContent).toContain('9,2 je 100 Aufrufe');
  });
});

describe('Auswertung: Legende in der Werkzeugleiste der Kampagne', () => {
  let loese;
  afterEach(() => { loese?.(); document.body.innerHTML = ''; });

  it('zeigt die Aufrufe je Plattform über die ganze Ebene, auch in einer Kategorie', () => {
    const m = modell();
    const zustand = neuerZustand();
    const kontext = { team: true, zeigeKosten: false, unterreiter: false };
    document.body.innerHTML = renderAnsicht(m, zustand, kontext);
    const root = document.querySelector('[data-auswertung]');
    loese = bindeAnsicht(root, { modell: () => m, zustand, kontext, posterCache: new Map(), onAnsicht: vi.fn() });
    const legende = () => [...root.querySelectorAll('[data-auswertung-legende] li')].map(li => li.textContent);
    expect(legende()).toEqual(['Instagram 1,4K', 'TikTok 5,0K', 'Stories 700']);

    root.querySelector('[data-auswertung-kategorie-seg-opt][data-value="tiktok"]').click();
    expect(legende()).toEqual(['Instagram 1,4K', 'TikTok 5,0K', 'Stories 700']);
    expect(root.querySelectorAll('[data-kennzahl-gruppe="reichweite"] .kennzahl-balken__teil')).toHaveLength(1);
  });

  it('der Produktions-Tab (mit Unterreitern) behält Kacheln und hat keine Legende', () => {
    document.body.innerHTML = renderAnsicht(modell(), neuerZustand(), { team: true, unterreiter: true });
    expect(document.querySelector('.auswertung-stats')).not.toBeNull();
    expect(document.querySelector('[data-auswertung-legende]')).toBeNull();
  });
});
