// Videos-Tab · Sichtung (Paper 09 · Sichtung, 09 · Rückmeldung an Creator): Status und Knöpfe in der
// Liste, Annehmen, Zurück an Creator, Rückmeldung und die Drawer.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../core/assetDelete.js', async (original) => ({ ...(await original()), deleteAsset: vi.fn(async () => {}) }));
vi.mock('../core/stills/stillAssets.js', async (original) => ({ ...(await original()), updateStillCurrentFlags: vi.fn(async () => {}) }));

import { deleteAsset } from '../core/assetDelete.js';
import { kannRueckmelden, sichtungsDateien, ueberarbeitungHinweis } from '../modules/video-browser/videoBrowserSichtung.js';
import { uebersichtZeile } from '../modules/video-browser/videoBrowserUebersichtModell.js';
import { uebersichtTabelleHtml } from '../modules/video-browser/videoBrowserUebersichtRender.js';
import { ladeSchleifenInfo, sichtungAnnehmen, zurueckAnCreator } from '../modules/video-browser/videoBrowserSichtungAktionen.js';
import { oeffneRueckmeldungDrawer, oeffneZurueckDrawer } from '../modules/video-browser/videoBrowserSichtungDrawer.js';
import { ersetzenSpalten, rohSichtungHtml, rohSichtungStatus } from '../modules/video-browser/videoBrowserRohSichtung.js';

const asset = (over = {}) => ({ file_name: 'JuliaLass_Video-1_v1.mp4', file_size: 84 * 1024 ** 2, created_at: '2026-12-08T10:00:00Z', ...over });
const zeile = ({ schleife = [], roh = [] } = {}) => ({
  id: 'v1', label: 'Video 1', title: 'Onlineshop', status: { key: 'wartet', label: 'Wartet auf Kunde', tone: 'warning' },
  folders: [
    { kind: 'raw', id: 'roh', items: roh },
    { kind: 'schleife', id: 's1', number: 1, items: schleife },
  ],
  comments: [],
});
const koop = { id: 'k1', name: 'Julia Lass', vorname: 'Julia' };

