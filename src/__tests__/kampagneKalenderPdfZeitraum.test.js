import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PRODUKTIONEN, ROWS } from './kampagneKalenderTestKit.js';

vi.mock('../core/icons/IconSystem.js', () => ({ icon: () => '<svg></svg>' }));
vi.mock('../core/media/PosterCache.js', () => ({ getPoster: vi.fn(() => Promise.resolve(null)), peekPoster: () => null }));
vi.mock('../modules/kampagne/kampagneKalenderDaten.js', () => ({
  ladeKampagnenKalender: vi.fn(async () => ({ rows: ROWS.map(r => ({ ...r })), dateien: new Map() }))
}));

const { erzeugePdf } = vi.hoisted(() => ({ erzeugePdf: vi.fn() }));
vi.mock('../modules/report-pdf/reportPdfJob.js', async (orig) => ({ ...(await orig()), erzeugePdf }));

const { ladeKalenderKopf } = vi.hoisted(() => ({ ladeKalenderKopf: vi.fn() }));
vi.mock('../modules/kalender-pdf/kalenderPdfQuelle.js', async (orig) => ({ ...(await orig()), ladeKalenderKopf, kalenderPosterLinks: vi.fn() }));

const { createKampagneKalender } = await import('../modules/kampagne/kampagneKalender.js');
const { angezeigteSpanne } = await import('../modules/kampagne/kampagneKalenderPdfZeitraum.js');
const { tableSelect } = await import('../core/components/TableSelect.js');
const { CustomDatePicker } = await import('../core/components/CustomDatePicker.js');

const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };
const anzahl = vm => vm.wochen.flat().reduce((n, t) => n + t.eintraege.length, 0);

describe('Kalender-PDF: angezeigteSpanne', () => {
  it('Monat bzw. Woche, in der der Anker liegt', () => {
    expect(angezeigteSpanne({ modus: 'monat', anker: '2026-02-11' })).toEqual({ von: '2026-02-01', bis: '2026-02-28' });
    expect(angezeigteSpanne({ modus: 'woche', anker: '2026-12-18' })).toEqual({ von: '2026-12-14', bis: '2026-12-20' });
  });
});

