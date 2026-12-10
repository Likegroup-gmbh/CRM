// Kategorien des Reports (ADR 0094): Gesamt, Instagram (Reels und Posts), TikTok, Stories.
// Eine Kategorie schneidet Modell, Kacheln und Tabelle zu; Gesamt bleibt das Modell selbst.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import {
  KATEGORIEN, kategorieWert, modellDerKategorie, offeneEinheitInKategorie, postInKategorie
} from '../modules/auswertung/auswertungKategorien.js';
import { renderReport } from '../modules/auswertung/auswertungReport.js';
import { renderTabellenGruppen } from '../modules/auswertung/auswertungTabelle.js';
import { bindeAnsicht, ersetzeInhalt, neuerZustand, renderAnsicht } from '../modules/auswertung/auswertungAnsicht.js';

const produktion = { id: 'p1', name: 'Produktion 1', linien: [] };

const einheit = (id, art = 'video', creator = { id: 'c1', name: 'Lea Berg' }) => ({
  id: `${art}:${id}`, art, videoId: `v-${id}`, label: `Hook ${id}`, titel: `Titel ${id}`, erwartet: true,
  produktion: { id: 'p1', name: 'Produktion 1' }, creator,
  dateien: [{ id: `${id}-916`, ratio: '9:16' }], tags: { persona: [], ansatz: [], plattform: [] }
});

const post = (id, einheitId, plattform, metrics, extra = {}) => ({
  id, einheitId, plattform, status: 'confirmed', postedAt: '2026-11-01', metrics, ...extra
});

const ADA = { id: 'c2', name: 'Ada Kern' };

// Reel (Lea), Post (Ada), TikTok (Lea), Story (Ada), TikTok-Entwurf (Ada), dazu ein Video und eine Story ohne Post
const einheiten = [
  einheit('a'), einheit('b', 'still', ADA), einheit('c'), einheit('d', 'story', ADA), einheit('e', 'video', ADA),
  einheit('f'), einheit('g', 'story', ADA)
];
const posts = [
  post('p1', 'video:a', 'ig_reel', { views: 1000, likes: 100, reach: 800, avgWatchSec: 6 }),
  post('p2', 'still:b', 'ig_post', { views: 400, likes: 50, reach: 300 }),
  post('p3', 'video:c', 'tiktok', { views: 5000, likes: 400, comments: 30, shares: 20, saves: 50, avgWatchSec: 8 }),
  post('p4', 'story:d', 'ig_story', { views: 700, reach: 600, linkClicks: 25, stickerTaps: 9 }),
  post('p5', 'video:e', 'tiktok', { views: 90 }, { status: 'draft' })
];

const basis = (kostenJeVideo = {}) => baueModell(
  { einheiten, posts, kostenJeVideo, produktionen: [produktion] },
  { ebene: 'produktion', produktionId: 'p1' }
);

const ids = (liste) => liste.map(p => p.id);
const doc = (html) => new DOMParser().parseFromString(html, 'text/html');
const kachel = (html, label) => [...doc(html).querySelectorAll('.auswertung-stat')]
  .find(k => k.querySelector('.budget-tab__stat-label').firstChild.textContent === label);

describe('Kategorien', () => {
  it('Gesamt, Instagram, TikTok und Stories in dieser Reihenfolge', () => {
    expect(KATEGORIEN.map(k => k.label)).toEqual(['Gesamt', 'Instagram', 'TikTok', 'Stories']);
  });

  it('unbekannte Werte fallen auf Gesamt zurück', () => {
    expect(kategorieWert('tiktok')).toBe('tiktok');
    expect(kategorieWert('youtube')).toBe('gesamt');
    expect(kategorieWert(null)).toBe('gesamt');
  });

  it('Instagram sind Reels und Posts, Stories zählen nicht dazu', () => {
    expect(postInKategorie({ plattform: 'ig_reel' }, 'instagram')).toBe(true);
    expect(postInKategorie({ plattform: 'ig_post' }, 'instagram')).toBe(true);
    expect(postInKategorie({ plattform: 'ig_story' }, 'instagram')).toBe(false);
    expect(postInKategorie({ plattform: 'ig_story' }, 'stories')).toBe(true);
    expect(postInKategorie({ plattform: 'tiktok' }, 'instagram')).toBe(false);
    expect(postInKategorie({ plattform: 'youtube' }, 'gesamt')).toBe(true);
  });

  it('eine Einheit ohne Post gehört nur bei Stories in eine Kategorie, sonst in Gesamt', () => {
    expect(offeneEinheitInKategorie({ art: 'story' }, 'stories')).toBe(true);
    expect(offeneEinheitInKategorie({ art: 'video' }, 'stories')).toBe(false);
    expect(offeneEinheitInKategorie({ art: 'story' }, 'tiktok')).toBe(false);
    expect(offeneEinheitInKategorie({ art: 'video' }, 'gesamt')).toBe(true);
  });
});

