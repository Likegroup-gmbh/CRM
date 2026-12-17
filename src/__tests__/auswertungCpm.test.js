// Ist-CPM der Auswertung: feste Stufen ohne Zielwert, gerechnet je Video mit seinen Kosten (VK) und
// bestätigten Posts. Läuft ein Video auf mehreren Posts, teilen sie sich die Kosten nach Aufrufen.

import { describe, expect, it } from 'vitest';
import { CPM_STUFEN, cpmPosition, cpmStufe, cpmStufen, istCpm, kostenJePost } from '../modules/auswertung/auswertungCpm.js';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import { modellDerKategorie } from '../modules/auswertung/auswertungKategorien.js';
import { renderTabellenGruppen } from '../modules/auswertung/auswertungTabelle.js';

const LEA = { id: 'c1', name: 'Lea Berg' };
const ADA = { id: 'c2', name: 'Ada Kern' };
const P1 = { id: 'p1', name: 'Produktion 1', linien: [] };
const P2 = { id: 'p2', name: 'Produktion 2', linien: [] };

const einheit = (id, { art = 'video', videoId = `v-${id}`, creator = LEA, produktion = P1 } = {}) => ({
  id: `${art}:${id}`, art, videoId, label: id, titel: id, erwartet: true, creator,
  produktion: { id: produktion.id, name: produktion.name }, linie: null, dateien: [], tags: { persona: [], ansatz: [], plattform: [] }
});
const post = (id, einheitId, views, { status = 'confirmed', plattform = 'ig_reel' } = {}) => ({
  id, einheitId, status, plattform, metrics: { views }
});
const byId = (einheiten) => new Map(einheiten.map(e => [e.id, e]));
const cpmVon = (posts, einheiten, kosten) => istCpm(posts, kostenJePost(posts, byId(einheiten), kosten));

describe('Stufen', () => {
  it('Grenzen gehören zur günstigeren Stufe', () => {
    expect(cpmStufe(0.5).key).toBe('top');
    expect(cpmStufe(20).key).toBe('top');
    expect(cpmStufe(20.01).key).toBe('guenstig');
    expect(cpmStufe(30).key).toBe('guenstig');
    expect(cpmStufe(30.01).key).toBe('ueblich');
    expect(cpmStufe(50).key).toBe('ueblich');
    expect(cpmStufe(60).key).toBe('teuer');
    expect(cpmStufe(60.01).key).toBe('sehr-teuer');
    expect(cpmStufe(900).key).toBe('sehr-teuer');
    expect(cpmStufe(null)).toBeNull();
    expect(cpmStufe(NaN)).toBeNull();
    expect(CPM_STUFEN.map(s => s.label)).toEqual(['Top', 'Günstig', 'Üblich', 'Teuer', 'Sehr teuer']);
  });

  it('Position: gleich breite Stufen, darin anteilig, über 80 € am Rand', () => {
    expect(cpmPosition(10)).toEqual({ index: 0, anteil: 0.5 });
    expect(cpmPosition(25)).toEqual({ index: 1, anteil: 0.5 });
    expect(cpmPosition(40)).toEqual({ index: 2, anteil: 0.5 });
    expect(cpmPosition(55)).toEqual({ index: 3, anteil: 0.5 });
    expect(cpmPosition(70)).toEqual({ index: 4, anteil: 0.5 });
    expect(cpmPosition(500)).toEqual({ index: 4, anteil: 1 });
    expect(cpmPosition(undefined)).toBeNull();
  });

  it('eigene Ampel: Grenzen inklusive, Bereiche als Text, Skala endet 20 € über der letzten Grenze', () => {
    const stufen = cpmStufen([18, 30, 70, 90]);
    expect(stufen.map(s => s.bis)).toEqual([18, 30, 70, 90, Infinity]);
    expect(stufen.map(s => s.bereich.replace(/\u00a0/g, ' '))).toEqual(['bis 18 €', 'über 18 bis 30 €', 'über 30 bis 70 €', 'über 70 bis 90 €', 'über 90 €']);
    expect(cpmStufe(18, stufen).key).toBe('top');
    expect(cpmStufe(18.01, stufen).key).toBe('guenstig');
    expect(cpmStufe(90, stufen).key).toBe('teuer');
    expect(cpmStufe(90.01, stufen).key).toBe('sehr-teuer');
    expect(cpmPosition(100, stufen)).toEqual({ index: 4, anteil: 0.5 });
    expect(cpmPosition(70, CPM_STUFEN)).toEqual({ index: 4, anteil: 0.5 });
  });

  it('ungültige Grenzen fallen auf den Standard zurück', () => {
    expect(cpmStufen(null).map(s => s.bis)).toEqual(CPM_STUFEN.map(s => s.bis));
    expect(cpmStufen([30, 20, 50, 60]).map(s => s.bis)).toEqual(CPM_STUFEN.map(s => s.bis));
    expect(cpmStufen([20, 30]).map(s => s.bis)).toEqual(CPM_STUFEN.map(s => s.bis));
  });

  it('das Modell trägt die Ampel der Kampagne', () => {
    const basis = { einheiten: [], posts: [], kostenJeVideo: {}, produktionen: [] };
    const standard = baueModell(basis, { ebene: 'kampagne' });
    expect(standard.cpmGrenzen).toEqual([20, 30, 50, 60]);
    expect(standard.cpmEigen).toBe(false);
    const eigen = baueModell({ ...basis, cpmGrenzen: [10, 25, 40, 45] }, { ebene: 'kampagne' });
    expect(eigen.cpmEigen).toBe(true);
    expect(eigen.cpmStufen.map(s => s.bis)).toEqual([10, 25, 40, 45, Infinity]);
  });
});

