// Der Kunde liest die Auswertung wie das Team, nur lesend (ADR 0095).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ladeAuswertung = vi.hoisted(() => vi.fn());
vi.mock('../modules/auswertung/auswertungDaten.js', () => ({ ladeAuswertung, vergiss: vi.fn() }));

import { darfAuswertungLesen, zeigtAuswertung } from '../modules/auswertung/auswertungRolle.js';
import { renderAuswertungAktion, renderAuswertungMenu, renderAuswertungPane, renderAuswertungSeitenAktionen } from '../modules/auswertung/auswertungPane.js';
import { renderKampagneSichtPanes, renderKampagneSichtTabs } from '../modules/kampagne/kampagneSicht.js';
import { ladePosts } from '../modules/auswertung/auswertungPostsDaten.js';
import { baueModell } from '../modules/auswertung/auswertungModell.js';
import { neuerZustand, renderAnsicht } from '../modules/auswertung/auswertungAnsicht.js';
import { oeffnePostPanel } from '../modules/auswertung/auswertungPanel.js';

const ROLLEN = ['isAdmin', 'isMitarbeiter', 'isKunde', 'isGast', 'isInvestor', 'canSeePricing'];

function alsRolle(rolle) {
  ROLLEN.forEach(name => { window[name] = () => false; });
  if (rolle === 'admin') window.isAdmin = () => true;
  if (rolle === 'mitarbeiter') window.isMitarbeiter = () => true;
  if (rolle === 'kunde') window.isKunde = () => true;
  // Wie im PermissionSystem: isKunde zählt Gäste mit
  if (rolle === 'gast') { window.isKunde = () => true; window.isGast = () => true; }
  if (rolle === 'admin' || rolle === 'mitarbeiter') window.canSeePricing = () => true;
}

beforeEach(() => alsRolle('kunde'));
afterEach(() => {
  ROLLEN.forEach(name => { delete window[name]; });
  delete window.supabase;
  window.history.replaceState(null, '', '/');
  document.body.innerHTML = '';
});

describe('Wer die Auswertung sieht', () => {
  it('Team und Kunde lesen, Gast und andere nicht', () => {
    const ergebnis = ['admin', 'mitarbeiter', 'kunde', 'gast', 'investor'].map((rolle) => {
      alsRolle(rolle);
      return [rolle, darfAuswertungLesen(), zeigtAuswertung()];
    });
    expect(ergebnis).toEqual([
      ['admin', true, true],
      ['mitarbeiter', true, true],
      ['kunde', true, false],
      ['gast', false, false],
      ['investor', false, false]
    ]);
  });

  it('Kampagnenseite: der Kunde bekommt den Tab und das Panel, der Gast nicht', () => {
    const tabs = () => [...new DOMParser().parseFromString(renderKampagneSichtTabs('produktionen'), 'text/html').querySelectorAll('[role="tab"]')]
      .map(t => t.textContent.trim());

    expect(tabs()).toEqual(['Produktionen', 'Kalender', 'Auswertung']);
    expect(renderKampagneSichtPanes('produktionen')).toContain('data-kampagne-sicht-pane="auswertung"');

    alsRolle('gast');
    expect(tabs()).toEqual(['Produktionen', 'Kalender']);
    expect(renderKampagneSichtPanes('produktionen')).not.toContain('auswertung');
  });

  it('Werkzeugleiste: Kunde nur Ebenen-Slot, Team zusätzlich „Für Kunden freigeben“, Gast nichts', () => {
    expect(renderAuswertungAktion()).toContain('kampagne-auswertung-ebene');
    expect(renderAuswertungAktion()).not.toContain('Für Kunden freigeben');

    alsRolle('mitarbeiter');
    expect(renderAuswertungAktion()).toContain('Für Kunden freigeben');

    alsRolle('gast');
    expect(renderAuswertungAktion()).toBe('');
  });

  it('Teilen und CSV in der Topbar gibt es nur im Team', () => {
    expect(renderAuswertungSeitenAktionen()).toBe('');
    expect(renderAuswertungMenu()).toBe('');

    alsRolle('admin');
    expect(renderAuswertungSeitenAktionen()).toContain('Teilen');
    expect(renderAuswertungMenu()).toContain('CSV');
  });
});

