import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PRODUKTIONEN, ROWS, schalteProduktion } from './kampagneKalenderTestKit.js';

vi.mock('../core/icons/IconSystem.js', () => ({ icon: () => '<svg></svg>' }));
vi.mock('../core/media/PosterCache.js', () => ({ getPoster: vi.fn(() => Promise.resolve(null)), peekPoster: () => null }));
vi.mock('../modules/kampagne/kampagneKalenderDaten.js', () => ({
  ladeKampagnenKalender: vi.fn(async () => ({ rows: ROWS.map(r => ({ ...r })), dateien: new Map() }))
}));

const { erzeugePdf } = vi.hoisted(() => ({ erzeugePdf: vi.fn() }));
vi.mock('../modules/report-pdf/reportPdfJob.js', async (orig) => ({ ...(await orig()), erzeugePdf }));

const { ladeKalenderKopf, kalenderPosterLinks } = vi.hoisted(() => ({ ladeKalenderKopf: vi.fn(), kalenderPosterLinks: vi.fn() }));
vi.mock('../modules/kalender-pdf/kalenderPdfQuelle.js', async (orig) => ({ ...(await orig()), ladeKalenderKopf, kalenderPosterLinks }));

const { kalenderKopf, exportiereKalenderPdf } = await import('../modules/kalender-pdf/kalenderPdfExport.js');
const { kalenderModell } = await import('../modules/kampagne/kampagneKalenderModell.js');
const { createKampagneKalender } = await import('../modules/kampagne/kampagneKalender.js');

const KUNDE = { name: 'Telekom', logoUrl: null };
const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };
const modell = () => kalenderModell(ROWS, { produktionen: PRODUKTIONEN });
const anzahl = vm => vm.wochen.flat().reduce((n, t) => n + t.eintraege.length, 0);

describe('Kalender-PDF: Kopf', () => {
  it('ganze Kampagne, Produktion, Produktion mit Linie', () => {
    const kampagne = { kampagnenname: 'Herbst' };
    expect(kalenderKopf({ kampagne })).toEqual({ titel: 'Herbst', untertitel: 'Alle Produktionen' });
    expect(kalenderKopf({ kampagne, produktion: { name: 'AOC Winter' } })).toEqual({ titel: 'AOC Winter', untertitel: 'Herbst' });
    expect(kalenderKopf({ kampagne, produktion: { name: 'AOC Winter' }, linie: 'Reels' }).titel).toBe('AOC Winter · Reels');
  });
});

describe('Kalender-PDF: exportiereKalenderPdf', () => {
  beforeEach(() => {
    erzeugePdf.mockReset().mockResolvedValue({});
    kalenderPosterLinks.mockReset().mockResolvedValue(new Map([['v1', 'https://x/p.jpg']]));
  });

  it('druckt den Zeitraum mit Filtern als Vorlage „kalender“ samt Dateiname', async () => {
    await exportiereKalenderPdf({
      modell: modell(),
      ansicht: { modus: 'monat', anker: '2026-11-20', dichte: 'karten', ausgeblendet: new Set(['p2']) },
      kopf: { titel: 'Herbst', untertitel: 'Alle Produktionen' },
      kunde: KUNDE
    });
    const { vorlage, vm, dateiname } = erzeugePdf.mock.calls[0][0];
    expect(vorlage).toBe('kalender');
    expect(dateiname).toBe('Kalender Herbst – November 2026.pdf');
    expect(vm.dichte).toBe('kompakt');
    expect(anzahl(vm)).toBe(3);
    expect(vm.kunde).toEqual(KUNDE);
    expect(kalenderPosterLinks).not.toHaveBeenCalled();
  });

  it('holt Poster nur für die Kartenwoche', async () => {
    const m = kalenderModell(ROWS, { produktionen: PRODUKTIONEN, dateien: new Map([['v1', { id: 'a1' }]]) });
    await exportiereKalenderPdf({ modell: m, ansicht: { modus: 'woche', anker: '2026-11-05', dichte: 'karten' }, kopf: { titel: 'Herbst' } });
    expect(kalenderPosterLinks.mock.calls[0][0].map(e => e.id)).toEqual(['v1']);
    const { vm } = erzeugePdf.mock.calls[0][0];
    expect(vm.wochen[0].flatMap(t => t.eintraege).find(e => e.id === 'v1').posterUrl).toBe('https://x/p.jpg');
  });
});