describe('Kalender: PDF-Export mit Zeitraum', () => {
  let pane;
  let kal;
  const pop = () => pane.querySelector('.kk-popover--pdf');
  const q = sel => pop().querySelector(sel);
  const videos = () => q('[data-kk-pdf-videos]').textContent;
  const datei = () => q('[data-kk-pdf-datei]').textContent;
  const erstellen = () => q('[data-kk-pdf-erstellen]');
  const eigenZeilen = () => [...pop().querySelectorAll('[data-kk-pdf-eigen]')];

  function waehle(wert) {
    q('.kk-pdf__zeitraum .table-select__trigger').click();
    const item = document.querySelector(`.table-select__portal [data-value="${wert}"]`);
    item.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    item.click();
  }

  function tippe(id, text) {
    const input = q(`#${id}`);
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const escape = ziel => ziel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  async function oeffne(opts = {}) {
    kal = createKampagneKalender(pane, { kampagneId: 'k1', produktionen: PRODUKTIONEN, team: true, ...opts });
    kal.show();
    await vi.waitFor(() => expect(pane.querySelector('[data-kk-zaehler]').textContent).toContain('geplant'));
    pane.querySelector('[data-kk-pdf]').click();
    await flush();
  }

  beforeEach(() => {
    window.history.replaceState(null, '', '/kampagne/k1?sicht=kalender&datum=2026-11-01');
    window.toastSystem = { show: vi.fn() };
    erzeugePdf.mockReset().mockResolvedValue({});
    ladeKalenderKopf.mockReset().mockResolvedValue({ kampagne: { id: 'k1', kampagnenname: 'Herbst' }, kunde: null });
    pane = document.createElement('div');
    document.body.appendChild(pane);
  });

  afterEach(() => {
    kal?.destroy();
    tableSelect.closeAll();
    CustomDatePicker.closeActivePicker();
    document.body.innerHTML = '';
  });

  it('Auswahlfeld mit drei Optionen, Von und Bis erst bei „Eigener Zeitraum“', async () => {
    await oeffne();
    expect(q('.kk-pdf__zeitraum .table-select__label').textContent).toBe('November 2026 · Monat');
    expect([...pop().querySelectorAll('.table-select__panel .table-select__item-label')].map(l => l.textContent))
      .toEqual(['November 2026 · Monat', 'Gesamte Kampagne', 'Eigener Zeitraum']);
    expect(eigenZeilen().every(z => z.hidden)).toBe(true);
    expect(videos()).toBe('4 geplant');
  });

  it('„Gesamte Kampagne“: erstes bis letztes geplantes Video, Popover bleibt beim Klick ins Menü offen', async () => {
    await oeffne();
    waehle('kampagne');
    await flush();
    expect(pop()).not.toBeNull();
    expect(q('.kk-pdf__zeitraum .table-select__label').textContent).toBe('Gesamte Kampagne');
    expect(datei()).toBe('Kalender Herbst – 05.11.2026 bis 12.11.2026.pdf');

    erstellen().click();
    await flush();
    expect(pop()).toBeNull();
    const { vm, dateiname } = erzeugePdf.mock.calls[0][0];
    expect(vm.zeitraum).toBe('05.11.2026 bis 12.11.2026');
    expect(vm.wochen[0][0].iso).toBe('2026-10-26');
    expect(anzahl(vm)).toBe(4);
    expect(dateiname).toBe('Kalender Herbst – 05.11.2026 bis 12.11.2026.pdf');
  });

  it('„Gesamte Produktion“ im Videos-Tab mit Umfang Produktion', async () => {
    await oeffne({ scope: () => ({ umfang: 'auswahl', produktionId: 'p2', linieId: null, linieName: '' }) });
    const labels = [...pop().querySelectorAll('.table-select__panel .table-select__item-label')].map(l => l.textContent);
    expect(labels[1]).toBe('Gesamte Produktion');
  });

  it('„Eigener Zeitraum“: vorbelegt mit dem Monat, Zählung, Dateiname und Spanne im Panel folgen', async () => {
    await oeffne();
    waehle('eigen');
    await flush();
    expect(eigenZeilen().every(z => !z.hidden)).toBe(true);
    expect(q('#kk-pdf-von').value).toBe('01.11.2026');
    expect(q('#kk-pdf-bis').value).toBe('30.11.2026');
    expect(document.activeElement).toBe(q('#kk-pdf-von'));

    tippe('kk-pdf-bis', '10.11.2026');
    await flush();
    expect(videos()).toBe('3 geplant');
    expect(datei()).toBe('Kalender Herbst – 01.11.2026 bis 10.11.2026.pdf');
    const picker = q('#kk-pdf-bis').closest('[data-custom-datepicker]');
    expect(picker.dataset.rangeVon).toBe('2026-11-01');
    expect(picker.dataset.rangeBis).toBe('2026-11-10');
    expect(picker.dataset.min).toBe('2026-11-01');

    erstellen().click();
    await flush();
    const { vm } = erzeugePdf.mock.calls[0][0];
    expect(vm.zeitraum).toBe('01.11.2026 bis 10.11.2026');
    expect(anzahl(vm)).toBe(3);
  });

  it('ohne gültiges Bis gesperrt; Von nach Bis zieht Bis mit', async () => {
    await oeffne();
    waehle('eigen');
    await flush();

    tippe('kk-pdf-bis', '01.10.2026');
    await flush();
    expect(erstellen().disabled).toBe(true);
    expect(videos()).toBe('–');
    expect(datei()).toBe('');
    erstellen().click();
    expect(erzeugePdf).not.toHaveBeenCalled();

    tippe('kk-pdf-bis', '10.11.2026');
    tippe('kk-pdf-von', '15.11.2026');
    await flush();
    expect(CustomDatePicker.getValue(q('#kk-pdf-bis'))).toBe('2026-11-15');
    expect(erstellen().disabled).toBe(false);
    expect(videos()).toBe('0 geplant');
  });

  it('Escape schließt erst Menü bzw. Datumspanel, dann das Popover', async () => {
    await oeffne();
    q('.kk-pdf__zeitraum .table-select__trigger').click();
    expect(document.querySelector('.table-select__portal')).not.toBeNull();
    escape(document.activeElement || document.body);
    expect(document.querySelector('.table-select__portal')).toBeNull();
    expect(pop()).not.toBeNull();

    waehle('eigen');
    await flush();
    q('#kk-pdf-von').closest('[data-custom-datepicker]').querySelector('.custom-date-picker__trigger').click();
    expect(q('.custom-date-picker.is-open')).not.toBeNull();
    escape(q('#kk-pdf-von'));
    expect(q('.custom-date-picker.is-open')).toBeNull();
    expect(pop()).not.toBeNull();

    escape(q('#kk-pdf-von'));
    expect(pop()).toBeNull();
  });
});