describe('Kosten je Post', () => {
  const einheiten = [
    einheit('a'),
    einheit('s', { art: 'story', videoId: 'v-a' }),
    einheit('b'),
    einheit('c')
  ];

  it('ein Video auf mehreren Posts: Kosten nach Aufrufen geteilt, jeder Post hat den CPM des Videos', () => {
    const posts = [post('p1', 'video:a', 8000), post('p2', 'story:s', 2000, { plattform: 'ig_story' })];
    const anteile = kostenJePost(posts, byId(einheiten), { 'v-a': 250 });
    expect(anteile.get('p1')).toMatchObject({ videoId: 'v-a', kosten: 200, aufrufe: 8000, cpm: 25 });
    expect(anteile.get('p2')).toMatchObject({ videoId: 'v-a', kosten: 50, aufrufe: 2000, cpm: 25 });
    expect(anteile.get('p1').video).toEqual({ kosten: 250, aufrufe: 10000, posts: 2 });
    expect(istCpm(posts, anteile)).toEqual({ kosten: 250, aufrufe: 10000, cpm: 25, videos: 1 });
  });

  it('Reel und Story als eigene Videos haben je ihren eigenen CPM', () => {
    const posts = [post('p1', 'video:a', 10000), post('p3', 'video:b', 2000, { plattform: 'ig_story' })];
    const anteile = kostenJePost(posts, byId(einheiten), { 'v-a': 300, 'v-b': 120 });
    expect(anteile.get('p1').cpm).toBe(30);
    expect(anteile.get('p3').cpm).toBe(60);
  });

  it('Videos ohne Kosten zählen weder in den Kosten noch in den Aufrufen', () => {
    const posts = [post('p1', 'video:a', 10000), post('p3', 'video:b', 90000)];
    expect(cpmVon(posts, einheiten, { 'v-a': 300 })).toEqual({ kosten: 300, aufrufe: 10000, cpm: 30, videos: 1 });
  });

  it('Posts ohne Bestätigung oder ohne Aufrufe zählen nicht', () => {
    const posts = [post('p1', 'video:a', 10000, { status: 'draft' }), post('p3', 'video:b', 0), post('p4', 'video:c', null)];
    expect(kostenJePost(posts, byId(einheiten), { 'v-a': 300, 'v-b': 100, 'v-c': 100 }).size).toBe(0);
    expect(cpmVon(posts, einheiten, { 'v-a': 300 })).toEqual({ kosten: null, aufrufe: null, cpm: null, videos: 0 });
  });

  it('summiert über Videos statt Einzel-CPMs zu mitteln', () => {
    const posts = [post('p1', 'video:a', 1000), post('p3', 'video:b', 99000)];
    // Einzeln 100 € und ~1,01 €, gemittelt 50,5 €; richtig ist 200 € ÷ 100.000 × 1.000 = 2 €
    expect(cpmVon(posts, einheiten, { 'v-a': 100, 'v-b': 100 }).cpm).toBeCloseTo(2, 6);
  });
});

