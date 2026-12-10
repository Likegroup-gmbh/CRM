import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../modules/report-pdf/reportPdfJob.js', () => ({
  dateinameFuer: (titel) => `Report-PDF ${titel}.pdf`,
  erzeugeReportPdf: vi.fn(() => Promise.resolve({ pfad: 'x.pdf', url: 'https://x.test/x.pdf' }))
}));
vi.mock('../modules/kalender-pdf/kalenderPdfQuelle.js', () => ({
  ladeKalenderKopf: vi.fn(() => Promise.resolve({ kampagne: { kampagnenname: 'Herbst' }, kunde: { name: 'Kunde', logoUrl: null } }))
}));
vi.mock('../modules/report-pdf/reportPdfQuelle.js', () => ({
  posterLinks: vi.fn(() => Promise.resolve(new Map()))
}));

const { erzeugeReportPdf } = await import('../modules/report-pdf/reportPdfJob.js');
const { baueModell } = await import('../modules/auswertung/auswertungModell.js');
const { neuerZustand, renderAnsicht } = await import('../modules/auswertung/auswertungAnsicht.js');
const { bindeAuswertungPdf } = await import('../modules/auswertung/auswertungPdf.js');

const PROD = { id: 'p1', name: 'Produktion 1', linien: [] };
const einheit = (id) => ({
  id, art: 'video', videoId: `v-${id}`, label: 'Video 1',
  creator: { id: `c-${id}`, name: `Creator ${id}` }, produktion: { id: PROD.id, name: PROD.name }, erwartet: true, dateien: []
});
const post = (id, einheitId, views) => ({ id, einheitId, plattform: 'ig_reel', status: 'confirmed', postedAt: '2026-11-03', metrics: { views } });

const modell = baueModell({
  einheiten: [einheit('a'), einheit('b')],
  posts: [post('p-a', 'a', 40000), post('p-b', 'b', 10000)],
  kostenJeVideo: { 'v-a': 800 },
  produktionen: [PROD],
  zielFuer: () => null
}, { ebene: 'produktion', produktionId: PROD.id });

const warte = () => new Promise(r => setTimeout(r, 0));

function aufbau({ zeigeKosten, team = true }) {
  const zustand = neuerZustand();
  const kontext = { team, zeigeKosten, unterreiter: team };
  document.body.innerHTML = renderAnsicht(modell, zustand, kontext);
  const root = document.querySelector('[data-auswertung]');
  const loese = bindeAuswertungPdf(root, { modell: () => modell, zustand, kontext, kampagneId: 'k1' });
  return { root, zustand, loese };
}

const knopf = () => document.querySelector('[data-auswertung-pdf]');
const popover = () => document.querySelector('.auswertung-pdf');
const werte = () => Object.fromEntries([...popover().querySelectorAll('.kk-pdf__zeile')].map(z => [z.querySelector('dt').textContent, z.querySelector('dd').textContent.trim()]));

