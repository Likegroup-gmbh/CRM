import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PRODUKTIONEN, ROWS } from './kampagneKalenderTestKit.js';

const { erzeugePdf, erzeugeReportPdf } = vi.hoisted(() => ({ erzeugePdf: vi.fn(), erzeugeReportPdf: vi.fn() }));
vi.mock('../modules/report-pdf/reportPdfJob.js', async (original) => ({ ...(await original()), erzeugePdf, erzeugeReportPdf }));

const { ladeKampagnenKalender } = vi.hoisted(() => ({ ladeKampagnenKalender: vi.fn() }));
vi.mock('../modules/kampagne/kampagneKalenderDaten.js', () => ({ ladeKampagnenKalender }));

const { AdminPage } = await import('../modules/admin/AdminPage.js');

const KAMPAGNEN = [{ id: 'k1', kampagnenname: 'Herbst', marke: { markenname: 'Telekom' }, unternehmen: null }];

let query;
function supabaseMock() {
  query = {
    select: vi.fn(() => query),
    order: vi.fn(() => query),
    limit: vi.fn(() => query),
    ilike: vi.fn(() => query),
    then: (resolve) => resolve({ data: KAMPAGNEN, error: null })
  };
  return { from: vi.fn(() => query) };
}

const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };
const root = () => window.content.querySelector('[data-pv-page]');
const vorschau = () => root().querySelector('[data-pv-vorschau]').srcdoc;
const klick = (sel) => root().querySelector(sel).click();
const stand = () => root().querySelector('[data-pv-stand]').textContent;

function setze(el, wert, typ = 'input') {
  el.value = String(wert);
  el.dispatchEvent(new Event(typ, { bubbles: true }));
}

describe('PDF-Vorlagen: Vorlage Kalender', () => {
  let page;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    erzeugePdf.mockReset();
    window.history.replaceState(null, '', '/admin/pdf-vorlagen');
    window.setHeadline = vi.fn();
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    window.content = document.createElement('div');
    document.body.appendChild(window.content);
    window.isAdmin = vi.fn(() => true);
    window.supabase = supabaseMock();
    page = new AdminPage();
  });

  afterEach(() => {
    page.destroy();
    window.content.remove();
    vi.useRealTimers();
  });

  it('Umschalter wechselt zwischen Auswertung und Kalender, die Auswertung behält ihren Stand', async () => {
    await page.init('pdf-vorlagen');
    setze(root().querySelector('[data-pv-anzahl]'), 3);
    vi.advanceTimersByTime(200);

    klick('[data-pv-vorlage-opt][data-value="kalender"]');
    expect(window.location.search).toBe('?vorlage=kalender');
    expect(root().querySelector('[data-pv-hinweis]').textContent).toContain('Kalender-PDF');
    expect(vorschau()).toContain('class="kp-raster');
    expect(vorschau()).toContain('November 2026');
    expect(root().querySelector('[data-pv-vorschau]').title).toBe('Vorschau Kalender');
    expect(stand()).toBe('22 Videos im Zeitraum');

    klick('[data-pv-vorlage-opt][data-value="report"]');
    expect(window.location.search).toBe('');
    expect((vorschau().match(/class="rp-kachel"/g) || []).length).toBe(3);
  });

  it('startet mit ?vorlage=kalender direkt im Kalender', async () => {
    window.history.replaceState(null, '', '/admin/pdf-vorlagen?vorlage=kalender');
    page = new AdminPage();
    await page.init('pdf-vorlagen');
    expect(root().querySelector('[data-pv-vorlage-opt][data-value="kalender"]').getAttribute('aria-checked')).toBe('true');
    expect(vorschau()).toContain('class="kp-raster');
  });

  it('Zurück und Weiter, Woche mit Karten oder Kompakt', async () => {
    window.history.replaceState(null, '', '/admin/pdf-vorlagen?vorlage=kalender');
    await page.init('pdf-vorlagen');
    klick('[data-pk-schritt="1"]');
    expect(root().querySelector('[data-pk-zeitraum]').textContent).toBe('Dezember 2026');
    expect(vorschau()).toContain('Dezember 2026');
    expect(stand()).toBe('0 Videos im Zeitraum');

    klick('[data-pk-schritt="-1"]');
    expect(root().querySelector('[data-pk-dichte]')).toBeNull();
    klick('[data-pk-modus-opt][data-value="woche"]');
    expect(root().querySelector('[data-pk-dichte]')).not.toBeNull();
    expect(root().querySelector('[data-pk-zeitraum]').textContent).toBe('2. Nov. – 8. Nov. 2026');
    expect(vorschau()).toContain('class="kp-raster kp-raster--karten"');
    klick('[data-pk-dichte-opt][data-value="kompakt"]');
    expect(vorschau()).toContain('class="kp-raster"');
  });

  it('Kampagne: lädt den Kalender, springt in den Zeitraum mit Videos und filtert nach Produktion', async () => {
    ladeKampagnenKalender.mockResolvedValue({ rows: ROWS, dateien: new Map(), produktionen: PRODUKTIONEN });
    window.history.replaceState(null, '', '/admin/pdf-vorlagen?vorlage=kalender');
    await page.init('pdf-vorlagen');
    klick('[data-pk-quelle-opt][data-value="kampagne"]');
    expect(vorschau()).toBe('');
    await flush();
    const optionen = [...root().querySelectorAll('[data-pk-kampagne] option')].map(o => o.textContent);
    expect(optionen).toEqual(['Kampagne wählen', 'Herbst · Telekom']);

    setze(root().querySelector('[data-pk-kampagne]'), 'k1', 'change');
    await flush();
    expect(ladeKampagnenKalender).toHaveBeenCalledWith('k1', { mitProduktionen: true });
    expect(root().querySelector('[data-pk-zeitraum]').textContent).toBe('November 2026');
    expect(stand()).toBe('4 Videos im Zeitraum');
    expect(vorschau()).toContain('Alle Produktionen');

    setze(root().querySelector('[data-pk-produktion]'), 'p2', 'change');
    expect(stand()).toBe('1 Video im Zeitraum');
    expect(vorschau()).toContain('AOC Winter · Herbst');
  });

  it('PDF erzeugen schickt Vorlage, View-Model und Dateinamen', async () => {
    erzeugePdf.mockResolvedValue({});
    window.history.replaceState(null, '', '/admin/pdf-vorlagen?vorlage=kalender');
    await page.init('pdf-vorlagen');
    klick('[data-pv-pdf]');
    await flush();
    expect(erzeugePdf).toHaveBeenCalledTimes(1);
    const auftrag = erzeugePdf.mock.calls[0][0];
    expect(auftrag.vorlage).toBe('kalender');
    expect(auftrag.vm.wochen).toHaveLength(6);
    expect(auftrag.dateiname).toBe('Kalender Herbst-Kampagne 2026 – November 2026.pdf');
    expect(root().querySelector('[data-pv-status]').textContent).toBe('PDF heruntergeladen.');
  });

  it('ohne gewählte Kampagne kein PDF', async () => {
    window.history.replaceState(null, '', '/admin/pdf-vorlagen?vorlage=kalender');
    await page.init('pdf-vorlagen');
    klick('[data-pk-quelle-opt][data-value="kampagne"]');
    await flush();
    klick('[data-pv-pdf]');
    await flush();
    expect(erzeugePdf).not.toHaveBeenCalled();
    expect(root().querySelector('[data-pv-status]').textContent).toBe('Erst eine Kampagne wählen.');
  });
});
