import { describe, it, expect } from 'vitest';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import { filterText, pdfKopf, pdfModell } from '../modules/auswertung/auswertungPdfModell.js';
import { renderTabelle } from '../modules/auswertung/auswertungTabelle.js';

const PROD = { id: 'p1', name: 'Produktion 1', linien: [] };
const KAMPAGNE = { kampagnenname: 'Herbst' };

const einheit = (id) => ({
  id,
  art: 'video',
  videoId: `v-${id}`,
  label: 'Video 1',
  creator: { id: `c-${id}`, name: `Creator ${id}`, handle: `handle_${id}` },
  produktion: { id: PROD.id, name: PROD.name },
  linie: null,
  erwartet: true,
  dateien: []
});

const post = (id, einheitId, plattform, views) => ({
  id, einheitId, plattform, status: 'confirmed', postedAt: '2026-11-03', metrics: { views }
});

// a: 1.000 € auf Reel 40.000 + TikTok 10.000 (20 €), b: 500 € auf Reel 10.000 (50 €)
function modell(ebene = 'produktion') {
  const basis = {
    einheiten: [einheit('a'), einheit('b')],
    posts: [post('p-reel', 'a', 'ig_reel', 40000), post('p-tt', 'a', 'tiktok', 10000), post('p-b', 'b', 'ig_reel', 10000)],
    kostenJeVideo: { 'v-a': 1000, 'v-b': 500 },
    produktionen: [PROD],
    zielFuer: () => null
  };
  return baueModell(basis, { ebene, produktionId: PROD.id });
}

describe('Auswertung: was der PDF-Export druckt', () => {
  it('ohne Kategorie und Filter das Modell selbst', () => {
    const m = modell();
    expect(pdfModell(m, { kategorie: 'gesamt', filter: { creator: [], ansatz: [], plattform: [] } })).toBe(m);
  });

  it('Filter schneidet Posts und rechnet Kennzahlen samt Ist-CPM neu', () => {
    const m = pdfModell(modell(), { filter: { creator: ['c-b'] } });
    expect(m.posts.map(p => p.id)).toEqual(['p-b']);
    expect(m.kennzahlen.aufrufe).toBe(10000);
    expect(m.kennzahlen.kostenPro1000).toBe(50);
  });

  it('Kategorie und Filter zusammen; der CPM bleibt der des Videos', () => {
    const tiktok = pdfModell(modell(), { kategorie: 'tiktok' });
    expect(tiktok.posts.map(p => p.id)).toEqual(['p-tt']);
    expect(tiktok.kennzahlen.kostenPro1000).toBeCloseTo(20);
    const insta = pdfModell(modell(), { kategorie: 'instagram', filter: { creator: ['c-a'] } });
    expect(insta.posts.map(p => p.id)).toEqual(['p-reel']);
  });

  it('Filter-Text fürs Popover', () => {
    const m = modell();
    expect(filterText(m, {})).toBe('–');
    expect(filterText(m, { filter: { creator: ['c-a'] } })).toBe('Creator: Creator a');
    expect(filterText(m, { filter: { creator: ['c-a'], plattform: ['ig_reel', 'tiktok'] } })).toBe('Creator: Creator a · Plattform: 2 von 2');
  });

  it('Kopf: Produktion mit Kampagne darunter, Kampagne mit „Gesamte Kampagne“, Kategorie im Untertitel', () => {
    expect(pdfKopf(modell(), { kampagne: KAMPAGNE })).toEqual({ titel: 'Produktion 1', untertitel: 'Herbst' });
    expect(pdfKopf(modell(), { kampagne: KAMPAGNE, kategorie: 'tiktok' })).toEqual({ titel: 'Produktion 1', untertitel: 'Herbst · TikTok' });
    expect(pdfKopf(modell('kampagne'), { kampagne: KAMPAGNE })).toEqual({ titel: 'Herbst', untertitel: 'Gesamte Kampagne' });
  });

  it('Knopf „PDF-Export“ rechts neben den Filtern, für Team und Kunde', () => {
    const div = document.createElement('div');
    div.innerHTML = renderTabelle(modell(), { team: true });
    const aktionen = div.querySelector('.auswertung-posts__aktionen');
    expect(aktionen.lastElementChild.matches('[data-auswertung-pdf]')).toBe(true);
    expect(aktionen.querySelector('.auswertung-filter')).not.toBeNull();
    div.innerHTML = renderTabelle(modell(), { team: false });
    expect(div.querySelector('.auswertung-posts__aktionen').lastElementChild.matches('[data-auswertung-pdf]')).toBe(true);
  });
});
