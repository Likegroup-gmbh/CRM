import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const A1 = { id: 'a1', video_id: 'v1', version_number: 1, titel: 'Schnitt', breite: 1080, hoehe: 1920, is_final: false, created_at: '2026-02-01' };
const DIREKT_FINAL = { id: 'f0', video_id: 'v1', version_number: 1, variant_name: '9:16', is_final: true, source_asset_id: null, created_at: '2026-02-05' };
const FINAL_AUS_A1 = { id: 'f1', video_id: 'v1', version_number: 1, variant_name: '9:16', is_final: true, source_asset_id: 'a1', created_at: '2026-02-05' };

const raw = (extra = {}) => ({
  kooperationen: [{ id: 'k1', name: 'Koop A', briefing_id: null, creator: { vorname: 'Mia', nachname: 'Roth' } }],
  linien: [],
  videos: [{ id: 'v1', kooperation_id: 'k1', position: 1, titel: 'Hook', created_at: '2026-01-01' }],
  stories: [],
  videoAssets: [{ ...A1 }],
  storyAssets: [],
  stillAssets: [],
  rohmaterial: [],
  slotNotes: [],
  zeitkommentare: [],
  ...extra
});

let daten = raw();

vi.mock('../modules/video-browser/VideoBrowserAdapter.js', () => ({
  loadVideoBrowserDataFuerVideo: vi.fn(async () => structuredClone(daten)),
  freigebenVideoKunde: vi.fn(),
  zuruecknehmenVideoKunde: vi.fn()
}));

vi.mock('../modules/video-browser/videoBrowserAdapterWrite.js', () => ({
  freigebenVideoKunde: vi.fn(async () => ({ video: [], story: [], still: [] }))
}));

vi.mock('../core/ConfirmationModal.js', () => ({
  confirmationModal: { open: vi.fn(async () => ({ confirmed: true })) }
}));

const { buildTree } = await import('../modules/video-browser/videoBrowserLogic.js');
const { aktuelleSchleife, freigabeSchleife, freigegebenAm } = await import('../modules/video-browser/videoBrowserFreigabe.js');
const { freigabeAenderung } = await import('../modules/kampagne/videoTableFreigabeAktion.js');
const { freigebenVideoKunde } = await import('../modules/video-browser/videoBrowserAdapterWrite.js');
const { confirmationModal } = await import('../core/ConfirmationModal.js');

const rowOf = (data) => buildTree(data, { team: true }).kooperationen[0].rows[0];

describe('Finale Freigabe: Schleife wie der Server', () => {
  it('direkt abgelegtes Final ohne Quelle: Schleife mit Datei bleibt freigebbar', () => {
    const row = rowOf(raw({ videoAssets: [{ ...A1 }, { ...DIREKT_FINAL }] }));
    expect(aktuelleSchleife(row)).toBeNull();
    expect(freigabeSchleife(row).id).toBe('s1');
    expect(freigegebenAm(row, freigabeSchleife(row))).toBeNull();
  });

  it('jüngste Runde nur aus Kommentaren: die Schleife mit Dateien zählt', () => {
    const row = rowOf(raw({
      zeitkommentare: [{ id: 'z1', video_id: 'v1', runde: 2, feedback_typ: 'kunde', text: 'Bitte kürzen', created_at: '2026-02-03' }]
    }));
    expect(aktuelleSchleife(row)).toBeNull();
    expect(freigabeSchleife(row).id).toBe('s1');
  });

  it('Final mit Quelle aus der Schleife: Schleife gefunden, schon freigegeben', () => {
    const row = rowOf(raw({ videoAssets: [{ ...A1 }, { ...FINAL_AUS_A1 }] }));
    expect(freigabeSchleife(row).id).toBe('s1');
    expect(freigegebenAm(row, freigabeSchleife(row))).toBe('2026-02-05');
  });

  it('höchste Runde mit Dateien gewinnt, ohne Dateien keine Schleife', () => {
    const v2 = { ...A1, id: 'a2', version_number: 2, created_at: '2026-02-10' };
    expect(freigabeSchleife(rowOf(raw({ videoAssets: [{ ...A1 }, v2] }))).id).toBe('s2');
    expect(freigabeSchleife(rowOf(raw({ videoAssets: [] })))).toBeNull();
  });
});

describe('Finale Freigabe: Schalter in der Tabelle', () => {
  let updates;
  let vorher;

  const tabelle = () => ({
    toggleVideoRowApproval: vi.fn(),
    updateTabCounts: vi.fn(),
    activeFilterTab: 'alle',
    _isVideoBasedSortActive: () => false
  });

  async function einschalten() {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = true;
    input.dataset.action = 'finale-freigabe';
    input.dataset.videoId = 'v1';
    input.dataset.kooperationId = 'k1';
    expect(freigabeAenderung(tabelle(), { target: input })).toBe(true);
    await vi.waitFor(() => expect(window.toastSystem.show).toHaveBeenCalled());
  }

  const titelDerDialoge = () => confirmationModal.open.mock.calls.map(([opts]) => opts.title);

  beforeEach(() => {
    vorher = { supabase: window.supabase, permissionSystem: window.permissionSystem, toastSystem: window.toastSystem };
    updates = [];
    window.supabase = {
      from: (table) => ({
        update: (werte) => ({
          eq: async (spalte, wert) => {
            updates.push({ table, werte, [spalte]: wert });
            return { error: null };
          }
        })
      })
    };
    window.permissionSystem = { isKunde: false, canEdit: () => true };
    window.toastSystem = { show: vi.fn() };
    vi.clearAllMocks();
  });

  afterEach(() => {
    Object.assign(window, vorher);
  });

  it('Datei in der Schleife trotz direktem Final: legt die Finale an, kein "Ohne Datei"', async () => {
    daten = raw({ videoAssets: [{ ...A1 }, { ...DIREKT_FINAL }] });
    await einschalten();
    expect(titelDerDialoge()).toEqual(['Finale Content-Freigabe']);
    expect(freigebenVideoKunde).toHaveBeenCalledWith('v1', [{ kind: 'video', source_id: 'a1', slot: '9:16' }]);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Content freigegeben', 'success');
  });

  it('Finale aus der Schleife liegen schon vor: nur das Flag, kein Dialog', async () => {
    daten = raw({ videoAssets: [{ ...A1 }, { ...FINAL_AUS_A1 }] });
    await einschalten();
    expect(confirmationModal.open).not.toHaveBeenCalled();
    expect(freigebenVideoKunde).not.toHaveBeenCalled();
    expect(updates).toEqual([{ table: 'kooperation_videos', werte: { freigabe: true }, id: 'v1' }]);
  });

  it('Server meldet bereits_freigegeben: das Team setzt das Flag selbst', async () => {
    daten = raw();
    freigebenVideoKunde.mockRejectedValueOnce(Object.assign(new Error('schon frei'), { hint: 'bereits_freigegeben' }));
    await einschalten();
    expect(updates).toEqual([{ table: 'kooperation_videos', werte: { freigabe: true }, id: 'v1' }]);
    expect(window.toastSystem.show).toHaveBeenCalledWith('Content freigegeben', 'success');
  });

  it('wirklich keine Datei: fragt "Ohne Datei freigeben?"', async () => {
    daten = raw({ videoAssets: [] });
    await einschalten();
    expect(titelDerDialoge()).toEqual(['Ohne Datei freigeben?']);
  });
});