describe('Modell einer Kategorie', () => {
  it('Gesamt ist das Modell selbst', () => {
    const modell = basis();
    expect(modellDerKategorie(modell, 'gesamt')).toBe(modell);
  });

  it('Instagram: nur Reels und Posts, Kennzahlen daraus, Entwürfe anderer Plattformen weg', () => {
    const m = modellDerKategorie(basis(), 'instagram');
    expect(ids(m.posts)).toEqual(['p1', 'p2']);
    expect(m.kennzahlen).toMatchObject({ anzahl: 2, aufrufe: 1400, likes: 150, reach: 1100, kategorie: 'instagram' });
    expect(m.kategorieLabel).toBe('Instagram');
    expect(m.pruefen).toEqual([]);
    expect(m.fehlend).toEqual([]);
    expect(m.fortschritt).toMatchObject({ bestaetigt: 2, pruefen: 0, fehlt: 0, offen: 0 });
    expect(m.einheiten.map(e => e.id)).toEqual(['video:a', 'still:b']);
  });

  it('TikTok: Posts und Entwurf, Geteilt und Gespeichert zählen in die Interaktionen', () => {
    const m = modellDerKategorie(basis(), 'tiktok');
    expect(ids(m.posts)).toEqual(['p3', 'p5']);
    expect(ids(m.pruefen)).toEqual(['p5']);
    expect(m.kennzahlen).toMatchObject({ anzahl: 1, aufrufe: 5000, interaktionen: 500, wiedergabe: 8, reach: null });
    expect(m.fortschritt).toMatchObject({ bestaetigt: 1, pruefen: 1, fehlt: 0, offen: 1 });
  });

  it('Stories: Story-Posts und Story-Einheiten ohne Post auf „Fehlt“, aber kein Video', () => {
    const m = modellDerKategorie(basis(), 'stories');
    expect(ids(m.posts)).toEqual(['p4']);
    expect(m.fehlend.map(e => e.id)).toEqual(['story:g']);
    expect(m.kennzahlen).toMatchObject({ aufrufe: 700, linkKlicks: 25, stickerTaps: 9 });
    expect(m.fortschritt).toMatchObject({ bestaetigt: 1, fehlt: 1, offen: 1 });
  });

  it('Gesamt zählt weiter alles, die Kategorien ändern das Modell nicht', () => {
    const modell = basis();
    modellDerKategorie(modell, 'tiktok');
    expect(modell.posts).toHaveLength(5);
    expect(modell.kennzahlen.aufrufe).toBe(7100);
    expect(modell.fehlend.map(e => e.id)).toEqual(['video:f', 'story:g']);
  });
});