describe('Sichtung in der Liste', () => {
  it('Dateien in Sichtung: Schleife und eigenes Rohmaterial, Originalname, Art', () => {
    const row = zeile({
      schleife: [
        { type: 'video', id: 'a', name: 'Video', asset: asset({ sichtung: 'in_sichtung' }) },
        { type: 'still', id: 'b', name: 'Bild 1', asset: asset({ sichtung: 'angenommen' }) },
        { type: 'story', id: 'c', name: 'Story 1', asset: asset({ sichtung: null }) },
      ],
      roh: [
        { type: 'roh', id: 'r1', asset: asset({ sichtung: 'in_sichtung', video_id: 'v1', raw_cut: true, file_name: 'JuliaLass_Video-1_Raw-Cut_01.mov', original_name: 'IMG_1.MOV' }) },
        { type: 'roh', id: 'r2', asset: asset({ sichtung: 'in_sichtung', video_id: 'v2' }) },
        { type: 'roh', id: 'r3', asset: asset({ sichtung: 'in_sichtung', video_id: null }) },
      ],
    });
    const d = sichtungsDateien(row);
    expect(d.map(x => x.id)).toEqual(['r1', 'a']);
    expect(d[0]).toMatchObject({ type: 'roh', name: 'IMG_1.MOV', art: 'Raw Cut' });
    expect(d[1]).toMatchObject({ type: 'video', name: 'JuliaLass_Video-1_v1.mp4', art: 'Video' });
  });

  it('Status „In Sichtung“ statt des Kundenstatus, Knöpfe Zurück an Creator und Annehmen', () => {
    const z = uebersichtZeile(koop, zeile({ schleife: [{ type: 'video', id: 'a', name: 'Video', asset: asset({ sichtung: 'in_sichtung' }) }] }));
    expect(z.status).toMatchObject({ key: 'sichtung', label: 'In Sichtung', tone: 'warning' });
    const html = uebersichtTabelleHtml([{ id: 'g', name: 'Julia Lass', koop, koops: [koop], zeilen: [z], fortschritt: { gebucht: 1, geliefert: 1, freigegeben: 0 } }],
      { team: true, dashboardKoops: new Set() });
    expect(html).toContain('data-vb-ueb-zurueck="v1"');
    expect(html).toContain('data-vb-ueb-annehmen="v1"');
    expect(html).not.toContain('data-vb-ueb-rueckmeldung');
    const kunde = uebersichtTabelleHtml([{ id: 'g', name: 'Julia Lass', koop, koops: [koop], zeilen: [z], fortschritt: { gebucht: 1, geliefert: 1, freigegeben: 0 } }],
      { team: false });
    expect(kunde).not.toContain('data-vb-ueb-annehmen');
  });

  it('Rückmeldung nur bei Dashboard-Kooperation, mit Fassung, ohne Sichtung und Freigabe', () => {
    const basis = { koop, fassung: { label: 'V1' }, freigabe: false, sichtung: [] };
    const ctx = { team: true, dashboardKoops: new Set(['k1']) };
    expect(kannRueckmelden(basis, ctx)).toBe(true);
    expect(kannRueckmelden(basis, { ...ctx, dashboardKoops: new Set() })).toBe(false);
    expect(kannRueckmelden({ ...basis, freigabe: true }, ctx)).toBe(false);
    expect(kannRueckmelden({ ...basis, fassung: null }, ctx)).toBe(false);
    expect(kannRueckmelden({ ...basis, sichtung: [{}] }, ctx)).toBe(false);
    expect(kannRueckmelden(basis, { ...ctx, team: false })).toBe(false);
  });

  it('Hinweis zur Feedbackschleife', () => {
    expect(ueberarbeitungHinweis({ bisher: 0, vereinbart: 2 })).toBe('Startet die erste von 2 Feedbackschleifen. Zustand im Dashboard: Überarbeitung angefragt.');
    expect(ueberarbeitungHinweis({ bisher: 1, vereinbart: 2 })).toMatch(/^Startet die zweite von 2/);
    expect(ueberarbeitungHinweis({ bisher: 2, vereinbart: 2 })).toMatch(/^Die 2 vereinbarten Feedbackschleifen sind schon angefragt/);
    expect(ueberarbeitungHinweis()).toMatch(/^Startet die nächste Feedbackschleife/);
  });
});

/** Supabase-Fake: merkt sich jede Kette, antwortet je Tabelle. */
function fakeSupabase(antworten = {}) {
  const aufrufe = [];
  const from = (tabelle) => {
    const k = { tabelle, schritte: [] };
    aufrufe.push(k);
    const kette = new Proxy({}, {
      get(_, name) {
        if (name === 'then') {
          const r = (antworten[tabelle] || (() => ({ data: [], error: null })))(k);
          return (res, rej) => Promise.resolve(r).then(res, rej);
        }
        return (...args) => { k.schritte.push([name, ...args]); return kette; };
      },
    });
    return kette;
  };
  return { from, aufrufe };
}

