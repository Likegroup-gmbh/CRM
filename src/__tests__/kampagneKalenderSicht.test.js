import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PRODUKTIONEN, ROWS } from './kampagneKalenderTestKit.js';

vi.mock('../core/icons/IconSystem.js', () => ({ icon: () => '<svg></svg>' }));
vi.mock('../core/media/PosterCache.js', () => ({ getPoster: vi.fn(() => Promise.resolve(null)), peekPoster: () => null }));
vi.mock('../modules/kampagne/kampagneKalenderDaten.js', () => ({
  ladeKampagnenKalender: vi.fn(async () => ({ rows: ROWS.map(r => ({ ...r })), dateien: new Map() }))
}));
vi.mock('../modules/video-browser/videoBrowserKalenderData.js', async (orig) => ({
  ...(await orig()),
  savePostingDatum: vi.fn(async () => {})
}));

const { createKampagneKalender } = await import('../modules/kampagne/kampagneKalender.js');
const { savePostingDatum } = await import('../modules/video-browser/videoBrowserKalenderData.js');

let pane;
let kal;

async function zeige({ team = true } = {}) {
  kal = createKampagneKalender(pane, { kampagneId: 'k1', produktionen: PRODUKTIONEN, team });
  kal.show();
  await vi.waitFor(() => expect(pane.querySelector('[data-kk-zaehler]').textContent).toContain('6 Videos'));
}

beforeEach(() => {
  window.history.replaceState(null, '', '/kampagne/k1?sicht=kalender&datum=2026-11-01');
  window.navigateTo = vi.fn();
  pane = document.createElement('div');
  document.body.appendChild(pane);
});

afterEach(() => {
  kal?.destroy();
  document.body.innerHTML = '';
  vi.clearAllMocks();
});

describe('Kampagnen-Kalender: Sicht', () => {
  it('zeigt Chips je Produktion, Karten im Monat und die Liste fürs Team', async () => {
    await zeige();
    expect([...pane.querySelectorAll('.kk-chip__name')].map(n => n.textContent)).toEqual(['Telekom Herbst', 'AOC Winter', 'Ohne Produktion']);
    expect(pane.querySelector('[data-cal-titel]').textContent).toBe('November 2026');
    expect(pane.querySelectorAll('[data-cal-drop="2026-11-05"] [data-cal-event]')).toHaveLength(2);
    expect(pane.querySelector('[data-kk-liste-zahl]').textContent).toBe('2');
    expect(pane.querySelector('[data-cal-event="v1"] .kk-karte__produktion').textContent).toBe('Telekom Herbst');
  });

  it('Kunden sehen keine Liste und können nichts ziehen', async () => {
    await zeige({ team: false });
    expect(pane.querySelector('[data-kk-liste]')).toBeNull();
    expect(pane.querySelector('[data-cal-event][draggable="true"]')).toBeNull();
  });

  it('ein Chip blendet die Produktion aus und wieder ein', async () => {
    await zeige();
    const chip = () => pane.querySelector('[data-kk-chip="p1"]');
    chip().click();
    expect(chip().getAttribute('aria-pressed')).toBe('false');
    expect(pane.querySelector('[data-cal-event="v1"]')).toBeNull();
    expect(pane.querySelector('[data-cal-event="v5"]')).not.toBeNull();
    chip().click();
    expect(pane.querySelector('[data-cal-event="v1"]')).not.toBeNull();
  });

  it('„+1 weitere“ öffnet das Popover mit allen Videos des Tages, Escape schließt es', async () => {
    await zeige();
    pane.querySelector('[data-cal-more="2026-11-05"]').click();
    const pop = pane.querySelector('.kk-weitere');
    expect(pop.querySelectorAll('[data-kk-pop-card]')).toHaveLength(3);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(pane.querySelector('.kk-weitere')).toBeNull();
  });

  it('Klick auf eine Karte öffnet das Video im Videos-Tab der Produktion', async () => {
    await zeige();
    pane.querySelector('[data-cal-event="v5"]').click();
    const ziel = window.navigateTo.mock.calls[0][0];
    expect(ziel).toMatch(/^\/produktion\/p2\?/);
    expect(ziel).toContain('tab=videos');
  });

  it('Verschieben speichert das Datum und rendert sofort', async () => {
    await zeige();
    await kal.verschiebe('v4', '2026-11-20');
    expect(savePostingDatum).toHaveBeenCalledWith('v4', '2026-11-20');
    expect(pane.querySelector('[data-cal-drop="2026-11-20"] [data-cal-event="v4"]')).not.toBeNull();
    expect(pane.querySelector('[data-kk-liste-zahl]').textContent).toBe('1');
  });

  it('PDF-Export ist ein Platzhalter-Button ganz rechts in der Leiste: Klick tut nichts', async () => {
    await zeige();
    const rechts = pane.querySelector('[data-kk-rechts]');
    const pdf = rechts.querySelector('[data-kk-pdf]');
    expect(pdf.textContent).toBe('PDF-Export');
    expect(pdf.disabled).toBe(false);
    expect(pdf.classList.contains('mdc-btn')).toBe(true);
    expect(rechts.lastElementChild).toBe(pdf);
    const vorher = pane.innerHTML;
    pdf.click();
    expect(pane.innerHTML).toBe(vorher);
    expect(window.navigateTo).not.toHaveBeenCalled();
    expect(savePostingDatum).not.toHaveBeenCalled();
  });

  it('PDF-Export steht auch für Kunden da', async () => {
    await zeige({ team: false });
    expect(pane.querySelector('[data-kk-rechts] [data-kk-pdf]')).not.toBeNull();
  });

  it('Umfang-Umschalter (rechtsEl) steht vor dem PDF-Export', async () => {
    const umfang = document.createElement('div');
    umfang.className = 'vb-kalender__umfang';
    kal = createKampagneKalender(pane, { kampagneId: 'k1', produktionen: PRODUKTIONEN, team: true, rechtsEl: umfang });
    kal.show();
    const kinder = [...pane.querySelector('[data-kk-rechts]').children];
    expect(kinder.indexOf(umfang)).toBeGreaterThan(kinder.indexOf(pane.querySelector('[data-kk-zaehler]')));
    expect(kinder.indexOf(umfang)).toBeLessThan(kinder.indexOf(pane.querySelector('[data-kk-pdf]')));
  });

  it('schreibt die Dichte in die URL und räumt sie beim Verlassen ab', async () => {
    await zeige();
    pane.querySelector('[data-kk-dichte-seg-opt][data-value="kompakt"]').click();
    expect(window.location.search).toContain('dichte=kompakt');
    expect(pane.querySelectorAll('[data-cal-drop="2026-11-05"] [data-cal-event]')).toHaveLength(3);
    kal.hide();
    expect(window.location.search).toBe('?sicht=kalender');
  });
});