describe('Report einer Kategorie', () => {
  it('Kacheln und Tabelle zeigen nur die Kategorie', () => {
    const html = renderReport(basis(), { team: true, kategorie: 'tiktok' });
    expect(kachel(html, 'Aufrufe').querySelector('[data-count="aufrufe"]').dataset.countValue).toBe('5000');
    const zeilen = renderTabellenGruppen(modellDerKategorie(basis(), 'tiktok'), { team: true });
    expect(zeilen).toContain('data-post-id="p3"');
    expect(zeilen).toContain('data-auswertung-erfassen="p5"');
    expect(zeilen).not.toContain('data-post-id="p1"');
    expect(zeilen).not.toContain('data-post-id="p4"');
    expect(zeilen).not.toContain('video:f');
  });

  it('Gesamt bleibt, wie es war', () => {
    const html = renderReport(basis(), { team: true });
    expect(kachel(html, 'Aufrufe').querySelector('[data-count="aufrufe"]').dataset.countValue).toBe('7100');
    expect(renderReport(basis(), { team: true, kategorie: 'gesamt' })).toBe(html);
  });

  it('Kosten pro 1.000 Aufrufe je Kategorie aus den Videos ihrer Posts, das Ziel bleibt in Gesamt', () => {
    // Reel 100 € bei 1.000 Aufrufen, TikTok 250 € bei 5.000, Post und Story ohne Kosten
    const kosten = { 'v-a': 100, 'v-c': 250 };
    const wert = (html) => kachel(html, 'Kosten pro 1.000 Aufrufe').querySelector('[data-count="kosten"]')?.dataset.countValue;
    expect(Number(wert(renderReport(basis(kosten), { team: true, zeigeKosten: true })))).toBeCloseTo(350 / 6, 6);
    expect(wert(renderReport(basis(kosten), { team: true, zeigeKosten: true, kategorie: 'instagram' }))).toBe('100');

    const tiktok = renderReport(basis(kosten), { team: true, zeigeKosten: true, kategorie: 'tiktok' });
    expect(wert(tiktok)).toBe('50');
    expect(tiktok).not.toContain('summary-progress');
    const zelle = doc(tiktok).querySelector('tr[data-post-id="p3"] td.auswertung-tabelle__cpm .auswertung-cpm');
    expect(zelle.getAttribute('aria-label').replace(/\u00a0/g, ' ')).toBe('Ist-CPM 50 €, Üblich');

    const stories = kachel(renderReport(basis(kosten), { team: true, zeigeKosten: true, kategorie: 'stories' }), 'Kosten pro 1.000 Aufrufe');
    expect(stories.querySelector('[data-count]')).toBeNull();
    expect(stories.querySelector('.budget-tab__stat-sub').textContent).toBe('noch kein Video mit Kosten und Zahlen');
  });

  it('eine Kategorie ohne Posts zeigt Kacheln mit „–“ und einen Hinweis statt des Leerzustands', () => {
    const nurReel = baueModell(
      { einheiten: [einheit('a')], posts: [posts[0]], kostenJeVideo: {}, produktionen: [produktion] },
      { ebene: 'produktion', produktionId: 'p1' }
    );
    const html = renderReport(nurReel, { team: true, kategorie: 'tiktok' });
    expect(html).not.toContain('Noch keine Zahlen');
    expect(kachel(html, 'Aufrufe').querySelector('.auswertung-stat__leer').textContent).toBe('–');
    expect(html).toContain('Noch keine Posts in TikTok.');
  });

  it('der Rang zählt je Kategorie', () => {
    const zwei = baueModell({
      einheiten: [einheit('a'), einheit('b', 'video', ADA)],
      posts: [post('t1', 'video:a', 'tiktok', { views: 10 }), post('t2', 'video:b', 'tiktok', { views: 90 }), post('r1', 'video:a', 'ig_reel', { views: 5000 })],
      kostenJeVideo: {},
      produktionen: [produktion]
    }, { ebene: 'produktion', produktionId: 'p1' });
    // Lea führt mit Reel und TikTok (5.010 Aufrufe), auf TikTok allein führt Ada (90 gegen 10)
    const reihenfolge = (html) => [...html.matchAll(/data-post-id="(\w+)"/g)].map(m => m[1]);
    expect(reihenfolge(renderTabellenGruppen(zwei))).toEqual(['r1', 't1', 't2']);
    const tiktok = renderTabellenGruppen(modellDerKategorie(zwei, 'tiktok'));
    expect(reihenfolge(tiktok)).toEqual(['t2', 't1']);
    const raenge = [...doc(`<table>${tiktok}</table>`).querySelectorAll('td.auswertung-tabelle__rang')].map(td => td.textContent.trim());
    expect(raenge).toEqual(['1', '2']);
  });
});

