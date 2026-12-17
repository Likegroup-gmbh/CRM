import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StakeholderOverviewPage, elapsedRatio, groupRowsByKundeMarke } from '../modules/stakeholder/kern/StakeholderOverviewPage.js';
import { calculateMonatsauswertung } from '../core/budget/monatsauswertung.js';
import { calculateRechnungsstatus } from '../core/budget/rechnungsstatus.js';
import { invalidateDashboard } from '../modules/stakeholder/daten/dashboardLoad.js';
import { influencerOffenesCreatorBudget } from '../modules/stakeholder/daten/stakeholderOverviewData.js';

// Jede Page bindet document-weite Listener und rendert in das globale
// window.content. Ohne Cleanup reagieren Pages aus frueheren Tests auf
// Events spaeterer Tests und ueberschreiben deren DOM. Deshalb zentral
// registrieren und nach jedem Test zerstoeren.
const createdPages = [];
function createPage() {
  const page = new StakeholderOverviewPage();
  createdPages.push(page);
  return page;
}

function createMockSupabase({ auftraege = [], blocks = [], kampagnen = [], kooperationen = [], videos = [], details = [], unternehmen = [], rechnungen = [], teilrechnungen = [], berichtsstaende = [], berichtsstandById = null, onBerichtsstandInsert = null } = {}) {
  const tableData = {
    auftrag: { data: auftraege, error: null },
    auftrag_kampagnenart_blocks: { data: blocks, error: null },
    kampagne: { data: kampagnen, error: null },
    kooperationen: { data: kooperationen, error: null },
    kooperation_videos: { data: videos, error: null },
    auftrag_details: { data: details, error: null },
    unternehmen: { data: unternehmen, error: null },
    rechnung: { data: rechnungen, error: null },
    auftrag_teilrechnung: { data: teilrechnungen, error: null }
  };

  // fetchAllRows kettet select().order().range(); die erste Seite liefert
  // hier immer alle Mock-Zeilen (< 1000), also stoppt die Pagination.
  // berichtsstand hat eigene Ketten: Liste (select().order()), einzelner
  // Stand (select().eq().single()) und Sichern (insert().select().single()).
  return {
    from: vi.fn((table) => {
      if (table === 'berichtsstand') {
        return {
          select: vi.fn(() => ({
            order: vi.fn(() => Promise.resolve({ data: berichtsstaende, error: null })),
            eq: vi.fn(() => ({
              single: vi.fn(() => Promise.resolve(
                berichtsstandById
                  ? { data: berichtsstandById, error: null }
                  : { data: null, error: new Error('nicht gefunden') }
              ))
            }))
          })),
          insert: vi.fn((row) => {
            onBerichtsstandInsert?.(row);
            return {
              select: vi.fn(() => ({
                single: vi.fn(() => Promise.resolve({
                  data: { id: 'b-neu', created_at: '2026-09-09T12:00:00Z', label: row.label },
                  error: null
                }))
              }))
            };
          })
        };
      }
      return {
        select: vi.fn(() => ({
          order: vi.fn(() => ({
            range: vi.fn(() => Promise.resolve(tableData[table] || { data: [], error: null }))
          }))
        }))
      };
    })
  };
}

