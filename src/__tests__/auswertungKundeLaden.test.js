// Was der Kunde für die Auswertung lädt: Video-Baum ohne Team-Spalten, Kosten nur als VK (ADR 0095, ADR 0097).

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const loadVideoBrowserData = vi.hoisted(() => vi.fn());
const buildTree = vi.hoisted(() => vi.fn());
vi.mock('../modules/video-browser/VideoBrowserAdapter.js', () => ({ loadVideoBrowserData }));
vi.mock('../modules/video-browser/videoBrowserTree.js', () => ({ buildTree }));

import { ladeEinheiten } from '../modules/auswertung/auswertungEinheiten.js';

const produktion = { id: 'pr1', name: 'Produktion 1', linien: [] };

function fakeSupabase() {
  const from = vi.fn(() => ({ select: () => ({ eq: () => Promise.resolve({ data: [], error: null }) }) }));
  window.supabase = { from };
  return from;
}

beforeEach(() => {
  loadVideoBrowserData.mockResolvedValue({ tagTypen: [], stories: [], videos: [] });
  buildTree.mockReturnValue([]);
});
afterEach(() => {
  delete window.supabase;
  delete window.isMitarbeiter;
  delete window.isKunde;
  vi.clearAllMocks();
});

describe('ladeEinheiten', () => {
  it('Kunde: Baum ohne Team-Spalten, Kosten (VK) für den Ist-CPM', async () => {
    window.isKunde = () => true;
    const from = fakeSupabase();

    await ladeEinheiten({ kampagneId: 'k1', produktion, ebene: 'produktion' });

    expect(loadVideoBrowserData).toHaveBeenCalledWith(expect.objectContaining({ team: false }));
    expect(buildTree).toHaveBeenCalledWith(expect.anything(), { team: false });
    expect(from).toHaveBeenCalledWith('kooperationen');
  });

  it('ohne Rolle: keine Kosten aus den Kooperationen', async () => {
    const from = fakeSupabase();

    const ergebnis = await ladeEinheiten({ kampagneId: 'k1', produktion, ebene: 'produktion' });

    expect(from).not.toHaveBeenCalled();
    expect(ergebnis.kostenJeVideo).toEqual({});
  });

  it('Team: voller Baum und Kosten der Kooperationen', async () => {
    window.isMitarbeiter = () => true;
    const from = fakeSupabase();

    await ladeEinheiten({ kampagneId: 'k1', produktion, ebene: 'produktion' });

    expect(loadVideoBrowserData).toHaveBeenCalledWith(expect.objectContaining({ team: true }));
    expect(buildTree).toHaveBeenCalledWith(expect.anything(), { team: true });
    expect(from).toHaveBeenCalledWith('kooperationen');
  });
});