describe('Auswertung: PDF-Export', () => {
  beforeEach(() => { erzeugeReportPdf.mockClear(); });
  afterEach(() => { document.body.innerHTML = ''; });

  it('öffnet das Popover mit der Sicht und dem Dateinamen', async () => {
    const { zustand, loese } = aufbau({ zeigeKosten: false });
    zustand.filter = { ...zustand.filter, creator: ['c-a'] };
    knopf().click();
    await warte();
    expect(knopf().getAttribute('aria-expanded')).toBe('true');
    expect(werte()).toEqual({ Ebene: 'Produktion 1', Kategorie: 'Gesamt', Filter: 'Creator: Creator a', 'Posts im PDF': '1 Post' });
    expect(popover().querySelector('[data-auswertung-pdf-datei]').textContent).toBe('Report-PDF Produktion 1.pdf');
    knopf().click();
    expect(popover()).toBeNull();
    loese();
  });

  it('mit Preis-Sicht: Ist-CPM vorgewählt und im PDF', async () => {
    const { loese } = aufbau({ zeigeKosten: true });
    knopf().click();
    expect(popover().querySelector('[data-auswertung-pdf-cpm]')).not.toBeNull();
    popover().querySelector('[data-auswertung-pdf-erstellen]').click();
    expect(popover()).toBeNull();
    expect(knopf().disabled).toBe(true);
    await warte();
    await warte();
    const { vm } = erzeugeReportPdf.mock.calls[0][0];
    expect(vm.mitCpm).toBe(true);
    expect(vm.titel).toBe('Produktion 1');
    expect(vm.untertitel).toBe('Herbst');
    expect(vm.kennzahlen.at(-1).label).toBe('Ist-CPM');
    expect(knopf().disabled).toBe(false);
    loese();
  });

  it('„Ohne“ nimmt den Ist-CPM raus; ohne Preis-Sicht gibt es ihn nie', async () => {
    let { loese } = aufbau({ zeigeKosten: true });
    knopf().click();
    popover().querySelector('[data-auswertung-pdf-cpm-opt][data-value="ohne"]').click();
    popover().querySelector('[data-auswertung-pdf-erstellen]').click();
    await warte();
    await warte();
    expect(erzeugeReportPdf.mock.calls[0][0].vm.mitCpm).toBeUndefined();
    loese();

    ({ loese } = aufbau({ zeigeKosten: false }));
    knopf().click();
    expect(popover().querySelector('[data-auswertung-pdf-cpm]')).toBeNull();
    popover().querySelector('[data-auswertung-pdf-erstellen]').click();
    await warte();
    await warte();
    expect(JSON.stringify(erzeugeReportPdf.mock.calls[1][0].vm)).not.toMatch(/cpm|€/i);
    loese();
  });

  it('Kunde: Ist-CPM wie im Team, der Hinweis nennt Kosten statt VK (ADR 0097)', async () => {
    const { loese } = aufbau({ zeigeKosten: true, team: false });
    knopf().click();
    expect(popover().querySelector('[data-auswertung-pdf-cpm]')).not.toBeNull();
    const hinweis = popover().querySelector('.kk-pdf__hinweis').textContent;
    expect(hinweis).toContain('Kosten je 1.000 Aufrufe');
    expect(hinweis).not.toContain('VK');
    popover().querySelector('[data-auswertung-pdf-erstellen]').click();
    await warte();
    await warte();
    expect(erzeugeReportPdf.mock.calls[0][0].vm.mitCpm).toBe(true);
    loese();
  });

  it('Kunde ohne Kosten-Sicht: Knopf und Popover ohne Ist-CPM und ohne Hinweis auf den Kunden', async () => {
    const { loese } = aufbau({ zeigeKosten: false, team: false });
    expect(knopf()).not.toBeNull();
    knopf().click();
    expect(popover().querySelector('[data-auswertung-pdf-cpm]')).toBeNull();
    expect(popover().querySelector('.kk-pdf__hinweis').textContent).toContain('Nur bestätigte Posts');
    expect(popover().querySelector('.kk-pdf__hinweis').textContent).not.toContain('geht an den Kunden');
    popover().querySelector('[data-auswertung-pdf-erstellen]').click();
    await warte();
    await warte();
    expect(erzeugeReportPdf).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(erzeugeReportPdf.mock.calls[0][0].vm)).not.toMatch(/cpm|€/i);
    loese();
  });

  it('ohne bestätigten Post in der Sicht ist „PDF erstellen“ gesperrt', () => {
    const { zustand, loese } = aufbau({ zeigeKosten: false });
    zustand.kategorie = 'tiktok';
    knopf().click();
    expect(werte()['Posts im PDF']).toBe('keine');
    expect(popover().querySelector('[data-auswertung-pdf-erstellen]').disabled).toBe(true);
    loese();
  });
});