describe('StakeholderOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Ohne Netlify-Function laedt das Dashboard im Browser-Fallback; der
    // Token-Versuch davor meldet im Test jedes Mal eine Warnung.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    invalidateDashboard();
    window.setHeadline = vi.fn();
    window.setContentSafely = vi.fn();
    window.content = document.createElement('div');
    window.isAdmin = vi.fn(() => true);
    window.validatorSystem = { sanitizeHtml: (v) => v || '' };
  });

  afterEach(() => {
    console.warn.mockRestore?.();
    while (createdPages.length) createdPages.pop().destroy();
    window.content?.remove();
    invalidateDashboard();
  });

  it('zeigt Zugriffsfehler für Nicht-Admins', async () => {
    window.isAdmin = vi.fn(() => false);
    window.canViewAccounting = vi.fn(() => false);
    const page = createPage();
    await page.init();
    await page.ready;
    expect(window.setContentSafely).toHaveBeenCalledWith(
      window.content,
      expect.stringContaining('Kein Zugriff')
    );
  });

  it('lädt als Investor und blendet Berichtsstand sichern aus', async () => {
    window.isAdmin = vi.fn(() => false);
    window.canViewAccounting = vi.fn(() => true);
    window.supabase = createMockSupabase({
      berichtsstaende: [{ id: 'b1', created_at: '2026-08-09T10:00:00Z', label: 'Investorenupdate August 2026' }]
    });

    const page = createPage();
    await page.init();
    await page.ready;
    page.activeView = 'monate';
    page.render();
    const html = window.setContentSafely.mock.calls.at(-1)[1];

    expect(window.setHeadline).toHaveBeenCalledWith('Investor-Dashboard');
    expect(html).toContain('id="stakeholder-bericht-select"');
    expect(html).toContain('Investorenupdate August 2026');
    expect(html).not.toContain('stakeholder-bericht-sichern');
    expect(html).not.toContain('stakeholder-bericht-label');
    expect(html).not.toContain('data-stakeholder-dq-link');
  });

  it('lädt Daten und rendert Karten + Kundenliste', async () => {
    const auftraege = [
      {
        id: 'a1',
        auftragsname: 'UGC Auftrag',
        nettobetrag: 10000,
        creator_budget: 8000,
        auftragtype: 'UGC/Influencer',
        start: '2026-01-01',
        ende: '2026-03-31',
        is_draft: false,
        unternehmen_id: 'u1'
      },
      {
        id: 'a2',
        auftragsname: 'Influencer Auftrag',
        nettobetrag: 50000,
        creator_budget: 44000,
        auftragtype: 'UGC/Influencer',
        start: '2026-02-01',
        ende: '2026-04-30',
        is_draft: false,
        unternehmen_id: 'u2'
      }
    ];

    const blocks = [
      { auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 },
      { auftrag_id: 'a2', campaign_type: 'influencer', campaign_type_label: 'Influencer Kampagne', umsatz_netto: 50000 }
    ];

    const kampagnen = [
      { id: 'k1', auftrag_id: 'a1', videoanzahl: 5, creatoranzahl: 2 },
      { id: 'k2', auftrag_id: 'a2', videoanzahl: 10, creatoranzahl: 5 }
    ];

    const kooperationen = [
      { id: 'koop1', kampagne_id: 'k1', creator_id: 'c1', videoanzahl: 2, einkaufspreis_netto: 1000, verkaufspreis_netto: 2000, verkaufspreis_zusatzkosten: 100 },
      { id: 'koop2', kampagne_id: 'k2', creator_id: 'c2', videoanzahl: 3, einkaufspreis_netto: 5000, verkaufspreis_netto: 8000, verkaufspreis_zusatzkosten: 0 }
    ];

    const videos = [
      { id: 'v1', kooperation_id: 'koop1', einkaufspreis_netto: 400, verkaufspreis_netto: 800, kampagnenart: 'UGC Paid' },
      { id: 'v2', kooperation_id: 'koop2', einkaufspreis_netto: 2000, verkaufspreis_netto: 3000, kampagnenart: 'Influencer Kampagne' }
    ];

    const details = [
      { auftrag_id: 'a1', campaign_type: ['ugc_paid'], percentage_fee_enabled: true, percentage_fee_value: '500', ksk_enabled: true, ksk_value: '250' },
      { auftrag_id: 'a2', campaign_type: ['influencer'], percentage_fee_enabled: true, percentage_fee_value: '2000', ksk_enabled: true, ksk_value: '500' }
    ];

    const unternehmen = [
      { id: 'u1', firmenname: 'Muster GmbH' },
      { id: 'u2', firmenname: 'Beispiel AG' }
    ];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, videos, details, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;

    expect(window.setHeadline).toHaveBeenCalledWith('Investor-Dashboard');
    // init() zeigt zuerst Loading, dann das gerenderte HTML
    const html = window.setContentSafely.mock.calls[1][1];

    expect(html).toContain('id="stakeholder-tab-select"');
    expect(html).toContain('id="stakeholder-year-select"');
    expect(html).not.toContain('Zahlungsstand');
    expect(html).toContain('form-field form-field--inline');
    expect(html).toContain('form-field form-field--inline stakeholder-year-field');
    expect(html).toContain('form-select');
    expect(html).toContain('GESAMT ohne Contracts');
    expect(html).toContain('GESAMT mit');
    expect(html).not.toMatch(/GESAMT \(\d+\)/);
    expect(html).toContain('INFLUENCER MARKETING');
    expect(html).toContain('UGC PAID');

    // Karten vorhanden: Verbrauchtes und Verfügbares in einer Kachel, Verbrauchtes oben
    expect(html).toContain('Auftragsvolumen = Budget');
    expect(html).toContain('Verfügbares Budget');
    expect(html).toContain('Verbrauchtes Budget');
    const stackStart = html.indexOf('stakeholder-card--stack');
    const breakdownStart = html.indexOf('stakeholder-cards--breakdown');
    const stackHtml = html.slice(stackStart, breakdownStart);
    expect(stackHtml).toContain('Verbrauchtes Budget');
    expect(stackHtml).toContain('Verfügbares Budget');
    expect(stackHtml.indexOf('Verbrauchtes Budget')).toBeLessThan(stackHtml.indexOf('Verfügbares Budget'));
    expect(stackHtml.match(/stakeholder-card-block/g)).toHaveLength(2);
    expect(html).toContain('Creatoranteil');
    expect(html).toContain('Bezahlt');
    expect(html).toContain('Unbezahlt');
    expect(html).toContain('bezahlt');
    expect(html).toContain('Prognostizierter Agenturanteil');
    expect(html).toContain('KSK-Abgabe');
    expect(html).toContain('Zusatzkosten');

    // Formel-Tooltips auf den Karten
    expect(html).toContain('stakeholder-card-info');
    expect(html).toContain('Creatoranteil + Agenturanteil + KSK + Zusatzkosten');
    expect(html).toContain('Bisher erkannt + Fee bis Kampagnenende + Aus offenem Creator-Budget');
    expect(html).not.toContain('eingelöst');
    expect(html).toContain('von');
    expect(html).toContain('KSK-Topf (Auftragsdetails)');
    expect(html).toContain('Σ Nettobetrag aller Aufträge');
    expect(html).toContain('Gestellt, Bezahlt und Unbezahlt aus den Kundenrechnungen');
    expect(html).toContain('Auftragsvolumen − Zusatzleistungen − Verbrauchtes Budget');

    // Kundenliste vorhanden
    expect(html).toContain('Kunden nach Umsatz');
    expect(html).toContain('Muster GmbH');
    expect(html).toContain('Beispiel AG');
    expect(html).toContain('FESTE FEE');

    // Tabellen-Spalten der Kundenliste in CFO-Reihenfolge
    const kundenCard = html.split('Kunden nach Umsatz')[1] || '';
    const thead = kundenCard.match(/<thead>[\s\S]*?<\/thead>/)?.[0] || '';
    expect(thead).toContain('Kunde');
    expect(thead).toContain('Marke');
    expect(thead).toContain('Auftragsvolumen');
    expect(thead).toContain('Verbrauchtes Budget');
    expect(thead).toContain('Verfügbares Budget');
    expect(thead).toContain('Creatoranteil');
    expect(thead).toContain('Agenturanteil');
    expect(thead).toContain('KSK');
    expect(thead).toContain('Zusatzkosten');
    expect(thead).not.toContain('DB');

    // Reihenfolge: Kunde vor Marke vor Typ, Verbrauchtes vor Verfügbares, Creator vor Agentur
    expect(thead.indexOf('Kunde')).toBeLessThan(thead.indexOf('Marke'));
    expect(thead.indexOf('Marke')).toBeLessThan(thead.indexOf('Typ'));
    expect(thead.indexOf('Auftragsvolumen')).toBeLessThan(thead.indexOf('Verbrauchtes'));
    expect(thead.indexOf('Verbrauchtes')).toBeLessThan(thead.indexOf('Verfügbares'));
    expect(thead.indexOf('Verfügbares')).toBeLessThan(thead.indexOf('Creatoranteil'));
    expect(thead.indexOf('Creatoranteil')).toBeLessThan(thead.indexOf('Agenturanteil'));
    expect(thead.indexOf('Agenturanteil')).toBeLessThan(thead.indexOf('KSK'));
    expect(thead.indexOf('KSK')).toBeLessThan(thead.indexOf('Zusatzkosten'));
  });

  it('rendert die Monatsauswertung mit beiden Sichten, Matrix und Sonderzeilen', async () => {
    const auftraege = [{
      id: 'a1',
      auftragsname: 'UGC Auftrag',
      nettobetrag: 10000,
      creator_budget: 8000,
      auftragtype: 'UGC/Influencer',
      start: '2026-01-01',
      ende: '2026-03-31',
      is_draft: false,
      unternehmen_id: 'u1',
      rechnung_gestellt_am: '2026-03-10'
    }];
    const blocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }];
    const kampagnen = [{ id: 'k1', auftrag_id: 'a1', videoanzahl: 5, creatoranzahl: 2 }];
    const kooperationen = [{ id: 'koop1', kampagne_id: 'k1', creator_id: 'c1', videoanzahl: 2, einkaufspreis_netto: 5000, verkaufspreis_netto: 8000 }];
    const rechnungen = [{
      id: 'r1', auftrag_id: 'a1', kooperation_id: 'koop1', status: 'Bezahlt', rechnungstyp: 'kampagne',
      nettobetrag: 2000, nettobetrag_steuerfrei: 0, zusatzkosten: 0, gestellt_am: '2026-06-15'
    }];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, rechnungen });

    const page = createPage();
    await page.init();
    await page.ready;

    // Umschalten auf die Monatsauswertung
    page.activeView = 'monate';
    page.render();
    const html = window.setContentSafely.mock.calls.at(-1)[1];

    // Sicht- und Metrik-Umschalter (ViewModeToggle, wie Briefings Liste/Grid)
    expect(html).toContain('btn-view-marge');
    expect(html).toContain('btn-view-buchhaltung');
    expect(html).toContain('btn-view-umsatz');
    expect(html).toContain('Margensicht');
    expect(html).toContain('Buchhaltungssicht');
    expect(html).toContain('Umsatz');
    expect(html).toContain('Fremdkosten');
    expect(html).toContain('Differenz');

    // Matrix: Leistungsbereich und beide Monate (Umsatz März, Kosten Juni)
    expect(html).toContain('Leistungsbereich');
    expect(html).toContain('UGC Paid');
    expect(html).toContain('März 26');
    expect(html).toContain('Juni 26');

    // Fremdkosten-Posten bleiben getrennt
    expect(html).toContain('Fremdkosten nach Posten');
    expect(html).toContain('Creator-Honorar');
    expect(html).toContain('KSK-Abgabe');
    expect(html).toContain('Zusatzkosten');

    // Sonderzeile: 3.000 € Restbetrag der Kooperation ist noch nicht fakturiert
    expect(html).toContain('Nicht in der Monatsmatrix enthalten');
    expect(html).toContain('Noch nicht fakturiert');
    expect(html).toContain('3.000,00');

    // Margensicht (Standard): die Juni-Rechnung steht im März, nicht im Juni.
    // Differenz März = 10.000 − 2.000 − 98 KSK = 7.902
    expect(html).toContain('7.902,00');

    // Buchhaltungssicht: Kosten stehen im Juni
    page.monatsSicht = 'buchhaltung';
    page.render();
    const htmlBuch = window.setContentSafely.mock.calls.at(-1)[1];
    expect(htmlBuch).toContain('Buchhaltungssicht');
  });

  it('zeigt die Berichtsstand-Leiste in der Monatsauswertung', async () => {
    window.supabase = createMockSupabase({
      berichtsstaende: [{ id: 'b1', created_at: '2026-08-09T10:00:00Z', label: 'Investorenupdate August 2026' }]
    });

    const page = createPage();
    await page.init();
    await page.ready;
    page.activeView = 'monate';
    page.render();
    const html = window.setContentSafely.mock.calls.at(-1)[1];

    expect(html).toContain('id="stakeholder-bericht-select"');
    expect(html).toContain('form-select');
    expect(html).toContain('form-input');
    expect(html).toContain('class="mdc-btn"');
    expect(html).toContain('Live-Ansicht');
    expect(html).toContain('Investorenupdate August 2026');
    expect(html).toContain('stakeholder-bericht-sichern');
    expect(html).toContain('Investorenupdate'); // Default-Label im Eingabefeld
    expect(html).not.toContain('stakeholder-bericht-btn');
    expect(html).not.toContain('table-select');
    // Live-Modus: kein Banner
    expect(html).not.toContain('stakeholder-bericht-banner');
  });

  it('sichert den Live-Stand als Berichtsstand mit versioniertem Payload', async () => {
    const auftraege = [
      { id: 'a1', auftragsname: 'A', nettobetrag: 10000, start: '2026-03-01', is_draft: false, unternehmen_id: 'u1', rechnung_gestellt_am: '2026-03-15' }
    ];
    const blocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }];

    let insertPayload = null;
    window.toastSystem = { show: vi.fn() };
    window.supabase = createMockSupabase({
      auftraege, blocks,
      onBerichtsstandInsert: (row) => { insertPayload = row; }
    });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;
    page.activeView = 'monate';
    page.render();

    document.getElementById('stakeholder-bericht-sichern')
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    // Vollständig synchronisieren: die neu gesicherte Zeile erscheint erst
    // im Select, wenn Sichern inklusive abschliessendem Render durch ist.
    // Sonst schreibt ein spaeter Render dieser Page in das window.content
    // des naechsten Tests.
    await vi.waitFor(() => {
      const values = [...document.getElementById('stakeholder-bericht-select').options]
        .map(o => o.value);
      expect(values).toContain('b-neu');
    });
    expect(insertPayload).not.toBeNull();

    expect(insertPayload.label).toContain('Investorenupdate');
    expect(insertPayload.daten.version).toBe(2);
    expect(insertPayload.daten.monatsauswertung.months).toContain('2026-03');
    expect(insertPayload.daten.zahlungsstand.kunden.re_datum_netto).toBe(10000);
    expect(insertPayload.daten.zahlungsstand.kunden.bezahlt_netto).toBe(0);
    expect(insertPayload.daten.zahlungsstand.kunden.unbezahlt_netto).toBe(10000);
    expect(insertPayload.daten.zahlungsstand.contracting).toEqual({
      nettobetrag: 0, ust_betrag: 0, bruttobetrag: 0,
      gestellt_netto: 0, gestellt_ust: 0,
      bezahlt_netto: 0, bezahlt_brutto: 0, unbezahlt_netto: 0,
      offen_netto: 0, ueberfaellig_netto: 0, nicht_gestellt_netto: 0
    });
    expect(window.toastSystem.show).toHaveBeenCalledWith(
      expect.stringContaining('gesichert'), 'success'
    );

    page.destroy();
    window.content.remove();
  });

  it('rendert einen gewählten Berichtsstand eingefroren statt live', async () => {
    const auftraege = [
      { id: 'a1', auftragsname: 'A', nettobetrag: 10000, start: '2026-03-01', is_draft: false, unternehmen_id: 'u1', rechnung_gestellt_am: '2026-03-15' }
    ];
    const blocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }];

    // Eingefrorener Stand mit abweichendem Wert (99.999 statt 10.000),
    // erzeugt ueber die echte Berechnung auf einem anderen Datensatz.
    const frozenAuftraege = [
      { id: 'a1', auftragsname: 'A', nettobetrag: 99999, start: '2026-03-01', is_draft: false, unternehmen_id: 'u1', rechnung_gestellt_am: '2026-03-15' }
    ];
    const frozenBlocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 99999 }];
    const frozen = {
      version: 1,
      monatsauswertung: calculateMonatsauswertung({
        auftraege: frozenAuftraege, blocks: frozenBlocks,
        kampagnen: [], kooperationen: [], videos: [], rechnungen: [], teilrechnungen: []
      }),
      zahlungsstand: calculateRechnungsstatus({
        auftraege: frozenAuftraege, kampagnen: [], kooperationen: [],
        videos: [], rechnungen: [], teilrechnungen: []
      })
    };

    window.supabase = createMockSupabase({
      auftraege, blocks,
      berichtsstaende: [{ id: 'b1', created_at: '2026-08-09T10:00:00Z', label: 'Investorenupdate August 2026' }],
      berichtsstandById: { id: 'b1', created_at: '2026-08-09T10:00:00Z', label: 'Investorenupdate August 2026', daten: frozen }
    });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;
    page.activeView = 'monate';
    page.render();

    const berichtSelect = document.getElementById('stakeholder-bericht-select');
    berichtSelect.value = 'b1';
    berichtSelect.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => {
      expect(window.content.innerHTML).toContain('stakeholder-bericht-banner');
    });

    const html = window.content.innerHTML;
    expect(html).toContain('Berichtsstand vom 09.08.2026');
    expect(html).toContain('Investorenupdate August 2026');
    expect(html).toContain('eingefroren');
    expect(html).toContain('99.999,00');
    expect(html).not.toContain('Zahlungsstand');

    // Zurueck zur Live-Ansicht
    const liveSelect = document.getElementById('stakeholder-bericht-select');
    liveSelect.value = 'live';
    liveSelect.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => {
      expect(window.content.innerHTML).not.toContain('stakeholder-bericht-banner');
    });
    expect(window.content.innerHTML).toContain('10.000,00');

    page.destroy();
    window.content.remove();
  });

  it('filtert Aufträge nach Zeitraum', async () => {
    const auftraege = [
      { id: 'a1', auftragsname: 'Alt', nettobetrag: 1000, start: '2025-01-01', is_draft: false, unternehmen_id: 'u1' },
      { id: 'a2', auftragsname: 'Neu', nettobetrag: 2000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1' }
    ];
    const blocks = [
      { auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 1000 },
      { auftrag_id: 'a2', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 2000 }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'Muster GmbH' }];
    window.supabase = createMockSupabase({ auftraege, blocks, unternehmen });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-25T12:00:00Z'));

    const page = createPage();
    await page.init();
    await page.ready;

    let select = document.getElementById('stakeholder-year-select');
    expect(select.value).toBe('2026');
    expect(window.content.innerHTML).not.toContain('Jan. 2025');
    expect(window.content.innerHTML).toContain('Jan. 2026');

    select.value = 'all';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(window.content.innerHTML).toContain('Jan. 2025');
    expect(window.content.innerHTML).toContain('Jan. 2026');

    select = document.getElementById('stakeholder-year-select');
    select.value = '2026';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(window.content.innerHTML).not.toContain('Jan. 2025');
    expect(window.content.innerHTML).toContain('Jan. 2026');

    // Zweiter Wechsel auf dem neu gerenderten Select (bisher kaputter Pfad)
    select = document.getElementById('stakeholder-year-select');
    select.value = 'all';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    expect(window.content.innerHTML).toContain('Jan. 2025');
    expect(window.content.innerHTML).toContain('Jan. 2026');

    page.destroy();
    window.content.remove();
    vi.useRealTimers();
  });

  it('verteilt einen mehrjährigen Auftrag über seine Teilrechnungen auf die Jahre', async () => {
    const auftraege = [
      { id: 'rab', auftragsname: 'Rabona', nettobetrag: 120000, start: '2025-10-01', ende: '2026-09-30', is_draft: false, unternehmen_id: 'u1' },
      { id: 'neu', auftragsname: 'Neu', nettobetrag: 5000, start: '2026-02-01', is_draft: false, unternehmen_id: 'u1' }
    ];
    const teilrechnungen = [
      { id: 't1', auftrag_id: 'rab', position: 1, nettobetrag: 30000, rechnung_gestellt: true, rechnung_gestellt_am: '2025-12-18' },
      { id: 't2', auftrag_id: 'rab', position: 2, nettobetrag: 90000, rechnung_gestellt: false, rechnung_gestellt_am: '2026-06-13' }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'Rabona GmbH' }];
    window.supabase = createMockSupabase({ auftraege, teilrechnungen, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;

    page.selectedYear = '2025';
    expect(page.aggregate().totals.volumen).toBe(30000);
    expect(page.kartenSummen().kunden.nettobetrag).toBe(30000);

    page.selectedYear = '2026';
    expect(page.aggregate().totals.volumen).toBe(95000);
    expect(page.kartenSummen().kunden.nettobetrag).toBe(90000 + 5000);

    // Alle Jahre: Volumen vollständig, der Auftrag zählt trotzdem nur einmal.
    page.selectedYear = 'all';
    page.render();
    const html = window.setContentSafely.mock.calls.at(-1)[1];
    expect(page.aggregate().totals.volumen).toBe(125000);
    expect(html).toContain('GESAMT ohne Contracts (2)');
    expect(html).toContain('2 Aufträge');
  });

  it('rechnet nur die Influencer-Agentur-Fee zeitanteilig, EK/VK und Volumen bleiben Ist', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-08-31T12:00:00Z'));

    const auftraege = [
      {
        id: 'inf',
        auftragsname: 'Influencer',
        nettobetrag: 100000,
        creator_budget: 80000,
        start: '2026-08-01',
        ende: '2026-09-30',
        is_draft: false,
        unternehmen_id: 'u1'
      },
      {
        id: 'ugc',
        auftragsname: 'UGC',
        nettobetrag: 20000,
        creator_budget: 15000,
        start: '2026-08-01',
        ende: '2026-09-30',
        is_draft: false,
        unternehmen_id: 'u2'
      }
    ];
    const blocks = [
      { auftrag_id: 'inf', campaign_type: 'influencer', campaign_type_label: 'Influencer Kampagne', umsatz_netto: 100000 },
      { auftrag_id: 'ugc', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 20000 }
    ];
    const kampagnen = [
      { id: 'k-inf', auftrag_id: 'inf', videoanzahl: 1, creatoranzahl: 1 },
      { id: 'k-ugc', auftrag_id: 'ugc', videoanzahl: 1, creatoranzahl: 1 }
    ];
    const kooperationen = [
      { id: 'koop-inf', kampagne_id: 'k-inf', creator_id: 'c1', videoanzahl: 1, einkaufspreis_netto: 2000, verkaufspreis_netto: 3000, verkaufspreis_zusatzkosten: 0 },
      { id: 'koop-ugc', kampagne_id: 'k-ugc', creator_id: 'c2', videoanzahl: 1, einkaufspreis_netto: 500, verkaufspreis_netto: 800, verkaufspreis_zusatzkosten: 0 }
    ];
    const videos = [
      { id: 'v-inf', kooperation_id: 'koop-inf', einkaufspreis_netto: 2000, verkaufspreis_netto: 3000, kampagnenart: 'Influencer Kampagne' },
      { id: 'v-ugc', kooperation_id: 'koop-ugc', einkaufspreis_netto: 500, verkaufspreis_netto: 800, kampagnenart: 'UGC Paid' }
    ];
    const details = [
      { auftrag_id: 'inf', campaign_type: ['influencer'], agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: '44000', ksk_enabled: false },
      { auftrag_id: 'ugc', campaign_type: ['ugc_paid'], agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: '2000', ksk_enabled: false }
    ];
    const unternehmen = [
      { id: 'u1', firmenname: 'Inf GmbH' },
      { id: 'u2', firmenname: 'Ugc GmbH' }
    ];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, videos, details, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;
    const { rows, totals } = page.aggregate();

    const inf = rows.find(r => r.auftrag.id === 'inf');
    const ugc = rows.find(r => r.auftrag.id === 'ugc');
    const ratio = elapsedRatio('2026-08-01', '2026-09-30', new Date('2026-08-31T12:00:00Z'));

    // Influencer: ~50 % der Fee 44.000, EK/VK-Marge 1.000 und Volumen unangetastet
    expect(inf.volumen).toBe(100000);
    expect(inf.creator).toBe(2000);
    expect(inf.agenturMargin).toBe(1000);
    expect(inf.agentur).toBeCloseTo(44000 * ratio + 1000, 5);
    expect(inf.agenturVoll).toBe(45000);

    // UGC: Fee voll 2.000 + Marge 300
    expect(ugc.volumen).toBe(20000);
    expect(ugc.creator).toBe(500);
    expect(ugc.agentur).toBe(2300);
    expect(ugc.agenturVoll).toBe(2300);
    expect(totals.agenturFest).toBeCloseTo(44000 * ratio + 2000, 5);
    expect(totals.agenturVoll).toBe(47300);

    // Beide haben eine Fee: Volumen und Fee nur in Kachel 1.
    // Die Video-Marge zählt trotzdem in der EK/VK-Kachel (3000−2000 + 800−500).
    expect(totals.festAgentur).toBe(46000);
    expect(totals.festVolumen).toBe(120000);
    expect(totals.ekvkVolumen).toBe(0);
    expect(totals.ekvkVk).toBe(3800);
    expect(totals.ekvkRealisiert).toBe(1300);

    const html = window.setContentSafely.mock.calls[1][1];
    expect(html).not.toContain('Fest vereinbarter Agenturanteil');
    expect(html).not.toContain('eingelöst');
    expect(html).toContain('stakeholder-agentur');

    vi.useRealTimers();
  });

  it('zeigt den prognostizierten Agenturanteil in der unteren Reihe', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-02T12:00:00Z'));

    const auftraege = [{
      id: 'inf',
      auftragsname: 'Influencer',
      nettobetrag: 200000,
      creator_budget: 1000,
      start: '2026-01-01',
      ende: '2026-12-31',
      is_draft: false,
      unternehmen_id: 'u1'
    }, {
      id: 'alt',
      auftragsname: 'Beendet',
      nettobetrag: 5000,
      creator_budget: 1000,
      start: '2026-01-01',
      ende: '2026-06-30',
      is_draft: false,
      unternehmen_id: 'u1'
    }];
    const blocks = [
      { auftrag_id: 'inf', campaign_type: 'influencer', umsatz_netto: 200000 },
      { auftrag_id: 'alt', campaign_type: 'ugc_paid', umsatz_netto: 5000 }
    ];
    const kampagnen = [
      { id: 'k-inf', auftrag_id: 'inf', videoanzahl: 1, creatoranzahl: 1 },
      { id: 'k-alt', auftrag_id: 'alt', videoanzahl: 1, creatoranzahl: 1 }
    ];
    const kooperationen = [
      { id: 'koop-inf', kampagne_id: 'k-inf', creator_id: 'c1', videoanzahl: 1, einkaufspreis_netto: 40, verkaufspreis_netto: 100, verkaufspreis_zusatzkosten: 0 },
      { id: 'koop-alt', kampagne_id: 'k-alt', creator_id: 'c2', videoanzahl: 1, einkaufspreis_netto: 50, verkaufspreis_netto: 100, verkaufspreis_zusatzkosten: 0 }
    ];
    const videos = [
      { id: 'v-inf', kooperation_id: 'koop-inf', einkaufspreis_netto: 40, verkaufspreis_netto: 100, kampagnenart: 'Influencer Kampagne' },
      { id: 'v-alt', kooperation_id: 'koop-alt', einkaufspreis_netto: 50, verkaufspreis_netto: 100, kampagnenart: 'UGC Paid' }
    ];
    const details = [{
      auftrag_id: 'inf',
      campaign_type: ['influencer'],
      agency_services_enabled: true,
      percentage_fee_enabled: true,
      percentage_fee_value: '100'
    }];
    const unternehmen = [{ id: 'u1', firmenname: 'Inf GmbH' }];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, videos, details, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;
    const { totals } = page.aggregate();
    const ratio = elapsedRatio('2026-01-01', '2026-12-31', new Date('2026-07-02T12:00:00Z'));

    // Fee 100 zeitanteilig, EK/VK 60 + 50, offen 900 × eigene Spanne 60/100.
    // Der beendete Auftrag hat 900 offen mit Spanne 50 %, trägt aber nichts bei.
    expect(totals.agentur).toBeCloseTo(100 * ratio + 60 + 50, 5);
    expect(totals.prognose.erkannt).toBeCloseTo(totals.agentur, 5);
    expect(totals.prognose.feeBisEnde).toBeCloseTo(100 * (1 - ratio), 5);
    expect(totals.prognose.ausOffenemBudget).toBeCloseTo(900 * 0.6, 5);
    expect(totals.prognose.summe).toBeCloseTo(160 + 50 + 540, 5);

    const html = window.setContentSafely.mock.calls.at(-1)[1];
    const karten = html.split('Kunden nach Umsatz')[0];
    const [oben, unten] = karten.split('stakeholder-cards--breakdown');
    expect(oben).not.toContain('Prognostizierter Agenturanteil');
    expect(unten.indexOf('Prognostizierter Agenturanteil')).toBeGreaterThan(-1);
    expect(unten.indexOf('Creatoranteil')).toBeLessThan(unten.indexOf('Prognostizierter Agenturanteil'));
    expect(unten.indexOf('Prognostizierter Agenturanteil')).toBeLessThan(unten.indexOf('KSK-Abgabe'));
    expect(karten).toContain('Bisher erkannt');
    expect(karten).toContain('Fee bis Kampagnenende');
    expect(karten).toContain('Aus offenem Creator-Budget');
    expect(karten).toContain('Offenes Creator-Budget mal Spanne der bereits bepreisten Kooperationen in diesem Filter.');
    const thead = (html.split('Kunden nach Umsatz')[1] || '').match(/<thead>[\s\S]*?<\/thead>/)?.[0] || '';
    expect(thead).not.toContain('Prognostizierter Agenturanteil');

    vi.useRealTimers();
  });

  it('zeigt im Influencer-Tab "Offenes Creator Budget" statt "Verfügbares Budget"', async () => {
    const auftraege = [
      {
        id: 'a1',
        auftragsname: 'Influencer Auftrag',
        nettobetrag: 50000,
        creator_budget: 44000,
        auftragtype: 'UGC/Influencer',
        start: '2026-01-01',
        is_draft: false,
        unternehmen_id: 'u1'
      }
    ];
    const blocks = [
      { auftrag_id: 'a1', campaign_type: 'influencer', campaign_type_label: 'Influencer Kampagne', umsatz_netto: 50000 }
    ];
    const kampagnen = [{ id: 'k1', auftrag_id: 'a1', videoanzahl: 10, creatoranzahl: 5 }];
    const kooperationen = [
      { id: 'koop1', kampagne_id: 'k1', creator_id: 'c1', videoanzahl: 3, einkaufspreis_netto: 5000, verkaufspreis_netto: 8000, verkaufspreis_zusatzkosten: 0 }
    ];
    const videos = [
      { id: 'v1', kooperation_id: 'koop1', einkaufspreis_netto: 2000, verkaufspreis_netto: 3000, kampagnenart: 'Influencer Kampagne' }
    ];
    const details = [
      { auftrag_id: 'a1', campaign_type: ['influencer'], percentage_fee_enabled: true, percentage_fee_value: '2000', ksk_enabled: true, ksk_value: '500' }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'Beispiel AG' }];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, videos, details, unternehmen });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;

    const tabSelect = document.getElementById('stakeholder-tab-select');
    tabSelect.value = 'influencer_marketing';
    tabSelect.dispatchEvent(new Event('change', { bubbles: true }));

    expect(window.content.innerHTML).toContain('Offenes Creator Budget');
    expect(window.content.innerHTML).not.toContain('Verfügbares Budget');
    // Offenes Creator Budget = 44000 - 3000 = 41000
    expect(window.content.innerHTML).toContain('41.000,00');

    page.destroy();
    window.content.remove();
  });

  it('berechnet DB als Agenturanteil (Verbraucht − Creator − KSK − Zusatz)', async () => {
    const auftraege = [
      {
        id: 'a1',
        auftragsname: 'UGC Auftrag',
        nettobetrag: 10000,
        creator_budget: 8000,
        auftragtype: 'UGC/Influencer',
        start: '2026-01-01',
        is_draft: false,
        unternehmen_id: 'u1'
      }
    ];
    const blocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }];
    const kampagnen = [{ id: 'k1', auftrag_id: 'a1', videoanzahl: 5, creatoranzahl: 2 }];
    const kooperationen = [
      { id: 'koop1', kampagne_id: 'k1', creator_id: 'c1', videoanzahl: 2, einkaufspreis_netto: 1000, verkaufspreis_netto: 2000, verkaufspreis_zusatzkosten: 100 }
    ];
    const videos = [
      { id: 'v1', kooperation_id: 'koop1', einkaufspreis_netto: 400, verkaufspreis_netto: 800, kampagnenart: 'UGC Paid' }
    ];
    const details = [
      { auftrag_id: 'a1', campaign_type: ['ugc_paid'], agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: '500', ksk_enabled: true, ksk_value: '250' }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'Muster GmbH' }];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, videos, details, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;

    const { totals } = page.aggregate();
    // UGC: Creator = 400 (Video-EK), Agentur = 500 + (800-400) = 900,
    // KSK = 250 (KSK-Topf aus Auftragsdetails), Zusatz = 100
    // Verbraucht = 400 + 900 + 250 + 100 = 1650; DB = Agenturanteil = 900
    expect(totals.creator).toBe(400);
    expect(totals.agentur).toBe(900);
    expect(totals.ksk).toBeCloseTo(250, 2);
    expect(totals.zusatz).toBe(100);
    expect(totals.verbraucht).toBeCloseTo(1650, 2);
    expect(totals.db).toBe(900);
    expect(totals.creatorPaid).toBe(0);
    expect(totals.creatorOpen).toBe(400);
  });

  function ugcBestandMitExtras(extraServices) {
    return {
      auftraege: [{
        id: 'a1', auftragsname: 'UGC Auftrag', nettobetrag: 10000, creator_budget: 8000,
        auftragtype: 'UGC/Influencer', start: '2026-01-01', is_draft: false, unternehmen_id: 'u1'
      }],
      blocks: [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }],
      kampagnen: [{ id: 'k1', auftrag_id: 'a1', videoanzahl: 5, creatoranzahl: 2 }],
      kooperationen: [
        { id: 'koop1', kampagne_id: 'k1', creator_id: 'c1', videoanzahl: 2, einkaufspreis_netto: 1000, verkaufspreis_netto: 2000, verkaufspreis_zusatzkosten: 100 }
      ],
      videos: [
        { id: 'v1', kooperation_id: 'koop1', einkaufspreis_netto: 400, verkaufspreis_netto: 800, kampagnenart: 'UGC Paid' }
      ],
      details: [
        { auftrag_id: 'a1', campaign_type: ['ugc_paid'], agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: '500', ksk_enabled: true, ksk_value: '250', extra_services: extraServices }
      ],
      unternehmen: [{ id: 'u1', firmenname: 'Muster GmbH' }],
    };
  }

  it('zieht Zusatzleistungen vom verfügbaren Rest ab, nicht vom Verbrauch', async () => {
    window.supabase = createMockSupabase(ugcBestandMitExtras([{ name: 'Konzept', amount: 2000 }]));
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;

    const { rows, totals } = page.aggregate();
    // Verbraucht wie ohne Extras: 400 + 900 + 250 + 100 = 1650
    expect(totals.verbraucht).toBeCloseTo(1650, 2);
    expect(totals.extras).toBe(2000);
    // Dieselbe Restformel wie Auftragsdetails/Kampagne.
    expect(totals.verfuegbar).toBeCloseTo(10000 - 2000 - 1650, 2);
    expect(rows[0].extras).toBe(2000);

    const html = window.content.innerHTML;
    expect(html).toContain('Zusatzleistungen');
    expect(html).toContain('Auftragsvolumen − Zusatzleistungen − Verbrauchtes Budget');
    expect(html).toContain('2.000,00');

    page.destroy();
    window.content.remove();
  });

  it('ignoriert Zusatzleistungen ohne Namen', async () => {
    window.supabase = createMockSupabase(ugcBestandMitExtras([{ name: '', amount: 2000 }, { amount: 500 }]));

    const page = createPage();
    await page.init();
    await page.ready;

    const { totals } = page.aggregate();
    expect(totals.extras).toBe(0);
    expect(totals.verfuegbar).toBeCloseTo(10000 - 1650, 2);
  });

  it('lässt das Offene Creator Budget im Influencer-Tab trotz extra_services unverändert', async () => {
    const bestand = ugcBestandMitExtras([{ name: 'Konzept', amount: 5000 }]);
    bestand.auftraege[0] = { ...bestand.auftraege[0], nettobetrag: 50000, creator_budget: 44000 };
    bestand.blocks = [{ auftrag_id: 'a1', campaign_type: 'influencer', campaign_type_label: 'Influencer Kampagne', umsatz_netto: 50000 }];
    bestand.videos = [{ id: 'v1', kooperation_id: 'koop1', einkaufspreis_netto: 2000, verkaufspreis_netto: 3000, kampagnenart: 'Influencer Kampagne' }];
    bestand.details[0] = { ...bestand.details[0], campaign_type: ['influencer'] };
    window.supabase = createMockSupabase(bestand);

    const page = createPage();
    await page.init();
    await page.ready;

    // Zusatzleistungen stecken im Wizard-creator_budget bereits drin —
    // der VK-basierte Rest darf sie nicht nochmal abziehen.
    page.activeTab = 'influencer_marketing';
    expect(influencerOffenesCreatorBudget(page)).toBe(41000);
  });

  it('teilt Creatoranteil in Bezahlt/Offen aus Rechnungen', async () => {
    const auftraege = [
      {
        id: 'a1',
        auftragsname: 'UGC Auftrag',
        nettobetrag: 10000,
        creator_budget: 8000,
        auftragtype: 'UGC/Influencer',
        start: '2026-01-01',
        is_draft: false,
        unternehmen_id: 'u1'
      }
    ];
    const blocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }];
    const kampagnen = [{ id: 'k1', auftrag_id: 'a1', videoanzahl: 5, creatoranzahl: 2 }];
    const kooperationen = [
      { id: 'koop1', kampagne_id: 'k1', creator_id: 'c1', videoanzahl: 2, einkaufspreis_netto: 1000, verkaufspreis_netto: 2000, verkaufspreis_zusatzkosten: 100 }
    ];
    const videos = [
      { id: 'v1', kooperation_id: 'koop1', einkaufspreis_netto: 400, verkaufspreis_netto: 800, kampagnenart: 'UGC Paid' }
    ];
    const details = [
      { auftrag_id: 'a1', campaign_type: ['ugc_paid'], agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: '500' }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'Muster GmbH' }];
    const rechnungen = [
      { auftrag_id: 'a1', kooperation_id: 'koop1', status: 'Bezahlt', nettobetrag: 150, rechnungstyp: 'kampagne' },
      { auftrag_id: 'a1', kooperation_id: 'koop1', status: 'Offen', nettobetrag: 80, zahlungsziel: '2020-01-01', rechnungstyp: 'kampagne' },
      { auftrag_id: 'a1', kooperation_id: 'koop1', status: 'Bezahlt', nettobetrag: 999, rechnungstyp: 'contracting' }
    ];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, videos, details, unternehmen, rechnungen });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });

    const page = createPage();
    await page.init();
    await page.ready;

    const { totals } = page.aggregate();
    expect(totals.creator).toBe(400);
    expect(totals.creatorPaid).toBe(150);
    expect(totals.creatorOpen).toBe(250);

    const creator = page.kartenSummen().creator;
    expect(creator.nettobetrag).toBe(230);
    expect(creator.bezahlt_netto).toBe(150);
    expect(creator.unbezahlt_netto).toBe(80);
    expect(creator.nettobetrag).toBeCloseTo(creator.bezahlt_netto + creator.unbezahlt_netto);

    const html = window.content.innerHTML;
    expect(html).toContain('150,00 € von 230,00 € Rechnungs-Netto bezahlt');
    expect(html).toContain('Bezahlt');
    expect(window.content.querySelector('[data-creator-netto]').textContent.trim()).toBe(page.fmtEuro(230));
    expect(window.content.querySelector('[data-creator-bezahlt]').textContent.trim()).toBe(page.fmtEuro(150));
    expect(window.content.querySelector('[data-creator-unbezahlt]').textContent.trim()).toBe(page.fmtEuro(80));
    expect(creator.nicht_gestellt_netto).toBe(80);
    expect(creator.ueberfaellig_netto).toBe(0);
    expect(window.content.querySelector('[data-creator-nicht-gestellt]').textContent.trim()).toBe(page.fmtEuro(totals.creator - creator.nettobetrag));
    expect(window.content.querySelector('[data-creator-ueberfaellig]').textContent.trim()).toBe(page.fmtEuro(0));
  });

  it('gruppiert Kundenliste nach Unternehmen und sortiert nach Volumen', async () => {
    const auftraege = [
      { id: 'a1', auftragsname: 'Klein', nettobetrag: 5000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1' },
      { id: 'a2', auftragsname: 'Groß', nettobetrag: 50000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u2' },
      { id: 'a3', auftragsname: 'Mittel', nettobetrag: 10000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1' }
    ];
    const blocks = [
      { auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 5000 },
      { auftrag_id: 'a2', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 50000 },
      { auftrag_id: 'a3', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }
    ];
    const unternehmen = [
      { id: 'u1', firmenname: 'Muster GmbH' },
      { id: 'u2', firmenname: 'Beispiel AG' }
    ];

    window.supabase = createMockSupabase({ auftraege, blocks, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;

    const html = window.setContentSafely.mock.calls[1][1];
    const idxGross = html.indexOf('Beispiel AG');
    const idxMuster = html.indexOf('Muster GmbH');
    const idxMuster2 = html.indexOf('Muster GmbH', idxMuster + 1);

    // Beispiel AG (50k) zuerst, Muster GmbH (15k) eine Zeile
    expect(idxGross).toBeGreaterThan(-1);
    expect(idxMuster).toBeGreaterThan(-1);
    expect(idxMuster2).toBe(-1);
    expect(idxGross).toBeLessThan(idxMuster);
    expect(html).toContain('2 Aufträge');
    expect(html).toContain('2 Kunden');
  });

  it('nimmt die Contracting-Fee vom Auftrag wenn details fehlen', async () => {
    const auftraege = [
      {
        id: 'c1',
        auftragsname: 'Retainer',
        nettobetrag: 30000,
        auftragtype: 'Contracting',
        start: '2026-01-01',
        ende: '2026-12-31',
        is_draft: false,
        unternehmen_id: 'u1',
        agency_services_enabled: true,
        percentage_fee_enabled: true,
        percentage_fee_value: 10000
      }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'Contract GmbH' }];
    window.supabase = createMockSupabase({ auftraege, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;
    page.activeTab = 'contracting';
    const { totals } = page.aggregate();

    expect(totals.agenturFest).toBe(10000);
    expect(totals.agentur).toBe(10000);
    expect(totals.agenturVoll).toBe(10000);
    expect(totals.volumen).toBe(30000);
    expect(totals.festAgentur).toBe(10000);
    expect(totals.festVolumen).toBe(30000);
  });

  it('teilt das Auftragsvolumen, zählt die EK/VK-Marge aber bei jedem Auftrag', async () => {
    const auftraege = [
      {
        id: 'fee',
        auftragsname: 'Mit Fee',
        nettobetrag: 50000,
        start: '2026-03-01',
        is_draft: false,
        unternehmen_id: 'u1'
      },
      {
        id: 'marge',
        auftragsname: 'Nur Marge',
        nettobetrag: 20000,
        start: '2026-03-01',
        is_draft: false,
        unternehmen_id: 'u2'
      }
    ];
    const blocks = [
      { auftrag_id: 'fee', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 50000 },
      { auftrag_id: 'marge', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 20000 }
    ];
    const kampagnen = [
      { id: 'k-fee', auftrag_id: 'fee', videoanzahl: 1, creatoranzahl: 1 },
      { id: 'k-marge', auftrag_id: 'marge', videoanzahl: 1, creatoranzahl: 1 }
    ];
    const kooperationen = [
      { id: 'koop-fee', kampagne_id: 'k-fee', creator_id: 'c1', videoanzahl: 1 },
      { id: 'koop-marge', kampagne_id: 'k-marge', creator_id: 'c2', videoanzahl: 1 }
    ];
    const videos = [
      { id: 'v-fee', kooperation_id: 'koop-fee', einkaufspreis_netto: 2000, verkaufspreis_netto: 3000 },
      { id: 'v-marge', kooperation_id: 'koop-marge', einkaufspreis_netto: 400, verkaufspreis_netto: 1000 }
    ];
    const details = [
      { auftrag_id: 'fee', campaign_type: ['ugc_paid'], agency_services_enabled: true, percentage_fee_enabled: true, percentage_fee_value: '10000' }
    ];
    const unternehmen = [
      { id: 'u1', firmenname: 'Fee GmbH' },
      { id: 'u2', firmenname: 'Marge GmbH' }
    ];

    window.supabase = createMockSupabase({ auftraege, blocks, kampagnen, kooperationen, videos, details, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;
    const { totals } = page.aggregate();

    expect(totals.festVolumen).toBe(50000);
    expect(totals.festAgentur).toBe(10000);
    expect(totals.ekvkVolumen).toBe(20000);
    // VK und Marge des Fee-Auftrags (3000 bzw. 1000) zählen mit, das Volumen nicht.
    expect(totals.ekvkVk).toBe(4000);
    expect(totals.ekvkRealisiert).toBe(1600);
    expect(totals.festVolumen + totals.ekvkVolumen).toBe(totals.volumen);

    const html = window.setContentSafely.mock.calls[1][1];
    expect(html).not.toContain('Fest vereinbarter Agenturanteil');
    expect(html).not.toContain('Agenturanteil aus EK-/VK-Differenz');
  });

  it('summiert agentur und agenturVoll pro Kunde+Marke', () => {
    const groups = groupRowsByKundeMarke([
      {
        auftrag: { unternehmen_id: 'u1', marke_id: 'm1', marke: { id: 'm1', markenname: 'Ninja' }, start: '2026-01-01' },
        agentur: 10000,
        agenturVoll: 20000,
        volumen: 100
      },
      {
        auftrag: { unternehmen_id: 'u1', marke_id: 'm1', marke: { id: 'm1', markenname: 'Ninja' }, start: '2026-02-01' },
        agentur: 5000,
        agenturVoll: 5000,
        volumen: 50
      }
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].agentur).toBe(15000);
    expect(groups[0].agenturVoll).toBe(25000);
    expect(groups[0].count).toBe(2);
  });

  it('bündelt gleiche Marke, trennt unterschiedliche Marken desselben Kunden', async () => {
    const auftraege = [
      {
        id: 'a1',
        auftragsname: 'Ninja 1',
        nettobetrag: 10000,
        start: '2026-01-01',
        is_draft: false,
        unternehmen_id: 'u1',
        marke_id: 'm1',
        marke: { id: 'm1', markenname: 'Ninja Kitchen' }
      },
      {
        id: 'a2',
        auftragsname: 'Ninja 2',
        nettobetrag: 20000,
        start: '2026-02-01',
        is_draft: false,
        unternehmen_id: 'u1',
        marke_id: 'm1',
        marke: { id: 'm1', markenname: 'Ninja Kitchen' }
      },
      {
        id: 'a3',
        auftragsname: 'Shark 1',
        nettobetrag: 5000,
        start: '2026-03-01',
        is_draft: false,
        unternehmen_id: 'u1',
        marke_id: 'm2',
        marke: { id: 'm2', markenname: 'Shark Clean' }
      }
    ];
    const blocks = [
      { auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 },
      { auftrag_id: 'a2', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 20000 },
      { auftrag_id: 'a3', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 5000 }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'SharkNinja Germany GmbH' }];
    window.supabase = createMockSupabase({ auftraege, blocks, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;
    const html = window.setContentSafely.mock.calls[1][1];
    const kundenCard = html.split('Kunden nach Umsatz')[1] || '';
    const thead = kundenCard.match(/<thead>[\s\S]*?<\/thead>/)?.[0] || '';

    expect(thead).toContain('Marke');
    expect(html).toContain('Ninja Kitchen');
    expect(html).toContain('Shark Clean');
    expect(html.split('SharkNinja Germany GmbH').length - 1).toBe(2);
    expect(html).toContain('30.000,00');
    expect(html).toContain('2 Aufträge');
    expect(html).toContain('2 Kunden');
  });

  it('zeigt Whitelisting/Darkposting nur als Tab wenn Count > 0', async () => {
    const auftraege = [
      { id: 'a1', auftragsname: 'UGC', nettobetrag: 1000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1' }
    ];
    const blocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 1000 }];
    const unternehmen = [{ id: 'u1', firmenname: 'Muster GmbH' }];

    window.supabase = createMockSupabase({ auftraege, blocks, unternehmen });

    const page = createPage();
    await page.init();
    await page.ready;

    const html = window.setContentSafely.mock.calls[0][1];
    expect(html).not.toContain('WHITELISTING');
    expect(html).not.toContain('DARKPOSTING');
  });

  it('summiert bezahlte Rechnungen nur netto und folgt dem Jahr-Filter', async () => {
    const auftraege = [
      // Auftragsebene bezahlt (keine Teilrechnungen)
      { id: 'a1', auftragsname: 'Alt bezahlt', nettobetrag: 1000, bruttobetrag: 1190, ueberwiesen_am: '2025-02-10', start: '2025-01-01', is_draft: false, unternehmen_id: 'u1' },
      // Hat Teilrechnungen -> Auftrags-Betraege duerfen nicht zaehlen
      { id: 'a2', auftragsname: 'Neu teilweise', nettobetrag: 2000, bruttobetrag: 2380, ueberwiesen_am: null, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1' },
      {
        id: 'c1', auftragsname: 'Contract', auftragtype: 'Contracting',
        nettobetrag: 8000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1'
      }
    ];
    const teilrechnungen = [
      { auftrag_id: 'a2', nettobetrag: 500, bruttobetrag: 595, ueberwiesen_am: '2026-03-01' },
      { auftrag_id: 'a2', nettobetrag: 1500, bruttobetrag: 1785, ueberwiesen_am: null }
    ];
    const rechnungen = [
      { id: 'cr1', auftrag_id: 'c1', rechnungstyp: 'contracting', status: 'Bezahlt', nettobetrag: 2000 }
    ];
    const unternehmen = [{ id: 'u1', firmenname: 'Muster GmbH' }];
    window.supabase = createMockSupabase({ auftraege, teilrechnungen, rechnungen, unternehmen });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    page.selectedYear = 'all';
    await page.init();
    await page.ready;

    const bezahltEl = () => window.content.querySelector('[data-volumen-bezahlt]');

    expect(window.content.innerHTML).not.toContain('Bereits bezahlte Rechnungen');
    // Default GESAMT ohne Contracts: a1 (1000) + bezahlte Teilrechnung a2 (500)
    expect(bezahltEl().textContent.trim()).toBe(page.fmtEuro(1500));
    expect(page.kartenSummen().kunden.bezahlt_netto).toBe(1500);

    const tabSelect = document.getElementById('stakeholder-tab-select');
    tabSelect.value = 'gesamt_mit';
    tabSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(bezahltEl().textContent.trim()).toBe(page.fmtEuro(1500));
    expect(page.kartenSummen().kunden.bezahlt_netto).toBe(1500);
    expect(page.kartenSummen().contracting.bezahlt_netto).toBe(2000);

    page.activeTab = 'gesamt_ohne';
    page.render();

    // Jahr 2026 ohne Contracts: nur a2-Teil
    let select = document.getElementById('stakeholder-year-select');
    select.value = '2026';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(bezahltEl().textContent.trim()).toBe(page.fmtEuro(500));

    // Jahr 2025: nur a1 auf Auftragsebene
    select = document.getElementById('stakeholder-year-select');
    select.value = '2025';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(bezahltEl().textContent.trim()).toBe(page.fmtEuro(1000));

    page.destroy();
    window.content.remove();
  });

  it('nimmt Contracting in den Karten nur unter GESAMT mit', async () => {
    const auftraege = [
      { id: 'a1', auftragsname: 'Kampagne', nettobetrag: 10000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1' },
      {
        id: 'c1', auftragsname: 'Contract', auftragtype: 'Contracting',
        nettobetrag: 8000, start: '2026-01-01', is_draft: false, unternehmen_id: 'u1'
      }
    ];
    window.supabase = createMockSupabase({
      auftraege,
      rechnungen: [{
        id: 'cr1', auftrag_id: 'c1', rechnungstyp: 'contracting',
        status: 'Offen', nettobetrag: 3000
      }],
      unternehmen: [{ id: 'u1', firmenname: 'Muster GmbH' }]
    });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;

    expect(page.activeTab).toBe('gesamt_ohne');
    expect(page.aggregate().totals.volumen).toBe(10000);

    const tabSelect = document.getElementById('stakeholder-tab-select');
    tabSelect.value = 'gesamt_mit';
    tabSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(page.aggregate().totals.volumen).toBe(18000);

    const kachel = (attr) => window.content.querySelector(`[${attr}]`).textContent.trim();
    // Beide Aufträge ohne Rechnungsdatum: Gestellt 0, Unbezahlt = 18000.
    expect(kachel('data-volumen-gestellt')).toBe(page.fmtEuro(0));
    expect(kachel('data-volumen-unbezahlt')).toBe(page.fmtEuro(18000));
    expect(kachel('data-volumen-bezahlt')).toBe(page.fmtEuro(0));
    expect(kachel('data-volumen-nicht-gestellt')).toBe(page.fmtEuro(18000));

    const contractingSelect = document.getElementById('stakeholder-tab-select');
    contractingSelect.value = 'contracting';
    contractingSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(kachel('data-volumen-gestellt')).toBe(page.fmtEuro(0));
    expect(kachel('data-volumen-unbezahlt')).toBe(page.fmtEuro(8000));
    expect(kachel('data-volumen-bezahlt')).toBe(page.fmtEuro(0));

    const ohneSelect = document.getElementById('stakeholder-tab-select');
    ohneSelect.value = 'gesamt_ohne';
    ohneSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(kachel('data-volumen-gestellt')).toBe(page.fmtEuro(0));
    expect(kachel('data-volumen-unbezahlt')).toBe(page.fmtEuro(10000));

    page.destroy();
    window.content.remove();
  });

  it('zeigt Gestellt, Bezahlt, Unbezahlt und Überfällig auf der Volumenkarte', async () => {
    const auftraege = [
      {
        id: 'a1', auftragsname: 'Offen A', nettobetrag: 4000, start: '2026-01-01',
        is_draft: false, unternehmen_id: 'u1', rechnung_gestellt_am: '2026-03-01',
        re_faelligkeit: '2020-01-01'
      },
      {
        id: 'a2', auftragsname: 'Rest B', nettobetrag: 2500, start: '2026-01-01',
        is_draft: false, unternehmen_id: 'u1'
      }
    ];
    window.supabase = createMockSupabase({ auftraege });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;

    const kunden = page.kartenSummen().kunden;
    expect(kunden.nettobetrag).toBeCloseTo(kunden.bezahlt_netto + kunden.unbezahlt_netto);
    expect(kunden.ueberfaellig_netto).toBeGreaterThan(0);
    expect(kunden.ueberfaellig_netto).toBeLessThanOrEqual(kunden.unbezahlt_netto);
    const wert = (attr) => window.content.querySelector(`[${attr}]`).textContent.trim();
    expect(wert('data-volumen-gestellt')).toBe(page.fmtEuro(kunden.re_datum_netto));
    expect(wert('data-volumen-bezahlt')).toBe(page.fmtEuro(kunden.bezahlt_netto));
    expect(wert('data-volumen-unbezahlt')).toBe(page.fmtEuro(kunden.unbezahlt_netto));
    expect(wert('data-volumen-ueberfaellig')).toBe(page.fmtEuro(kunden.ueberfaellig_netto));
    const volumen = page.aggregate().totals.volumen;
    expect(wert('data-volumen-nicht-gestellt')).toBe(page.fmtEuro(volumen - kunden.re_datum_netto));
    expect(window.content.innerHTML).toContain(`${page.fmtPct(volumen > 0 ? (kunden.re_datum_netto / volumen) * 100 : 0)} gestellt`);

    page.destroy();
    window.content.remove();
  });

  it('Noch nicht gestellt ist Auftragsvolumen minus Gestellt, nicht der Zeilenrest ohne Datum', async () => {
    const auftraege = [{
      id: 'a1', auftragsname: 'Teilweise fakturiert', nettobetrag: 10000,
      start: '2026-01-01', is_draft: false, unternehmen_id: 'u1'
    }];
    const teilrechnungen = [{
      id: 't1', auftrag_id: 'a1', position: 1, nettobetrag: 2000,
      rechnung_gestellt_am: '2026-03-01'
    }];
    window.supabase = createMockSupabase({ auftraege, teilrechnungen });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;

    const wert = (attr) => window.content.querySelector(`[${attr}]`).textContent.trim();
    expect(page.kartenSummen().kunden.nicht_gestellt_netto).toBe(0);
    expect(page.kartenSummen().kunden.re_datum_netto).toBe(2000);
    expect(wert('data-volumen-gestellt')).toBe(page.fmtEuro(2000));
    expect(wert('data-volumen-nicht-gestellt')).toBe(page.fmtEuro(8000));

    page.destroy();
    window.content.remove();
  });

  it('zeigt KSK und Zusatz nicht gestellt als Kartenrest, Kunden als 0', async () => {
    const auftraege = [{
      id: 'a1', auftragsname: 'Kampagne', nettobetrag: 10000, start: '2026-01-01',
      is_draft: false, unternehmen_id: 'u1'
    }];
    const kampagnen = [{ id: 'k1', auftrag_id: 'a1' }];
    const kooperationen = [{
      id: 'koop1', kampagne_id: 'k1', einkaufspreis_netto: 5000,
      verkaufspreis_zusatzkosten: 200, ksk_selbstzahler: false
    }];
    const details = [{ auftrag_id: 'a1', campaign_type: ['ugc_paid'], agency_services_enabled: true, ksk_enabled: true, ksk_value: '245' }];
    const rechnungen = [{
      id: 'r1', auftrag_id: 'a1', kooperation_id: 'koop1', rechnungstyp: 'kampagne',
      status: 'Offen', nettobetrag: 2000, nettobetrag_steuerfrei: 0, zusatzkosten: 50
    }];
    window.supabase = createMockSupabase({
      auftraege, kampagnen, kooperationen, details, rechnungen,
      unternehmen: [{ id: 'u1', firmenname: 'Muster GmbH' }]
    });
    window.setContentSafely = vi.fn((el, html) => { el.innerHTML = html; });
    document.body.appendChild(window.content);

    const page = createPage();
    await page.init();
    await page.ready;

    const { totals } = page.aggregate();
    const karten = page.kartenSummen();
    expect(totals.ksk).toBeCloseTo(245, 2);
    expect(totals.zusatz).toBe(200);
    expect(karten.creator.nettobetrag).toBe(2050); // Netto gesamt inkl. Zusatzkosten
    expect(karten.creator.bezahlt_netto).toBe(0);
    expect(karten.creator.unbezahlt_netto).toBe(2050);

    page.destroy();
    window.content.remove();
  });

  it('filtert die Monatsauswertung nach Zeitraum', async () => {
    const auftraege = [
      {
        id: 'a1', auftragsname: 'Auftrag 2025', nettobetrag: 10000,
        auftragtype: 'UGC/Influencer', start: '2025-08-01', is_draft: false,
        unternehmen_id: 'u1', rechnung_gestellt_am: '2025-09-15'
      },
      {
        id: 'a2', auftragsname: 'Auftrag 2026', nettobetrag: 20000,
        auftragtype: 'UGC/Influencer', start: '2026-01-10', is_draft: false,
        unternehmen_id: 'u1', rechnung_gestellt_am: '2026-03-10'
      }
    ];
    const blocks = [
      { auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 },
      { auftrag_id: 'a2', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 20000 }
    ];
    window.supabase = createMockSupabase({ auftraege, blocks });

    const page = createPage();
    await page.init();
    await page.ready;
    page.activeView = 'monate';
    page.selectedYear = 'all';
    page.render();
    let html = window.setContentSafely.mock.calls.at(-1)[1];

    // Zeitraum-Select ist auch in der Monatsauswertung sichtbar,
    // der Leistungsbereich bleibt der Kalkulation vorbehalten.
    expect(html).toContain('id="stakeholder-year-select"');
    expect(html).not.toContain('id="stakeholder-tab-select"');
    // Alle Jahre: beide Rechnungsmonate als Spalten
    expect(html).toContain('Sept. 25');
    expect(html).toContain('März 26');

    // Nur 2026: der September-2025-Umsatz verschwindet aus der Matrix
    page.selectedYear = '2026';
    page.render();
    html = window.setContentSafely.mock.calls.at(-1)[1];
    expect(html).toContain('März 26');
    expect(html).not.toContain('Sept. 25');
    expect(html).toContain('<option value="2026" selected>');

    // Nur 2025: umgekehrt bleibt nur der September-2025-Umsatz
    page.selectedYear = '2025';
    page.render();
    html = window.setContentSafely.mock.calls.at(-1)[1];
    expect(html).toContain('Sept. 25');
    expect(html).not.toContain('März 26');
  });

  it('fasst KSK-Abgabe und Zusatzkosten in einer gestapelten Kachel zusammen', async () => {
    const auftraege = [{
      id: 'a1', auftragsname: 'Kampagne', nettobetrag: 10000, start: '2026-01-01',
      is_draft: false, unternehmen_id: 'u1'
    }];
    const kampagnen = [{ id: 'k1', auftrag_id: 'a1' }];
    const kooperationen = [{
      id: 'koop1', kampagne_id: 'k1', einkaufspreis_netto: 5000,
      verkaufspreis_zusatzkosten: 200, ksk_selbstzahler: false
    }];
    window.supabase = createMockSupabase({ auftraege, kampagnen, kooperationen });

    const page = createPage();
    await page.init();
    await page.ready;
    page.selectedYear = 'all';
    page.render();
    const html = window.setContentSafely.mock.calls.at(-1)[1];
    const breakdown = html.split('stakeholder-cards--breakdown')[1] || '';

    // Creatoranteil, Prognose, KSK+Zusatz gestapelt
    expect(breakdown.split('class="stakeholder-card"').length - 1).toBe(2);
    expect(breakdown.split('class="stakeholder-card stakeholder-card--stack"').length - 1).toBe(1);

    // Die Stapel-Kachel enthaelt beide Kennzahlen untereinander
    const stapel = (breakdown.split('stakeholder-card--stack')[1] || '').split('stakeholder-list-card')[0] || '';
    expect(stapel).toContain('KSK-Abgabe');
    expect(stapel).toContain('Zusatzkosten');
  });

  it('rendert die Kundenliste in einem eigenen Scroll-Container für Sticky-Kopf und -Spalte', async () => {
    const auftraege = [{
      id: 'a1', auftragsname: 'Kampagne', nettobetrag: 10000, start: '2026-01-01',
      is_draft: false, unternehmen_id: 'u1'
    }];
    window.supabase = createMockSupabase({
      auftraege,
      unternehmen: [{ id: 'u1', firmenname: 'Muster GmbH' }]
    });

    const page = createPage();
    await page.init();
    await page.ready;
    page.selectedYear = 'all';
    page.render();
    const html = window.setContentSafely.mock.calls.at(-1)[1];

    expect(html).toContain('stakeholder-scroll-x stakeholder-scroll-x--kunden');
  });

  it('rendert jede Monatsmatrix in einem Scroll-Container für die sticky erste Spalte', async () => {
    const auftraege = [{
      id: 'a1', auftragsname: 'Auftrag 2026', nettobetrag: 10000,
      auftragtype: 'UGC/Influencer', start: '2026-01-10', is_draft: false,
      unternehmen_id: 'u1', rechnung_gestellt_am: '2026-03-10'
    }];
    const blocks = [
      { auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 10000 }
    ];
    window.supabase = createMockSupabase({ auftraege, blocks });

    const page = createPage();
    await page.init();
    await page.ready;
    page.activeView = 'monate';
    page.selectedYear = 'all';
    page.render();
    const html = window.setContentSafely.mock.calls.at(-1)[1];

    // Die erste Spalte (Leistungsbereich/Posten) pinnt per CSS — das setzt
    // voraus, dass jede Matrix direkt in einem .stakeholder-scroll-x liegt.
    const matrices = html.match(/stakeholder-table stakeholder-matrix/g) || [];
    const wrapped = html.match(/stakeholder-scroll-x">\s*<table class="stakeholder-table stakeholder-matrix/g) || [];
    expect(matrices.length).toBeGreaterThan(0);
    expect(wrapped.length).toBe(matrices.length);
  });

  describe('Ladeverhalten', () => {
    // Haelt den Tabellen-Load an, bis release() aufgerufen wird.
    function createGatedSupabase() {
      let release;
      const gate = new Promise((resolve) => { release = resolve; });
      const client = {
        from: vi.fn((table) => {
          if (table === 'berichtsstand') {
            return { select: vi.fn(() => ({ order: vi.fn(() => Promise.resolve({ data: [], error: null })) })) };
          }
          return {
            select: vi.fn(() => ({
              order: vi.fn(() => ({
                range: vi.fn(() => gate.then(() => ({ data: [], error: null })))
              }))
            }))
          };
        })
      };
      return { client, release };
    }

    it('kehrt nach dem Skeleton zurück, nicht erst nach dem Load', async () => {
      const { client, release } = createGatedSupabase();
      window.supabase = client;

      const page = createPage();
      await page.init();

      expect(window.setContentSafely).toHaveBeenCalledTimes(1);
      expect(window.setContentSafely.mock.calls[0][1]).toContain('stakeholder-skeleton');

      release();
      await page.ready;
      expect(window.setContentSafely).toHaveBeenCalledTimes(2);
      expect(window.setContentSafely.mock.calls[1][1]).toContain('id="stakeholder-tab-select"');
    });

    it('rendert nach destroy() nicht mehr in die nächste Seite', async () => {
      const { client, release } = createGatedSupabase();
      window.supabase = client;

      const page = createPage();
      await page.init();
      page.destroy();
      release();
      await page.ready;

      expect(window.setContentSafely).toHaveBeenCalledTimes(1);
    });

    it('rendert nach einem erneuten init() nur den neuesten Load', async () => {
      const { client, release } = createGatedSupabase();
      window.supabase = client;

      const page = createPage();
      await page.init();
      const erster = page.ready;
      await page.init();
      release();
      await Promise.all([erster, page.ready]);

      // zwei Skeletons, aber nur ein gerendertes Dashboard
      const dashboards = window.setContentSafely.mock.calls
        .filter(([, html]) => String(html).includes('id="stakeholder-tab-select"'));
      expect(dashboards).toHaveLength(1);
    });

    it('zeigt den Stand des Loads in der Toolbar', async () => {
      window.supabase = createMockSupabase();
      const page = createPage();
      await page.init();
      await page.ready;

      expect(page.geladenAm).toEqual(expect.any(Number));
      const html = window.setContentSafely.mock.calls.at(-1)[1];
      expect(html).toContain('id="stakeholder-stand"');
      expect(html).toContain(`Stand ${page.fmtStand()}`);
      expect(html).toContain('id="stakeholder-aktualisieren"');
    });

    it('Aktualisieren lädt live neu und behält Zeitraum, Ansicht und Berichtsstand', async () => {
      const auftraege = [{
        id: 'a1', auftragsname: 'Erster', nettobetrag: 1000, start: '2026-01-10',
        is_draft: false, unternehmen_id: 'u1', rechnung_gestellt_am: '2026-03-10'
      }];
      window.supabase = createMockSupabase({ auftraege });
      const page = createPage();
      await page.init();
      await page.ready;
      expect(page.auftraege).toHaveLength(1);

      page.selectedYear = 'all';
      page.activeView = 'monate';
      page.render();
      const memoVorher = page._monats;
      expect(memoVorher).not.toBeNull();

      // Ein Mitarbeiter legt waehrenddessen einen Auftrag an.
      auftraege.push({
        id: 'a2', auftragsname: 'Zweiter', nettobetrag: 2000, start: '2026-02-10',
        is_draft: false, unternehmen_id: 'u1', rechnung_gestellt_am: '2026-04-10'
      });
      const vorher = page.geladenAm;
      await new Promise(r => setTimeout(r, 2));
      await page.aktualisieren();

      expect(page.auftraege).toHaveLength(2);
      expect(page.geladenAm).toBeGreaterThan(vorher);
      expect(page.selectedYear).toBe('all');
      expect(page.activeView).toBe('monate');
      // Monatsauswertung wurde aus dem neuen Bestand gerechnet, nicht aus dem Memo
      expect(page._monats).not.toBe(memoVorher);
      expect(page._monats.kontrolle.umsatzGesamt).toBe(3000);
    });

    it('Aktualisieren lässt einen geöffneten Berichtsstand eingefroren', async () => {
      window.supabase = createMockSupabase();
      const page = createPage();
      await page.init();
      await page.ready;

      const eingefroren = calculateMonatsauswertung({});
      const stand = {
        id: 'b1', label: 'Update', created_at: '2026-08-01T10:00:00Z',
        daten: { monatsauswertung: eingefroren },
      };
      page.activeView = 'monate';
      page.aktiverBerichtsstand = stand;
      await page.aktualisieren();

      expect(page.aktiverBerichtsstand).toBe(stand);
    });

    it('Aktualisieren fällt auf Gesamt zurück, wenn der gewählte Tab leer wird', async () => {
      const auftraege = [{
        id: 'a1', auftragsname: 'UGC', nettobetrag: 1000, start: '2026-01-10',
        is_draft: false, unternehmen_id: 'u1'
      }];
      const blocks = [{ auftrag_id: 'a1', campaign_type: 'ugc_paid', campaign_type_label: 'UGC Paid', umsatz_netto: 1000 }];
      window.supabase = createMockSupabase({ auftraege, blocks });
      const page = createPage();
      await page.init();
      await page.ready;

      page.selectedYear = 'all';
      page.activeTab = 'ugc_paid';
      auftraege.splice(0, auftraege.length);
      await page.aktualisieren();

      expect(page.activeTab).toBe('gesamt_ohne');
    });

    it('Aktualisieren-Fehler lässt die angezeigten Zahlen stehen und meldet es', async () => {
      window.supabase = createMockSupabase();
      window.toastSystem = { show: vi.fn() };
      const page = createPage();
      await page.init();
      await page.ready;
      const gerendert = window.setContentSafely.mock.calls.length;

      vi.spyOn(page, 'loadData').mockRejectedValueOnce(new Error('Netz weg'));
      await page.aktualisieren();

      expect(window.toastSystem.show).toHaveBeenCalledWith(expect.stringContaining('unverändert'), 'error');
      expect(window.setContentSafely.mock.calls.length).toBe(gerendert);
      delete window.toastSystem;
    });

    it('der Aktualisieren-Button löst aktualisieren() aus', async () => {
      window.supabase = createMockSupabase();
      const page = createPage();
      await page.init();
      await page.ready;
      const spy = vi.spyOn(page, 'aktualisieren').mockResolvedValue();

      const btn = document.createElement('button');
      btn.id = 'stakeholder-aktualisieren';
      document.body.appendChild(btn);
      btn.click();
      btn.remove();

      expect(spy).toHaveBeenCalledTimes(1);
    });
  });
});