describe('Posts laden', () => {
  const zeile = { id: 'p1', kampagne_id: 'k1', produktion_id: 'pr1', kooperation_id: 'ko1', video_id: 'v1', plattform: 'ig_reel', metrics: { views: 5000 }, source: 'api', status: 'confirmed' };

  it('Kunde: bestätigte Posts über die Function, nicht über die Tabelle', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [zeile], error: null });
    const from = vi.fn();
    window.supabase = { rpc, from };

    const posts = await ladePosts({ kampagneId: 'k1', produktionId: 'pr1' });

    expect(rpc).toHaveBeenCalledWith('kunde_posts_lesen', { p_kampagne_id: 'k1', p_produktion_id: 'pr1' });
    expect(from).not.toHaveBeenCalled();
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ id: 'p1', einheitId: 'video:v1', status: 'confirmed', screenshotPfade: [], confirmedBy: null });
  });

  it('Kunde: fehlt die Function noch, bleibt die Liste leer statt zu brechen', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    window.supabase = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } }) };

    await expect(ladePosts({ kampagneId: 'k1' })).resolves.toEqual([]);
    warn.mockRestore();
  });

  it('Kunde: andere Fehler der Function gehen an den Aufrufer', async () => {
    window.supabase = { rpc: vi.fn().mockResolvedValue({ data: null, error: { code: '500', message: 'kaputt' } }) };

    await expect(ladePosts({ kampagneId: 'k1' })).rejects.toMatchObject({ message: 'kaputt' });
  });

  it('Team liest die Tabelle', async () => {
    alsRolle('mitarbeiter');
    const order = vi.fn().mockResolvedValue({ data: [], error: null });
    const eq = vi.fn(() => ({ eq, order }));
    const select = vi.fn(() => ({ eq }));
    const from = vi.fn(() => ({ select }));
    const rpc = vi.fn();
    window.supabase = { from, rpc };

    await ladePosts({ kampagneId: 'k1' });

    expect(from).toHaveBeenCalledWith('kooperation_post');
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('Report des Kunden', () => {
  const produktion = { id: 'pr1', name: 'Produktion 1', linien: [] };
  const einheit = {
    id: 'video:v1', art: 'video', label: 'Hook 1', titel: 'Titel', erwartet: true,
    produktion: { id: 'pr1', name: 'Produktion 1' }, creator: { id: 'c1', name: 'Lea Berg' },
    dateien: [{ id: 'a1', ratio: '9:16' }], tags: { persona: [], ansatz: [], plattform: [] }
  };
  const post = { id: 'p1', einheitId: 'video:v1', plattform: 'ig_reel', status: 'confirmed', postedAt: '2026-11-01', metrics: { views: 1000, likes: 50 } };
  const detail = () => ({ kampagneId: 'k1', produktionId: 'pr1', produktion: { name: 'Produktion 1' }, linien: [] });

  beforeEach(() => {
    ladeAuswertung.mockResolvedValue({ einheiten: [einheit], produktionen: [produktion], verbrauch: [], posts: [post], zielFuer: () => null });
  });

  const rendere = async () => {
    const root = document.createElement('div');
    root.innerHTML = await renderAuswertungPane(detail());
    document.body.append(root);
    return root;
  };

  it('zeigt Kennzahlen, Posts, Ist-CPM und PDF-Export, aber nichts zum Erfassen, Abrufen oder Spiegeln', async () => {
    const root = await rendere();

    expect(root.querySelector('[data-auswertung]')).not.toBeNull();
    expect(root.querySelector('[data-post-id="p1"]')).not.toBeNull();
    expect(root.querySelector('[data-auswertung-ansicht]')).toBeNull();
    expect(root.querySelector('[data-auswertung-alle-abrufen]')).toBeNull();
    expect(root.querySelector('[data-auswertung-pdf]')).not.toBeNull();
    expect(root.querySelector('[data-auswertung-spiegeln]')).toBeNull();
    expect(root.querySelector('[data-auswertung-erfassen]')).toBeNull();
    expect(root.textContent).toContain('Kosten pro 1.000 Aufrufe');
    expect(root.querySelector('.auswertung-tabelle__cpm')).not.toBeNull();
  });

  it('Kampagnenseite: „Alle Videos neu abrufen“ steht nur im Team da', () => {
    const modell = baueModell({ einheiten: [einheit], produktionen: [produktion], posts: [post], kostenJeVideo: {} }, { ebene: 'kampagne' });
    const html = (team) => renderAnsicht(modell, neuerZustand({ ebene: 'kampagne' }), { team, unterreiter: false });

    expect(html(false)).not.toContain('data-auswertung-alle-abrufen');
    expect(html(true)).toContain('data-auswertung-alle-abrufen');
  });

  it('Detail-Panel: Herkunft nur fürs Team', () => {
    const panel = (team) => {
      oeffnePostPanel({ post, einheit, team, posterCache: new Map() });
      const text = document.body.textContent;
      document.getElementById('auswertung-post-drawer')?.remove();
      return text;
    };

    expect(panel(true)).toContain('Herkunft');
    expect(panel(false)).not.toContain('Herkunft');
    expect(panel(false)).toContain('Kennzahlen');
  });

  it('?ansicht=erfassen öffnet beim Kunden den Report', async () => {
    window.history.replaceState(null, '', '/produktion/pr1?tab=auswertung&ansicht=erfassen');
    const root = await rendere();

    expect(root.querySelector('[data-post-id="p1"]')).not.toBeNull();
    expect(root.querySelector('[data-auswertung-ansicht]')).toBeNull();
  });

  it('der Gast sieht weiter den Platzhalter und lädt nichts', async () => {
    alsRolle('gast');
    ladeAuswertung.mockClear();
    const root = await rendere();

    expect(root.textContent).toContain('Auswertung folgt');
    expect(ladeAuswertung).not.toHaveBeenCalled();
  });

  it('das Team behält Unterreiter, Abrufen und PDF', async () => {
    alsRolle('admin');
    const root = await rendere();

    expect(root.querySelector('[data-auswertung-ansicht="erfassen"]')).not.toBeNull();
    expect(root.querySelector('[data-auswertung-pdf]')).not.toBeNull();
  });
});