describe('Schreibpfade', () => {
  beforeEach(() => { window.currentUser = { id: 'b1', name: 'Oliver' }; });
  afterEach(() => { delete window.supabase; delete window.currentUser; vi.clearAllMocks(); });

  it('Annehmen setzt alle vier Tabellen des Stücks von in_sichtung auf angenommen', async () => {
    window.supabase = fakeSupabase({
      kooperation_video_asset: () => ({ data: [{ id: 'a' }], error: null }),
      kooperation_rohmaterial_asset: () => ({ data: [{ id: 'r' }, { id: 's' }], error: null }),
    });
    expect(await sichtungAnnehmen('v1')).toBe(3);
    const updates = window.supabase.aufrufe.filter(k => k.schritte.some(([s, w]) => s === 'update' && w.sichtung === 'angenommen'));
    expect(updates.map(k => k.tabelle).sort()).toEqual(['kooperation_bilder_asset', 'kooperation_rohmaterial_asset', 'kooperation_story_asset', 'kooperation_video_asset']);
    expect(updates[0].schritte).toContainEqual(['eq', 'sichtung', 'in_sichtung']);
    expect(updates[0].schritte.find(([s]) => s === 'update')[1].angenommen_von).toBe('b1');
  });

  it('Zurück an Creator: Dateien löschen, Rückmeldung mit den Namen, Fehlschlag bleibt in Sichtung', async () => {
    const eingefuegt = [];
    window.supabase = fakeSupabase({
      kooperation_video_rueckmeldung: (k) => { eingefuegt.push(k.schritte.find(([s]) => s === 'insert')?.[1]); return { error: null }; },
    });
    deleteAsset.mockImplementation(async ({ id }) => { if (id === 'b') throw new Error('weg'); });
    const r = await zurueckAnCreator('v1', [
      { type: 'roh', id: 'a', asset: {}, name: 'Raw-Cut_01.mov' },
      { type: 'story', id: 'b', asset: {}, name: 'Story_01.mp4' },
    ], 'Bitte neu.');
    expect(r).toEqual({ zurueck: ['Raw-Cut_01.mov'], fehler: ['Story_01.mp4'] });
    expect(eingefuegt).toEqual([expect.objectContaining({ video_id: 'v1', art: 'zurueck', text: 'Bitte neu.', dateien: ['Raw-Cut_01.mov'], autor_benutzer_id: 'b1' })]);
  });

  it('Schleifen-Info: bisherige Überarbeitungen und vereinbarte Schleifen aus dem Vertrag', async () => {
    window.supabase = fakeSupabase({
      kooperation_video_rueckmeldung: () => ({ data: [{ id: 1 }], error: null }),
      vertrag_kooperation: () => ({ data: [{ vertrag: { korrekturschleifen: null } }, { vertrag: { korrekturschleifen: 2 } }], error: null }),
    });
    expect(await ladeSchleifenInfo('v1', 'k1')).toEqual({ bisher: 1, vereinbart: 2 });
  });
});

describe('Rohmaterial im Ordner', () => {
  const ctx = (a, over = {}) => ({ team: true, canUpload: true, resolved: { item: { id: 'r1', type: 'roh', name: 'X', asset: a } }, ...over });

  it('Status: in Sichtung, Bitte ersetzen, angenommen, Team-Upload ohne', () => {
    expect(rohSichtungStatus({ sichtung: 'in_sichtung' }).label).toBe('In Sichtung');
    expect(rohSichtungStatus({ sichtung: 'angenommen', ersetzen_grund: 'Ton fehlt' }).label).toBe('Bitte ersetzen');
    expect(rohSichtungStatus({ sichtung: 'angenommen' }).label).toBe('Angenommen');
    expect(rohSichtungStatus({ sichtung: null })).toBeNull();
  });

  it('Leiste: Annehmen nur in Sichtung, Markieren nur ohne Markierung, Original und Grund', () => {
    const offen = rohSichtungHtml(ctx({ sichtung: 'in_sichtung', original_name: 'IMG_4413.MOV' }));
    expect(offen).toContain('data-vb-roh-annehmen="r1"');
    expect(offen).toContain('data-vb-roh-ersetzen="r1"');
    expect(offen).toContain('Original: IMG_4413.MOV');
    const markiert = rohSichtungHtml(ctx({ sichtung: 'angenommen', ersetzen_grund: 'Unscharf ab Sekunde 12' }));
    expect(markiert).not.toContain('data-vb-roh-annehmen');
    expect(markiert).not.toContain('data-vb-roh-ersetzen');
    expect(markiert).toContain('Unscharf ab Sekunde 12');
    const rawCut = rohSichtungHtml(ctx({ sichtung: 'in_sichtung', raw_cut: true }));
    expect(rawCut).toContain('data-vb-roh-annehmen="r1"');
    expect(rawCut).not.toContain('data-vb-roh-ersetzen');
    expect(rohSichtungHtml(ctx({ sichtung: null }))).toBe('');
    expect(rohSichtungHtml(ctx({ sichtung: 'in_sichtung' }, { team: false }))).toBe('');
  });

  it('Markieren schreibt Grund, Zeit und Benutzer', () => {
    expect(ersetzenSpalten('Ton fehlt', 'b1', new Date('2026-12-18T10:00:00Z')))
      .toEqual({ ersetzen_grund: 'Ton fehlt', ersetzen_markiert_am: '2026-12-18T10:00:00.000Z', ersetzen_markiert_von: 'b1' });
  });
});