describe('Umschalter in der Ansicht', () => {
  let loese;
  let root;
  afterEach(() => { loese?.(); root?.remove(); });

  function montiere(teil = {}) {
    const modell = basis();
    const zustand = neuerZustand(teil);
    const kontext = { team: true, zeigeKosten: false, unterreiter: false };
    root = document.createElement('div');
    root.innerHTML = renderAnsicht(modell, zustand, kontext);
    document.body.append(root);
    const wurzel = root.querySelector('[data-auswertung]');
    const onKategorie = vi.fn();
    loese = bindeAnsicht(wurzel, { modell: () => modell, zustand, kontext, posterCache: new Map(), onAnsicht: vi.fn(), onKategorie });
    return { modell, zustand, kontext, wurzel, onKategorie };
  }

  const aufrufe = (wurzel) => wurzel.querySelector('[data-count="aufrufe"]')?.dataset.countValue;
  const option = (wurzel, wert) => wurzel.querySelector(`[data-auswertung-kategorie-seg-opt][data-value="${wert}"]`);

  it('zeigt vier Optionen mit Gesamt gewählt, Kacheln und Tabelle über alle Posts', () => {
    const { wurzel } = montiere();
    const optionen = [...wurzel.querySelectorAll('[data-auswertung-kategorie-seg-opt]')];
    expect(optionen.map(o => o.textContent.trim())).toEqual(['Gesamt', 'Instagram', 'TikTok', 'Stories']);
    expect(optionen.find(o => o.getAttribute('aria-checked') === 'true').dataset.value).toBe('gesamt');
    expect(aufrufe(wurzel)).toBe('7100');
  });

  it('ein Klick schneidet Kacheln und Tabelle zu und meldet die Kategorie', () => {
    const { wurzel, zustand, onKategorie } = montiere();
    option(wurzel, 'tiktok').click();
    expect(zustand.kategorie).toBe('tiktok');
    expect(onKategorie).toHaveBeenCalledWith('tiktok');
    expect(aufrufe(wurzel)).toBe('5000');
    expect(wurzel.querySelector('tr[data-post-id="p3"]')).not.toBeNull();
    expect(wurzel.querySelector('tr[data-post-id="p1"]')).toBeNull();
    expect(option(wurzel, 'tiktok').getAttribute('aria-checked')).toBe('true');

    option(wurzel, 'gesamt').click();
    expect(aufrufe(wurzel)).toBe('7100');
    expect(onKategorie).toHaveBeenLastCalledWith('gesamt');
  });

  it('ein Start in einer Kategorie zeigt sie gewählt; Sortieren bleibt innerhalb der Kategorie', () => {
    const { wurzel } = montiere({ kategorie: 'tiktok' });
    expect(option(wurzel, 'tiktok').getAttribute('aria-checked')).toBe('true');
    expect(aufrufe(wurzel)).toBe('5000');
    const umschalter = wurzel.querySelector('[data-auswertung-kategorien]');

    wurzel.querySelector('th[data-sort="likes"]').click();
    const tabelle = wurzel.querySelector('[data-auswertung-table]');
    expect(tabelle.querySelector('tr[data-post-id="p3"]')).not.toBeNull();
    expect(tabelle.querySelector('tr[data-post-id="p1"]')).toBeNull();
    expect(wurzel.querySelector('[data-auswertung-kategorien]')).toBe(umschalter);
  });

  it('in Erfassen ist der Umschalter versteckt und kommt mit dem Report zurück', () => {
    const { modell, zustand, kontext, wurzel } = montiere();
    const leiste = wurzel.querySelector('[data-auswertung-kategorien]');
    expect(leiste.hidden).toBe(false);

    zustand.ansicht = 'erfassen';
    ersetzeInhalt(wurzel, modell, zustand, kontext, { posterCache: new Map() });
    expect(leiste.hidden).toBe(true);

    zustand.ansicht = 'report';
    ersetzeInhalt(wurzel, modell, zustand, kontext, { posterCache: new Map() });
    expect(leiste.hidden).toBe(false);
  });

  it('startet der Report in Erfassen, ist der Umschalter von Anfang an versteckt', () => {
    const { wurzel } = montiere({ ansicht: 'erfassen' });
    expect(wurzel.querySelector('[data-auswertung-kategorien]').hidden).toBe(true);
  });
});
