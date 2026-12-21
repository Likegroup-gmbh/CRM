import { describe, it, expect } from 'vitest';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import { euro } from '../modules/auswertung/auswertungFormat.js';
import { reportPdfVm } from '../modules/report-pdf/reportPdfModell.js';
import { kachelMasse, renderReportPdf } from '../modules/report-pdf/reportPdfVorlage.js';
import { beispielVm } from '../modules/report-pdf/reportPdfQuelle.js';

const PROD = { id: 'p1', name: 'Produktion 1', linien: [] };

const einheit = (id) => ({
  id,
  art: 'video',
  videoId: `v-${id}`,
  label: 'Video 1',
  creator: { id: `c-${id}`, name: `Creator ${id}`, handle: `handle_${id}` },
  produktion: { id: PROD.id, name: PROD.name },
  linie: null,
  erwartet: true,
  dateien: [{ id: `d-${id}`, ratio: '9:16', item: { id: `d-${id}`, type: 'video' } }]
});

const post = (id, einheitId, plattform, views) => ({
  id, einheitId, dateiId: `d-${einheitId}`, plattform, status: 'confirmed', postedAt: '2026-11-03', accountHandle: null, metrics: { views }
});

// Video a: 1.000 € auf Reel (40.000) und TikTok (10.000) → 20 € je 1.000 Aufrufe; Video b ohne Kosten
function modell(kostenJeVideo = { 'v-a': 1000 }, cpmGrenzen = null) {
  const basis = {
    cpmGrenzen,
    einheiten: [einheit('a'), einheit('b')],
    posts: [post('p-reel', 'a', 'ig_reel', 40000), post('p-tt', 'a', 'tiktok', 10000), post('p-b', 'b', 'ig_reel', 5000)],
    kostenJeVideo,
    produktionen: [PROD],
    zielFuer: () => null
  };
  return baueModell(basis, { ebene: 'produktion', produktionId: PROD.id });
}

const dom = (html) => new DOMParser().parseFromString(html, 'text/html');

describe('Report-PDF: Ist-CPM', () => {
  it('Deckblatt: Ist-CPM als neunte Kennzahl, Σ Kosten ÷ Σ Aufrufe der Videos mit Kosten', () => {
    const vm = reportPdfVm(modell(), { mitCpm: true });
    expect(vm.mitCpm).toBe(true);
    expect(vm.kennzahlen).toHaveLength(9);
    expect(vm.kennzahlen.at(-1)).toEqual({
      label: 'Ist-CPM', wert: euro(20), stufe: { text: 'Top', ton: 'erfolg' }, sub: 'je 1.000 Aufrufe · aus 1 Video'
    });
  });

  it('Kachel: alle Posts eines Videos teilen CPM und Stufe, ohne Kosten „–“ ohne Stufe', () => {
    const vm = reportPdfVm(modell(), { mitCpm: true });
    const cpm = Object.fromEntries(vm.kacheln.map(k => [k.id, [k.cpm, k.cpmStufe?.text ?? null]]));
    expect(cpm).toEqual({ 'p-reel': [euro(20), 'Top'], 'p-tt': [euro(20), 'Top'], 'p-b': ['–', null] });
  });

  it('Stufe folgt den Grenzen der Auswertung: 55 € ist Teuer, Ton fehler', () => {
    const vm = reportPdfVm(modell({ 'v-a': 2750 }), { mitCpm: true });
    expect(vm.kennzahlen.at(-1).stufe).toEqual({ text: 'Teuer', ton: 'fehler' });
  });

  it('eigene Ampel der Kampagne: 20 € ist bei Grenzen 10/15/… Üblich, auf Deckblatt und Kachel', () => {
    const vm = reportPdfVm(modell({ 'v-a': 1000 }, [10, 15, 40, 60]), { mitCpm: true });
    expect(vm.kennzahlen.at(-1).stufe).toEqual({ text: 'Üblich', ton: 'warnung' });
    expect(vm.kacheln.find(k => k.id === 'p-reel').cpmStufe.text).toBe('Üblich');
  });

  it('nennt nie die Kostensumme oder den EK', () => {
    const text = JSON.stringify(reportPdfVm(modell(), { mitCpm: true }));
    expect(text).not.toContain(euro(1000));
    expect(text).not.toMatch(/kosten|verbrauch|budget|\bek\b/i);
  });

  it('ohne Video mit Kosten: Kennzahl „–“ mit Hinweis', () => {
    const vm = reportPdfVm(modell({}), { mitCpm: true });
    expect(vm.kennzahlen.at(-1)).toEqual({ label: 'Ist-CPM', wert: '–', stufe: null, sub: 'noch kein Video mit Zahlen' });
  });

  it('Vorlage: Kennzahlen 3 × 3, Zeile „Ist-CPM“ je Kachel, Poster dafür kürzer', () => {
    const mit = dom(renderReportPdf(reportPdfVm(modell(), { mitCpm: true })));
    expect(mit.querySelector('.rp-kennzahlen--3')).not.toBeNull();
    expect([...mit.querySelectorAll('.rp-kachel__cpm')].map(el => el.textContent)).toEqual([`Ist-CPMTop${euro(20)}`, `Ist-CPMTop${euro(20)}`, 'Ist-CPM–']);
    expect(kachelMasse(3, { mitCpm: true }).bild).toBe(90);
    expect(kachelMasse(6, { mitCpm: true })).toEqual(kachelMasse(6));

    const ohne = dom(renderReportPdf(reportPdfVm(modell())));
    expect(ohne.querySelector('.rp-kennzahlen--3')).toBeNull();
    expect(ohne.querySelectorAll('.rp-kachel__cpm')).toHaveLength(0);
    expect(ohne.querySelectorAll('.rp-tag')).toHaveLength(0);
  });

  it('Vorlage: Stufe als Tag links vom Preis, auf dem Deckblatt und in der Kachel', () => {
    const doc = dom(renderReportPdf(reportPdfVm(modell(), { mitCpm: true })));
    const deckblatt = [...doc.querySelectorAll('.rp-kennzahl__wert')].at(-1);
    expect(deckblatt.firstElementChild.matches('.rp-tag.rp-tag--erfolg')).toBe(true);
    expect(deckblatt.textContent).toBe(`Top${euro(20)}`);
    const kachel = doc.querySelector('.rp-kachel__cpm-wert');
    expect(kachel.firstElementChild.textContent).toBe('Top');
    expect(kachel.lastElementChild.textContent).toBe(euro(20));
  });

  it('Beispieldaten zeigen Werte und „–“', () => {
    const werte = beispielVm(8, { mitCpm: true }).kacheln.map(k => k.cpm);
    expect(werte.some(w => w !== '–')).toBe(true);
    expect(werte).toContain('–');
    expect(beispielVm(8).kacheln.every(k => !('cpm' in k))).toBe(true);
  });
});
