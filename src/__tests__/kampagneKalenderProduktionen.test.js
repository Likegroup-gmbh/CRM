import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PRODUKTIONEN, ROWS, produktionenPopover, schalteProduktion } from './kampagneKalenderTestKit.js';

vi.mock('../core/icons/IconSystem.js', () => ({ icon: () => '<svg></svg>' }));
vi.mock('../core/media/PosterCache.js', () => ({ getPoster: vi.fn(() => Promise.resolve(null)), peekPoster: () => null }));
vi.mock('../modules/kampagne/kampagneKalenderDaten.js', () => ({
  ladeKampagnenKalender: vi.fn(async () => ({ rows: ROWS.map(r => ({ ...r })), dateien: new Map() })),
  speichereProduktionFarben: vi.fn(async () => {})
}));

const { createKampagneKalender } = await import('../modules/kampagne/kampagneKalender.js');
const { PRODUKTION_FARBEN } = await import('../modules/kampagne/kampagneKalenderModell.js');
const { speichereProduktionFarben } = await import('../modules/kampagne/kampagneKalenderDaten.js');

let pane;
let kal;
const knopf = () => pane.querySelector('[data-kk-produktionen]');
const farbeVon = id => kal.modell.produktionen.find(p => p.id === id).farbe;

function waehleFarbe(id, index) {
  const radio = produktionenPopover(pane).querySelector(`[data-kk-produktion="${id}"] input[value="${index}"]`);
  radio.checked = true;
  radio.dispatchEvent(new Event('change', { bubbles: true }));
}

async function zeige({ team = true, produktionen = PRODUKTIONEN } = {}) {
  kal = createKampagneKalender(pane, { kampagneId: 'k1', produktionen, team });
  kal.show();
  await vi.waitFor(() => expect(knopf().disabled).toBe(false));
}

beforeEach(() => {
  window.history.replaceState(null, '', '/kampagne/k1?sicht=kalender&datum=2026-11-01');
  vi.mocked(speichereProduktionFarben).mockClear();
  window.toastSystem = { show: vi.fn() };
  pane = document.createElement('div');
  document.body.appendChild(pane);
});

afterEach(() => {
  kal?.destroy();
  document.body.innerHTML = '';
  delete window.toastSystem;
  vi.unstubAllGlobals();
});

describe('Kalender: Popover „Produktionen“', () => {
  it('öffnet als Dialog am Knopf, Escape schließt und gibt den Fokus zurück', async () => {
    await zeige();
    expect(knopf().textContent).toBe('Alle 3 Produktionen');
    const pop = produktionenPopover(pane);
    expect(pop.getAttribute('role')).toBe('dialog');
    expect(pop.getAttribute('aria-labelledby')).toBe('kk-produktionen-titel');
    expect(knopf().getAttribute('aria-expanded')).toBe('true');
    expect(pop.querySelectorAll('[data-kk-produktion="p1"] [role="radiogroup"] input')).toHaveLength(8);
    expect(pop.querySelector('[data-kk-produktion=""] [role="radiogroup"]')).toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(pane.querySelector('.kk-popover--produktionen')).toBeNull();
    expect(knopf().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(knopf());
  });

  it('der Haken blendet die Produktion aus und wieder ein, ohne die Zeile neu zu bauen', async () => {
    await zeige();
    const zeile = produktionenPopover(pane).querySelector('[data-kk-produktion="p1"]');
    schalteProduktion(pane, 'p1');
    expect(pane.querySelector('[data-cal-event="v1"]')).toBeNull();
    expect(pane.querySelector('[data-cal-event="v5"]')).not.toBeNull();
    expect(knopf().textContent).toBe('2 von 3 Produktionen');
    expect(zeile.isConnected).toBe(true);
    expect(zeile.classList.contains('is-aus')).toBe(true);

    schalteProduktion(pane, 'p1');
    expect(pane.querySelector('[data-cal-event="v1"]')).not.toBeNull();
    expect(zeile.classList.contains('is-aus')).toBe(false);
  });

  it('„Keine“ und „Alle“ schalten alle Produktionen samt „Ohne Produktion“', async () => {
    await zeige();
    const pop = produktionenPopover(pane);
    pop.querySelector('[data-kk-keine]').click();
    expect(pane.querySelectorAll('[data-cal-event]')).toHaveLength(0);
    expect(knopf().textContent).toBe('0 von 3 Produktionen');
    expect([...pop.querySelectorAll('[data-kk-sichtbar]')].some(b => b.checked)).toBe(false);

    pop.querySelector('[data-kk-alle]').click();
    expect(knopf().textContent).toBe('Alle 3 Produktionen');
    expect([...pop.querySelectorAll('[data-kk-sichtbar]')].every(b => b.checked)).toBe(true);
  });

  it('die Farbe wirkt sofort und wird an der Produktion gespeichert, nicht im Browser', async () => {
    await zeige();
    waehleFarbe('p1', 3);
    expect(farbeVon('p1')).toBe(PRODUKTION_FARBEN[3]);
    expect(speichereProduktionFarben).toHaveBeenCalledWith({ p1: 3 });
    expect(produktionenPopover(pane).querySelector('[data-kk-produktion="p1"] input[value="3"]').checked).toBe(true);
  });

  it('die gespeicherte Farbe der Produktion gilt beim Öffnen, „Farben zurücksetzen“ leert sie', async () => {
    await zeige({ produktionen: PRODUKTIONEN.map(p => (p.id === 'p1' ? { ...p, farbe: 4 } : p)) });
    expect(farbeVon('p1')).toBe(PRODUKTION_FARBEN[4]);
    expect(produktionenPopover(pane).querySelector('[data-kk-produktion="p1"] input[value="4"]').checked).toBe(true);

    produktionenPopover(pane).querySelector('[data-kk-farben-zurueck]').click();
    expect(speichereProduktionFarben).toHaveBeenCalledWith({ p1: null, p2: null, p3: null });
    expect(farbeVon('p1')).toBe(PRODUKTION_FARBEN[0]);
  });

  it('schlägt das Speichern fehl, springt die Farbe zurück und eine Meldung erscheint', async () => {
    await zeige();
    vi.mocked(speichereProduktionFarben).mockRejectedValueOnce(new Error('RLS'));
    const fehler = vi.spyOn(console, 'error').mockImplementation(() => {});
    waehleFarbe('p1', 3);
    expect(farbeVon('p1')).toBe(PRODUKTION_FARBEN[3]);
    await vi.waitFor(() => expect(farbeVon('p1')).toBe(PRODUKTION_FARBEN[0]));
    expect(window.toastSystem.show).toHaveBeenCalledWith('Farbe konnte nicht gespeichert werden.', 'error');
    expect(produktionenPopover(pane).querySelector('[data-kk-produktion="p1"] input[value="0"]').checked).toBe(true);
    fehler.mockRestore();
  });

  it('Kunden dürfen die Produktion nicht ändern: ihre Farbe gilt nur bis zum Neuladen', async () => {
    await zeige({ team: false });
    waehleFarbe('p1', 3);
    expect(farbeVon('p1')).toBe(PRODUKTION_FARBEN[3]);
    expect(speichereProduktionFarben).not.toHaveBeenCalled();
  });
});