describe('Ebenen, Kategorien und Tabelle', () => {
  const einheiten = [
    einheit('a', { produktion: P1 }),
    einheit('s', { art: 'story', videoId: 'v-a', produktion: P1 }),
    einheit('b', { produktion: P1, creator: ADA }),
    einheit('c', { produktion: P2 }),
    einheit('d', { produktion: P2, creator: ADA })
  ];
  const posts = [
    post('p1', 'video:a', 8000), post('p5', 'story:s', 2000, { plattform: 'ig_story' }),
    post('p2', 'video:b', 4000), post('p3', 'video:c', 30000, { plattform: 'tiktok' }), post('p4', 'video:d', 6000)
  ];
  const kostenJeVideo = { 'v-a': 200, 'v-b': 300, 'v-c': 400, 'v-d': 100 };
  const basis = { einheiten, posts, kostenJeVideo, produktionen: [P1, P2] };

  it('die Kampagne rechnet Summe Kosten ÷ Summe Aufrufe über beide Produktionen', () => {
    const p1 = baueModell(basis, { ebene: 'produktion', produktionId: 'p1' }).kennzahlen;
    const p2 = baueModell(basis, { ebene: 'produktion', produktionId: 'p2' }).kennzahlen;
    const kampagne = baueModell(basis, { ebene: 'kampagne' }).kennzahlen;
    expect(p1.kostenPro1000).toBeCloseTo((500 / 14000) * 1000, 6);
    expect(p2.kostenPro1000).toBeCloseTo((500 / 36000) * 1000, 6);
    expect(kampagne.kosten).toBeCloseTo(p1.kosten + p2.kosten, 6);
    expect(kampagne.kostenVideos).toBe(4);
    expect(kampagne.kostenPro1000).toBeCloseTo((1000 / 50000) * 1000, 6);
  });

  it('Kategorien nehmen den Anteil ihrer Posts, Stories ihren Teil der Videokosten', () => {
    const modell = baueModell(basis, { ebene: 'kampagne' });
    const stories = modellDerKategorie(modell, 'stories').kennzahlen;
    expect(stories.kosten).toBeCloseTo(40, 6);
    expect(stories.kostenPro1000).toBeCloseTo(20, 6);
    expect(modellDerKategorie(modell, 'tiktok').kennzahlen.kostenPro1000).toBeCloseTo((400 / 30000) * 1000, 6);
    expect(modellDerKategorie(modell, 'instagram').kennzahlen.kosten).toBeCloseTo(160 + 300 + 100, 6);
  });

  it('jede Zeile eines Creators hat ihren eigenen Ist-CPM', () => {
    const modell = baueModell(basis, { ebene: 'produktion', produktionId: 'p1' });
    const d = new DOMParser().parseFromString(`<table>${renderTabellenGruppen(modell, { zeigeKosten: true })}</table>`, 'text/html');
    const label = (id) => d.querySelector(`tr[data-post-id="${id}"] td.auswertung-tabelle__cpm .auswertung-cpm`)
      .getAttribute('aria-label').replace(/\u00a0/g, ' ');
    expect(label('p1')).toBe('Ist-CPM 20 €, Top');
    expect(label('p5')).toBe('Ist-CPM 20 €, Top');
    expect(label('p2')).toBe('Ist-CPM 75 €, Sehr teuer');
    expect(d.querySelectorAll('td.auswertung-tabelle__cpm[rowspan]')).toHaveLength(0);
    expect(renderTabellenGruppen(modell)).not.toContain('auswertung-tabelle__cpm');
  });
});
