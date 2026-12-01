import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { setupVideoLink, K1, V1, V2, MA, KUNDE, ADMIN } from './ablageVideoLinkTestKit.js';

const require = createRequire(import.meta.url);
const { createFremdlink, linkPruefen, tenantHosts } = require('../../netlify/functions/_shared/ablage/fremdlink.js');
const { GraphError } = require('../../netlify/functions/_shared/ablage/graph.js');

const DATEI_URL = 'https://firma.sharepoint.com/:v:/s/Team/EabcDatei';
const ORDNER_URL = 'https://firma-my.sharepoint.com/:f:/p/anna/EabcOrdner';

/** Graph-Nachbau: Dateien tragen eine downloadUrl, Ordner nicht. */
function graphSp() {
  const calls = [];
  const items = {
    datei: { id: 'datei', name: 'Final.mp4', size: 50, file: {} },
    ordner: { id: 'ordner', name: 'Lieferung', folder: {} },
    k1: { id: 'k1', name: 'A.mp4', size: 10, file: {}, parent: 'ordner' },
    k2: { id: 'k2', name: '.DS_Store', size: 1, file: {}, parent: 'ordner' },
    k3: { id: 'k3', name: 'Unterordner', folder: {}, parent: 'ordner' },
  };
  const links = { [DATEI_URL]: 'datei', [ORDNER_URL]: 'ordner' };
  return {
    driveId: 'd1',
    calls,
    async freigabeAufloesen(url) {
      calls.push(['aufloesen', url]);
      const it = items[links[url]];
      if (!it) throw new GraphError(404, 'itemNotFound', 'nicht gefunden');
      return { driveId: 'd2', itemId: it.id, name: it.name, groesse: it.size, ordner: !!it.folder };
    },
    async downloadUrl(itemId, { drive } = {}) {
      calls.push(['downloadUrl', itemId, drive]);
      const it = items[itemId];
      return it ? { url: it.file ? `https://dl.test/${itemId}` : null, name: it.name, groesse: it.size } : null;
    },
    async kinder(itemId, _select, { drive } = {}) {
      calls.push(['kinder', itemId, drive]);
      return Object.values(items).filter((i) => i.parent === itemId).map((i) => ({ ...i, lastModifiedDateTime: '2026-11-01T00:00:00Z' }));
    },
    async downloadUrls(ids, { drive } = {}) {
      calls.push(['downloadUrls', ids, drive]);
      return new Map(ids.map((i) => [i, `https://dl.test/${i}`]));
    },
    async freigabeEntfernen(itemId, permissionId, { drive } = {}) {
      calls.push(['freigabeEntfernen', itemId, permissionId, drive]);
      return true;
    },
  };
}

function setup(opts) {
  const t = setupVideoLink(opts);
  const sp = graphSp();
  const ablage = { sp, konfig: { host: 'firma.sharepoint.com' } };
  return { ...t, sp, fremd: createFremdlink({ supabase: t.supabase, ablage, jetzt: t.jetzt }) };
}

const rufe = (t, aktion, benutzer, body) => t.fremd[aktion]({ benutzer, caller: t.caller, body });
const video = (t, vid) => t.supabase.db.kooperation_videos.find((v) => v.id === vid);

describe('linkPruefen', () => {
  it('nur https-SharePoint-Links des eigenen Tenants (Site und OneDrive)', () => {
    expect([...tenantHosts('firma.sharepoint.com')]).toEqual(['firma.sharepoint.com', 'firma-my.sharepoint.com']);
    expect(linkPruefen(` ${ORDNER_URL} `, 'firma.sharepoint.com')).toBe(ORDNER_URL);
    expect(() => linkPruefen('https://andere.sharepoint.com/x', 'firma.sharepoint.com')).toThrow(expect.objectContaining({ code: 'fremder_tenant' }));
    expect(() => linkPruefen('http://firma.sharepoint.com/x', 'firma.sharepoint.com')).toThrow(expect.objectContaining({ code: 'link_ungueltig' }));
    expect(() => linkPruefen('https://dropbox.com/x', 'firma.sharepoint.com')).toThrow(expect.objectContaining({ code: 'link_ungueltig' }));
    expect(() => linkPruefen('kein link', '')).toThrow(expect.objectContaining({ code: 'link_ungueltig' }));
  });
});