describe('Drawer', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  const z = { id: 'v1', label: 'Video 1', titel: 'Onlineshop', koop };
  const dateien = [
    { type: 'roh', id: 'a', asset: {}, name: 'Raw-Cut_01.mov', art: 'Raw Cut', meta: '1,2 GB' },
    { type: 'still', id: 'b', asset: {}, name: 'Bild_01.jpg', art: 'Bild', meta: '4 MB' },
  ];
  const eingeben = (panel, text) => {
    const t = panel.querySelector('[data-sichtung-text]');
    t.value = text;
    t.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('Zurück: nichts vorausgewählt, Knopf zählt mit, braucht Kommentar', async () => {
    const senden = vi.fn(async () => true);
    const { panel } = oeffneZurueckDrawer({ z, dateien, senden });
    const knopf = panel.querySelector('[data-sichtung-senden]');
    expect(panel.querySelector('.drawer-subtitle').textContent).toBe('Video 1 · Onlineshop');
    expect(panel.textContent).toContain('Kommentar an Julia (Pflicht)');
    expect(knopf.textContent.trim()).toBe('0 Dateien zurück an Creator');
    expect(knopf.disabled).toBe(true);
    const check = panel.querySelector('[data-sichtung-datei="a"]');
    check.checked = true;
    check.dispatchEvent(new Event('input', { bubbles: true }));
    expect(knopf.textContent.trim()).toBe('1 Datei zurück an Creator');
    expect(panel.textContent).toContain('1 von 2 Dateien in Sichtung gewählt. Die anderen bleiben in Sichtung.');
    expect(knopf.disabled).toBe(true);
    eingeben(panel, 'Rabatt-Einblendung fehlt.');
    expect(knopf.disabled).toBe(false);
    knopf.click();
    await vi.waitFor(() => expect(senden).toHaveBeenCalledWith([dateien[0]], 'Rabatt-Einblendung fehlt.'));
  });

  it('Zurück mit einer Datei: ohne Auswahl, Knopf „Zurück an Creator“', () => {
    const { panel } = oeffneZurueckDrawer({ z, dateien: [dateien[0]], senden: vi.fn() });
    expect(panel.querySelector('[data-sichtung-datei]')).toBeNull();
    expect(panel.querySelector('[data-sichtung-senden]').textContent.trim()).toBe('Zurück an Creator');
    expect(panel.textContent).toContain('Zurückgeben verbraucht keine Feedbackschleife.');
  });

  it('Rückmeldung: Text Pflicht, Überarbeitung optional, Hinweis aus dem Vertrag', async () => {
    const senden = vi.fn(async () => true);
    const { panel } = oeffneRueckmeldungDrawer({ z, info: Promise.resolve({ bisher: 0, vereinbart: 2 }), senden });
    await vi.waitFor(() => expect(panel.querySelector('[data-sichtung-schleife]').textContent).toMatch(/^Startet die erste von 2/));
    const knopf = panel.querySelector('[data-sichtung-senden]');
    expect(knopf.disabled).toBe(true);
    eingeben(panel, 'Greenscreen kleiner.');
    panel.querySelector('[data-sichtung-ueberarbeitung]').checked = true;
    knopf.click();
    await vi.waitFor(() => expect(senden).toHaveBeenCalledWith('Greenscreen kleiner.', true));
  });
});
