// Creator-Dashboard · Tab Videos: Upload-Regeln und -Ziele (Netlify).
import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { createFakeSupabase } from './fixtures/fakeSupabase.js';

const require = createRequire(import.meta.url);
const R = require('../../netlify/functions/_shared/dashboard/medienRegeln.js');
const zielMedien = require('../../netlify/functions/_shared/dashboard/zielMedien.js');
const zielErsetzen = require('../../netlify/functions/_shared/dashboard/zielErsetzen.js');

const zugriff = (extra = {}) => ({
  kooperationId: 'k1', zugangId: 'z1', name: 'Julia', creatorName: 'Julia Laß', lieferart: 'raw_cut', rohmaterial: true, ...extra,
});
const V1 = '00000000-0000-4000-8000-0000000000a1';
const V2 = '00000000-0000-4000-8000-0000000000a2';
const A1 = '00000000-0000-4000-8000-0000000000b1';

function fakeAblage() {
  const sessions = [];
  const roh = { item_id: 'roh', pfad: '/K/Rohmaterial', typ: 'rohmaterial', art: 'typ' };
  return {
    sessions,
    sp: {
      driveId: 'd1',
      item: async (id) => ({ id, name: 'JuliaLass_Video-2_Kueche_01.mov', parentReference: { id: 'p1' }, webUrl: `https://sp/${id}` }),
      uploadSession: async (parent, name) => { sessions.push({ parent, name }); return { uploadUrl: 'https://up' }; },
      uploadSessionFuerItem: async (id) => { sessions.push({ item: id }); return { uploadUrl: 'https://up' }; },
      sessionVerwerfen: async () => {},
    },
    ordner: {
      zielOrdner: async (ctx) => (ctx.typ === 'roh'
        ? { ordner: roh, link: roh }
        : { ordner: { item_id: 'fs', pfad: `/K/Videos/Video_2/Feedbackschleife_${ctx.version_number}` }, link: { item_id: 'v2' } }),
      rohUnterordner: async (e, name) => ({ item_id: `${e.item_id}/${name}`, pfad: `${e.pfad}/${name}` }),
    },
  };
}

const db = (extra = {}) => createFakeSupabase({
  tabellen: {
    kooperationen: [{ id: 'k1', name: 'K' }],
    kooperation_videos: [
      { id: V1, kooperation_id: 'k1', position: 2, freigabe: false },
      { id: V2, kooperation_id: 'k9', position: 1, freigabe: false },
    ],
    ablage_upload: [],
    ...extra,
  },
});

describe('medienRegeln', () => {
  it('prüft Dateityp und 10 GB je Ziel', () => {
    expect(() => R.pruefeDatei(R.ZIEL.rawcut, { fileName: 'a.jpg', fileSize: 1 })).toThrow('Dieser Dateityp ist hier nicht erlaubt');
    expect(() => R.pruefeDatei(R.ZIEL.rohmaterial, { fileName: 'a.zip', fileSize: 11 * 1024 ** 3 })).toThrow('Datei zu groß');
    expect(R.pruefeDatei(R.ZIEL.story, { fileName: 'Story.HEIC', fileSize: 5 })).toMatchObject({ ext: 'heic' });
  });

  it('benennt Rohmaterial nach Creator, Content-Stück, Bezeichnung und Laufnummer', () => {
    expect(R.rohName('Julia Laß', 2, 'Raw Cut', 1)).toBe('JuliaLass_Video-2_Raw-Cut_01');
    expect(R.rohName('Julia Laß', null, 'B Roll', 1)).toBe('JuliaLass_Allgemein_B-Roll_01');
    expect(R.rohName('Julia Laß', 4, '', 12)).toBe('JuliaLass_Video-4_12');
    expect(R.rohName('Julia Laß', 2, 'Küche', 3)).toBe('JuliaLass_Video-2_Kueche_03');
  });

  it('zählt die Laufnummer je Content-Stück und Bezeichnung', () => {
    const zeilen = [
      { video_id: 'v2', bezeichnung: 'Küche', laufnummer: 1 },
      { video_id: 'v2', bezeichnung: 'kueche', laufnummer: 2 },
      { video_id: 'v4', bezeichnung: 'Küche', laufnummer: 7 },
      { video_id: null, bezeichnung: null, laufnummer: 4 },
    ];
    expect(R.naechsteLaufnummer(zeilen, 'v2', 'Küche')).toBe(3);
    expect(R.naechsteLaufnummer(zeilen, 'v2', 'App')).toBe(1);
    expect(R.naechsteLaufnummer(zeilen, null, '')).toBe(5);
  });

  it('Zurückgeben verbraucht keine Feedbackschleife', () => {
    expect(R.schleifeVon([{ art: 'zurueck' }, { art: 'zurueck' }])).toBe(1);
    expect(R.schleifeVon([{ art: 'rueckmeldung', ueberarbeitung: true }])).toBe(2);
  });

  it('sperrt die Hauptdatei in Sichtung und nach dem Annehmen bis zur Überarbeitung', () => {
    expect(R.hauptSperre([], [])).toBeNull();
    expect(R.hauptSperre([{ sichtung: 'in_sichtung', created_at: '1' }], [])).toMatch(/ansieht|ansehen|gerade/);
    const angenommen = [{ sichtung: 'angenommen', created_at: '2026-12-10' }];
    expect(R.hauptSperre(angenommen, [])).toMatch(/angenommen/);
    expect(R.hauptSperre(angenommen, [{ ueberarbeitung: true, created_at: '2026-12-11' }])).toBeNull();
    expect(R.hauptSperre(angenommen, [{ ueberarbeitung: true, created_at: '2026-12-09' }])).toMatch(/angenommen/);
  });
});