describe('ablage-fremdlink', () => {
  it('hinterlegen löst auf und speichert Link, Drive und Item; ersetzen widerruft alte Kunden-Links', async () => {
    const t = setup();
    const r = await rufe(t, 'hinterlegen', MA, { video_id: V1, url: DATEI_URL });
    expect(r).toEqual({ sharepoint_link: DATEI_URL, name: 'Final.mp4', ordner: false, vorher: null });
    expect(video(t, V1)).toMatchObject({ sharepoint_link: DATEI_URL, sharepoint_drive_id: 'd2', sharepoint_item_id: 'datei' });

    t.supabase.db.ablage_freigabelink.push({ id: 'l1', drive_id: 'd2', item_id: 'datei', permission_id: 'p1', kooperation_id: K1, ordner_art: 'fremdlink', widerrufen_at: null });
    const r2 = await rufe(t, 'hinterlegen', ADMIN, { video_id: V1, url: ORDNER_URL });
    expect(r2).toMatchObject({ ordner: true, vorher: DATEI_URL });
    expect(t.sp.calls).toContainEqual(['freigabeEntfernen', 'datei', 'p1', 'd2']);
    expect(t.supabase.db.ablage_freigabelink[0]).toMatchObject({ widerruf_grund: 'fremdlink_ersetzt' });
  });

  it('unbekannter oder fremder Link: 422, nichts gespeichert', async () => {
    const t = setup();
    await expect(rufe(t, 'hinterlegen', MA, { video_id: V1, url: 'https://firma.sharepoint.com/unbekannt' }))
      .rejects.toMatchObject({ status: 422, code: 'link_unbekannt' });
    await expect(rufe(t, 'hinterlegen', MA, { video_id: V1, url: 'https://andere.sharepoint.com/x' }))
      .rejects.toMatchObject({ status: 422, code: 'fremder_tenant' });
    expect(video(t, V1).sharepoint_link).toBeUndefined();
  });

  it('schreiben nur Team mit Zugriff; Kunden lesen Dateien', async () => {
    const t = setup({ videos: { [V1]: { sharepoint_link: DATEI_URL, sharepoint_drive_id: 'd2', sharepoint_item_id: 'datei' } } });
    await expect(rufe(t, 'hinterlegen', KUNDE, { video_id: V1, url: DATEI_URL })).rejects.toMatchObject({ status: 403 });
    await expect(rufe(t, 'entfernen', KUNDE, { video_id: V1 })).rejects.toMatchObject({ status: 403 });
    await expect(rufe(t, 'hinterlegen', MA, { video_id: V2, url: DATEI_URL })).rejects.toMatchObject({ status: 404 });
    await expect(rufe(t, 'dateien', null, { video_id: V1 })).rejects.toMatchObject({ status: 403 });
    const { dateien } = await rufe(t, 'dateien', KUNDE, { video_id: V1 });
    expect(dateien).toEqual([{ name: 'Final.mp4', groesse: 50, url: 'https://dl.test/datei' }]);
    expect(t.sp.calls).toContainEqual(['downloadUrl', 'datei', 'd2']);
  });

  it('dateien eines Ordners: nur Dateien direkt darin, ohne Systemdateien, im fremden Drive', async () => {
    const t = setup({ videos: { [V1]: { sharepoint_link: ORDNER_URL, sharepoint_drive_id: 'd2', sharepoint_item_id: 'ordner' } } });
    const { dateien } = await rufe(t, 'dateien', MA, { video_id: V1 });
    expect(dateien).toEqual([{ name: 'A.mp4', groesse: 10, url: 'https://dl.test/k1', geaendert: '2026-11-01T00:00:00Z' }]);
    expect(t.sp.calls).toContainEqual(['downloadUrls', ['k1'], 'd2']);
  });

  it('entfernen leert die Spalten, widerruft Kunden-Links und meldet den alten Link fürs Rückgängig', async () => {
    const t = setup({ videos: { [V1]: { sharepoint_link: DATEI_URL, sharepoint_drive_id: 'd2', sharepoint_item_id: 'datei' } } });
    t.supabase.db.ablage_freigabelink.push({ id: 'l1', drive_id: 'd2', item_id: 'datei', permission_id: 'p1', kooperation_id: K1, ordner_art: 'fremdlink', widerrufen_at: null });
    expect(await rufe(t, 'entfernen', MA, { video_id: V1 })).toEqual({ ok: true, vorher: DATEI_URL });
    expect(video(t, V1)).toMatchObject({ sharepoint_link: null, sharepoint_drive_id: null, sharepoint_item_id: null });
    expect(t.supabase.db.ablage_freigabelink[0]).toMatchObject({ widerruf_grund: 'fremdlink_entfernt' });
    expect(await rufe(t, 'entfernen', MA, { video_id: V1 })).toEqual({ ok: true, vorher: null });
    const { dateien } = await rufe(t, 'dateien', MA, { video_id: V1 });
    expect(dateien).toEqual([]);
  });
});