describe('Kalender: Button PDF-Export', () => {
  let pane;
  let kal;
  const knopf = () => pane.querySelector('[data-kk-pdf]');
  const popover = () => pane.querySelector('.kk-popover--pdf');

  async function drucke() {
    knopf().click();
    await flush();
    popover().querySelector('[data-kk-pdf-erstellen]').click();
    await flush();
  }

  async function zeige(opts = {}) {
    kal = createKampagneKalender(pane, { kampagneId: 'k1', produktionen: PRODUKTIONEN, team: true, ...opts });
    kal.show();
    await vi.waitFor(() => expect(pane.querySelector('[data-kk-zaehler]').textContent).toContain('geplant'));
  }

  beforeEach(() => {
    window.history.replaceState(null, '', '/kampagne/k1?sicht=kalender&datum=2026-11-01');
    window.toastSystem = { show: vi.fn() };
    erzeugePdf.mockReset().mockResolvedValue({});
    ladeKalenderKopf.mockReset().mockResolvedValue({ kampagne: { id: 'k1', kampagnenname: 'Herbst' }, kunde: KUNDE });
    pane = document.createElement('div');
    document.body.appendChild(pane);
  });

  afterEach(() => {
    kal?.destroy();
    document.body.innerHTML = '';
  });

  it('das Popover zeigt, was ins PDF kommt, samt Dateiname', async () => {
    await zeige();
    schalteProduktion(pane, 'p2');
    knopf().click();
    await flush();
    const pop = popover();
    expect(pop.getAttribute('role')).toBe('dialog');
    expect(knopf().getAttribute('aria-expanded')).toBe('true');
    const werte = Object.fromEntries([...pop.querySelectorAll('.kk-pdf__zeile:not([hidden])')]
      .map(z => [z.querySelector('dt').textContent, (z.querySelector('.table-select__label') || z.querySelector('dd')).textContent]));
    expect(werte).toEqual({
      Zeitraum: 'November 2026 · Monat',
      Produktionen: '2 von 3 sichtbar',
      Suche: '–',
      'Videos im PDF': '3 geplant'
    });
    expect(pop.querySelector('[data-kk-pdf-datei]').textContent).toBe('Kalender Herbst – November 2026.pdf');
    expect(pane.querySelector('.kk-popover--produktionen')).toBeNull();
    knopf().click();
    expect(popover()).toBeNull();
    expect(erzeugePdf).not.toHaveBeenCalled();
  });

  it('„PDF erstellen“ druckt, was der Kalender zeigt, und sperrt den Knopf solange', async () => {
    let fertig;
    erzeugePdf.mockReturnValue(new Promise((resolve) => { fertig = resolve; }));
    await zeige();
    schalteProduktion(pane, 'p2');
    await drucke();
    expect(popover()).toBeNull();
    expect(knopf().disabled).toBe(true);
    expect(knopf().textContent).toBe('PDF wird erstellt …');
    knopf().click();
    expect(popover()).toBeNull();
    expect(ladeKalenderKopf).toHaveBeenCalledTimes(1);

    const { vm } = erzeugePdf.mock.calls[0][0];
    expect(vm.titel).toBe('Herbst');
    expect(vm.untertitel).toBe('Alle Produktionen');
    expect(vm.zeitraum).toBe('November 2026');
    expect(anzahl(vm)).toBe(3);
    fertig({});
    await flush();
    expect(knopf().disabled).toBe(false);
    expect(knopf().textContent).toBe('PDF-Export');
  });

  it('Umfang Produktion im Videos-Tab: Produktion und Linie im Titel, nur deren Videos', async () => {
    await zeige({ scope: () => ({ umfang: 'auswahl', produktionId: 'p2', linieId: null, linieName: 'Reels' }) });
    await drucke();
    const { vm } = erzeugePdf.mock.calls[0][0];
    expect(vm.titel).toBe('AOC Winter · Reels');
    expect(vm.untertitel).toBe('Herbst');
    expect(anzahl(vm)).toBe(1);
  });

  it('Fehler: Toast, Knopf wieder frei, der nächste Versuch lädt den Kopf neu', async () => {
    ladeKalenderKopf.mockRejectedValue(new Error('weg'));
    await zeige();
    await drucke();
    expect(window.toastSystem.show).toHaveBeenCalledWith('Kalender-PDF fehlgeschlagen: weg', 'error');
    expect(knopf().disabled).toBe(false);
    expect(erzeugePdf).not.toHaveBeenCalled();

    ladeKalenderKopf.mockResolvedValue({ kampagne: { id: 'k1', kampagnenname: 'Herbst' }, kunde: KUNDE });
    await drucke();
    expect(erzeugePdf).toHaveBeenCalledTimes(1);
  });
});
