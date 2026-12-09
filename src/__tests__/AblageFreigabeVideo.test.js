import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { setupVideoLink, K1, V1, V2, V3, MA, KUNDE } from './ablageVideoLinkTestKit.js';

const require = createRequire(import.meta.url);
const { createFreigabe } = require('../../netlify/functions/_shared/ablage/freigabe.js');

const asset = (o) => ({ ablage: 'sharepoint', drive_id: 'd1', video_id: V1, is_final: false, version_number: 1, created_at: '2026-11-01T00:00:00Z', ...o });

function setup(opts) {
  const t = setupVideoLink(opts);
  return { ...t, freigabe: createFreigabe({ supabase: t.supabase, ablage: { sp: t.sp }, jetzt: t.jetzt }) };
}

const erstellen = (t, benutzer, body) => t.freigabe.erstellen({ benutzer, caller: t.caller, body });

describe('ablage-freigabe: einzelnes Video', () => {
  it('nimmt das Final im ersten Standardformat vor anderen Formaten und Fassungen', async () => {
    const t = setup({
      assets: [
        asset({ item_id: 'v3', version_number: 3 }),
        asset({ item_id: 'f45', is_final: true, variant_name: '4:5' }),
        asset({ item_id: 'f916', is_final: true, variant_name: '9:16' }),
        asset({ item_id: 'dbx', ablage: 'dropbox' }),
      ],
    });
    const l = await erstellen(t, KUNDE, { video_id: V1 });
    expect(l.url).toMatch(/^https:\/\/share\.test\//);
    expect(t.drives[0]).toEqual(['leselink', 'f916', 'd1']);
    expect(t.supabase.db.ablage_freigabelink[0]).toMatchObject({ item_id: 'f916', drive_id: 'd1', kooperation_id: K1, ordner_art: 'datei', erstellt_von: 'ku' });

    const l2 = await erstellen(t, MA, { video_id: V1 });
    expect(l2.id).toBe(l.id);
  });

  it('ohne Final die jüngste Fassung, bei gleicher Fassung die neuere Datei', async () => {
    const t = setup({
      assets: [
        asset({ item_id: 'v1', version_number: 1 }),
        asset({ item_id: 'v2alt', version_number: 2, created_at: '2026-11-02T00:00:00Z' }),
        asset({ item_id: 'v2neu', version_number: 2, created_at: '2026-11-03T00:00:00Z' }),
      ],
    });
    await erstellen(t, KUNDE, { video_id: V1 });
    expect(t.drives[0][1]).toBe('v2neu');
  });

  it('ohne Datei der hinterlegte SharePoint-Link, auch in einem anderen Drive; Widerruf dort', async () => {
    const t = setup({ videos: { [V3]: { sharepoint_link: 'https://firma.sharepoint.com/x', sharepoint_drive_id: 'd2', sharepoint_item_id: 'fremd' } } });
    const l = await erstellen(t, MA, { video_id: V3 });
    expect(t.drives[0]).toEqual(['leselink', 'fremd', 'd2']);
    expect(t.supabase.db.ablage_freigabelink[0]).toMatchObject({ item_id: 'fremd', drive_id: 'd2', ordner_art: 'fremdlink', kooperation_id: K1 });

    expect(await t.freigabe.widerrufen({ benutzer: MA, caller: t.caller, body: { id: l.id } })).toEqual({ ok: true });
    expect(t.drives.at(-1)).toEqual(['freigabeEntfernen', 'fremd', 'd2']);
  });

  it('ohne Datei und ohne Link: 409 nicht_sharepoint', async () => {
    const t = setup();
    await expect(erstellen(t, KUNDE, { video_id: V1 })).rejects.toMatchObject({ status: 409, code: 'nicht_sharepoint' });
  });

  it('Zugriff: Gast 403, fremde Kooperation 404, ungültige ID 400', async () => {
    const t = setup({ assets: [asset({ item_id: 'x', video_id: V2 })] });
    await expect(erstellen(t, null, { video_id: V1 })).rejects.toMatchObject({ status: 403 });
    await expect(erstellen(t, MA, { video_id: V2 })).rejects.toMatchObject({ status: 404 });
    await expect(erstellen(t, KUNDE, { video_id: V2 })).rejects.toMatchObject({ status: 404 });
    await expect(erstellen(t, KUNDE, { video_id: 'kaputt' })).rejects.toMatchObject({ status: 400 });
    expect(t.drives).toHaveLength(0);
  });
});