describe('zielMedien.start', () => {
  const body = (extra = {}) => ({ ziel: 'rawcut', videoId: V1, fileName: 'mein schnitt.mov', fileSize: 100, ...extra });

  it('weist falsche Lieferart, fremde Stücke und Freigegebenes ab', async () => {
    const a = { supabase: db(), ablage: fakeAblage() };
    await expect(zielMedien.start({ ...a, z: zugriff({ lieferart: 'fertig' }), body: body() })).rejects.toMatchObject({ code: 'falsche_lieferart' });
    await expect(zielMedien.start({ ...a, z: zugriff(), body: body({ videoId: V2 }) })).rejects.toMatchObject({ code: 'ohne_video' });
    await expect(zielMedien.start({ ...a, z: zugriff(), body: body({ ziel: 'bilder', videoId: undefined, fileName: 'a.jpg' }) }))
      .rejects.toMatchObject({ code: 'ohne_video' });
    const frei = db({ kooperation_videos: [{ id: V1, kooperation_id: 'k1', position: 2, freigabe: true }] });
    await expect(zielMedien.start({ supabase: frei, ablage: fakeAblage(), z: zugriff(), body: body() })).rejects.toMatchObject({ code: 'freigegeben' });
  });

  it('lässt keinen zweiten Raw Cut zu, solange einer in Sichtung ist', async () => {
    const supabase = db({ kooperation_rohmaterial_asset: [{ id: 'r1', video_id: V1, raw_cut: true, sichtung: 'in_sichtung', created_at: '1' }] });
    await expect(zielMedien.start({ supabase, ablage: fakeAblage(), z: zugriff(), body: body() })).rejects.toMatchObject({ code: 'gesperrt' });
  });

  it('legt den Raw Cut unter Rohmaterial/<Creator>/Video_N mit neuem Namen ab', async () => {
    const supabase = db();
    const ablage = fakeAblage();
    const out = await zielMedien.start({ supabase, ablage, z: zugriff(), body: body() });
    expect(ablage.sessions[0]).toEqual({ parent: 'roh/Julia Laß/Video_2', name: 'JuliaLass_Video-2_Raw-Cut_01.mov' });
    expect(out.file_name).toBe('JuliaLass_Video-2_Raw-Cut_01.mov');
    expect(supabase.db.ablage_upload[0].kontext).toMatchObject({
      typ: 'roh',
      asset_extra: { sichtung: 'in_sichtung', raw_cut: true, video_id: V1, laufnummer: 1, original_name: 'mein schnitt.mov' },
      dashboard: { ziel: 'rawcut', zugang_id: 'z1', kooperation_id: 'k1' },
    });
  });

  it('legt Allgemeines Rohmaterial direkt in den Creator-Ordner', async () => {
    const ablage = fakeAblage();
    await zielMedien.start({ supabase: db(), ablage, z: zugriff(), body: { ziel: 'rohmaterial', fileName: 'x.mp4', fileSize: 5, bezeichnung: 'B Roll' } });
    expect(ablage.sessions[0]).toEqual({ parent: 'roh/Julia Laß', name: 'JuliaLass_Allgemein_B-Roll_01.mp4' });
  });

  it('legt das fertige Video in die Feedbackschleife nach den angefragten Überarbeitungen', async () => {
    const supabase = db({ kooperation_video_rueckmeldung: [
      { video_id: V1, art: 'rueckmeldung', ueberarbeitung: true, created_at: '2026-12-11' },
      { video_id: V1, art: 'zurueck', ueberarbeitung: false, created_at: '2026-12-12' },
    ] });
    const ablage = fakeAblage();
    await zielMedien.start({ supabase, ablage, z: zugriff({ lieferart: 'fertig' }), body: body({ ziel: 'video', fileName: 'Final.mp4' }) });
    expect(ablage.sessions[0]).toEqual({ parent: 'fs', name: 'Final.mp4' });
    expect(supabase.db.ablage_upload[0].kontext).toMatchObject({ typ: 'video', version_number: 2, asset_extra: { sichtung: 'in_sichtung' } });
  });
});

