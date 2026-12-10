// Spiegelung im Erfassen: statt „Weitere Plattform“ heißt die Aktion am Reel „Auf TikTok spiegeln“,
// legt den TikTok-Post ohne Datum an und wählt ihn; Liste und Kopf zeigen ihn als Spiegelung.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { einheit, montiere, post, warte } from './auswertungErfassenTestKit.js';

vi.mock('../modules/auswertung/auswertungPostsSpeichern.js', () => ({
  beendeKiLauf: vi.fn(),
  bestaetigePost: vi.fn(),
  bildFehler: vi.fn(() => null),
  ladeScreenshotsHoch: vi.fn(),
  legePostAn: vi.fn(),
  legeSpiegelungAn: vi.fn(),
  loeschePost: vi.fn(async () => {}),
  nimmBestaetigungZurueck: vi.fn(),
  rufeLinkAb: vi.fn(),
  setzeKiStatus: vi.fn(),
  speicherePost: vi.fn(),
  starteScreenshotLesen: vi.fn(),
  screenshotUrls: vi.fn(async () => [])
}));
vi.mock('../modules/auswertung/auswertungKiLauf.js', async (original) => ({
  ...(await original()),
  warteAufKi: vi.fn(() => new Promise(() => {}))
}));

const speichern = await import('../modules/auswertung/auswertungPostsSpeichern.js');

const REEL = post('p1', 'video:v1', { status: 'confirmed', metrics: { views: 900 } });

describe('Spiegelung im Erfassen', () => {
  let ansicht;
  beforeEach(() => { window.toastSystem = { show: vi.fn() }; });
  afterEach(() => { ansicht?.abbauen(); vi.clearAllMocks(); });

  it('„Auf TikTok spiegeln“ legt die Spiegelung an und wählt sie', async () => {
    speichern.legeSpiegelungAn.mockImplementation(async (p, plattform) =>
      post('n1', p.einheitId, { plattform, postedAt: null, measuredAt: '2026-12-10' }));
    ansicht = montiere({ einheiten: [einheit(1)], posts: [REEL], zustand: { ziel: { postId: 'p1' } } });
    const knopf = ansicht.root.querySelector('[data-erfassen-aktion="weitere"]');
    expect(knopf.textContent.trim()).toBe('Auf TikTok spiegeln');
    knopf.click();
    await warte();
    expect(speichern.legeSpiegelungAn).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }), 'tiktok');
    expect(speichern.legePostAn).not.toHaveBeenCalled();
    expect(ansicht.zustand.erfassen.auswahl).toBe('post:n1');
    const sub = ansicht.root.querySelector('[data-erfassen-eintrag="post:n1"] .erfassen-zeile__sub').textContent;
    expect(sub).toContain('Spiegelung');
    expect(ansicht.root.querySelector('.erfassen-kopf__sub').textContent).toContain('Spiegelung');
    expect(ansicht.root.querySelector('[data-erfassen-eintrag="post:p1"] .erfassen-zeile__sub').textContent).not.toContain('Spiegelung');
  });

  it('am TikTok heißt sie „Als Reel spiegeln“, mit beiden Plattformen bleibt „Weitere Plattform“', () => {
    const tiktok = post('t1', 'video:v1', { plattform: 'tiktok', status: 'confirmed', metrics: { views: 50 } });
    ansicht = montiere({ einheiten: [einheit(1)], posts: [tiktok], zustand: { ziel: { postId: 't1' } } });
    expect(ansicht.root.querySelector('[data-erfassen-aktion="weitere"]').textContent.trim()).toBe('Als Reel spiegeln');
    ansicht.abbauen();
    const beide = [REEL, { ...tiktok, postedAt: '2026-11-05' }];
    ansicht = montiere({ einheiten: [einheit(1)], posts: beide, zustand: { ziel: { postId: 'p1' } } });
    expect(ansicht.root.querySelector('[data-erfassen-aktion="weitere"]').textContent.trim()).toBe('Weitere Plattform');
  });
});