describe('zielMedien.fertig', () => {
  const commit = {
    ablage: 'sharepoint', drive_id: 'd1', item_id: 'i1', file_url: 'https://sp/i1', file_path: '/K/Rohmaterial/a.mov',
    file_name: 'JuliaLass_Video-2_Raw-Cut_01.mov', file_size: 100, folder_url: 'https://sp/roh',
  };

  it('schreibt die Datei in Sichtung, mit Originalname', async () => {
    const supabase = db({ kooperation_rohmaterial_asset: [] });
    const up = { kontext: { typ: 'roh', kooperation_id: 'k1', asset_extra: { sichtung: 'in_sichtung', raw_cut: true, video_id: V1, original_name: 'mein schnitt.mov' } } };
    const out = await zielMedien.fertig({ supabase, up, commit });
    expect(out).toMatchObject({ datei: { name: 'mein schnitt.mov' }, sichtung: 'in_sichtung' });
    expect(supabase.db.kooperation_rohmaterial_asset[0]).toMatchObject({ raw_cut: true, video_id: V1, folder_url: 'https://sp/roh', item_id: 'i1' });
  });
});

describe('storySlot', () => {
  it('nimmt den ersten Slot ohne Datei in der Schleife, sonst einen neuen', async () => {
    const supabase = createFakeSupabase({ tabellen: {
      kooperation_story: [{ id: 's1', video_id: V1, slot_index: 1 }, { id: 's2', video_id: V1, slot_index: 2 }],
      kooperation_story_asset: [{ story_id: 's1', video_id: V1, version_number: 1, is_final: false }],
    } });
    expect(await zielMedien.storySlot(supabase, V1, 1)).toBe('s2');
    supabase.db.kooperation_story_asset.push({ story_id: 's2', video_id: V1, version_number: 1, is_final: false });
    const neu = await zielMedien.storySlot(supabase, V1, 1);
    expect(supabase.db.kooperation_story.find((s) => s.id === neu)).toMatchObject({ slot_index: 3, slot_name: 'Story 3' });
  });
});

describe('zielErsetzen', () => {
  const zeile = (extra = {}) => ({
    id: A1, kooperation_id: 'k1', sichtung: 'angenommen', ablage: 'sharepoint', drive_id: 'd1', item_id: 'i9',
    file_path: '/K/Rohmaterial/Julia Laß/Video_2/JuliaLass_Video-2_Kueche_01.mov', ersetzen_grund: 'Ton fehlt', ...extra,
  });

  it('ersetzt nur markierte Dateien', async () => {
    const supabase = db({ kooperation_rohmaterial_asset: [zeile({ ersetzen_grund: null })] });
    await expect(zielErsetzen.start({ supabase, ablage: fakeAblage(), z: zugriff(), body: { assetId: A1, fileName: 'neu.mov', fileSize: 5 } }))
      .rejects.toMatchObject({ code: 'nicht_markiert' });
  });

  it('lädt eine neue Version desselben Items unter demselben Namen hoch', async () => {
    const supabase = db({ kooperation_rohmaterial_asset: [zeile()] });
    const ablage = fakeAblage();
    const out = await zielErsetzen.start({ supabase, ablage, z: zugriff(), body: { assetId: A1, fileName: 'neu.mp4', fileSize: 5 } });
    expect(ablage.sessions[0]).toEqual({ item: 'i9' });
    expect(out.file_name).toBe('JuliaLass_Video-2_Kueche_01.mp4');
    expect(supabase.db.ablage_upload[0].kontext).toMatchObject({ gleiches_item: true, ersetzen_id: A1 });
  });

  it('nach dem Hochladen ist die Markierung weg und die Datei wieder in Sichtung', async () => {
    const supabase = db({ kooperation_rohmaterial_asset: [zeile()] });
    const up = { kontext: { ersetzen_id: A1, asset_extra: { original_name: 'neu.mov' } } };
    const commit = { ablage: 'sharepoint', drive_id: 'd1', item_id: 'i9', file_name: 'JuliaLass_Video-2_Kueche_01.mov', file_size: 9 };
    await zielErsetzen.fertig({ supabase, z: zugriff(), up, commit });
    expect(supabase.db.kooperation_rohmaterial_asset[0]).toMatchObject({ sichtung: 'in_sichtung', ersetzen_grund: null, original_name: 'neu.mov', file_size: 9 });
  });
});
