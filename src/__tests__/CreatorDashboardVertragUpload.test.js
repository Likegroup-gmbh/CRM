// Creator-Dashboard · Vertrag hochladen (Netlify) und prüfen (CRM).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRequire } from 'module';
import { createFakeSupabase } from './fixtures/fakeSupabase.js';
import { dateiHochladen } from '../modules/creator-dashboard/dashboardDateien.js';
import { bestaetigenSpalten, zurueckweisenSpalten } from '../modules/vertrag/vertragPruefung.js';
import { pruefAktionenHtml } from '../modules/vertrag/vertragPruefungMenue.js';
import { renderVertraegeTableBody } from '../modules/vertrag/VertraegeListRenderers.js';
import { GLOBAL_ACTIONS } from '../core/ActionsDropdownHandlers.js';
import { VERTRAG_STATUS_VALUES, vertragStatusLabel, statusOnFinalize } from '../modules/vertrag/vertragStatus.js';

const require = createRequire(import.meta.url);
const { createDashboardUpload } = require('../../netlify/functions/_shared/dashboard/upload.js');
const zielVertrag = require('../../netlify/functions/_shared/dashboard/zielVertrag.js');
const { ersterDownload } = require('../../netlify/functions/_shared/dashboard/datei.js');

const UP = '00000000-0000-4000-8000-000000000001';
const zugriff = (extra = {}) => ({
  kooperationId: 'k1', zugangId: 'z1', name: 'Michelle Veliu', vertrag: { id: 'v1', zustand: 'unterschreiben' }, ...extra
});
const commit = { drive_id: 'd1', item_id: 'i1', file_url: 'https://x.sharepoint.com/v.pdf', file_path: '/A/Vertraege/v.pdf', file_name: 'v.pdf' };

describe('Upload gehört zum Zugang', () => {
  const supabase = () => createFakeSupabase({
    tabellen: { ablage_upload: [{ id: UP, kontext: { dashboard: { ziel: 'vertrag', zugang_id: 'z1', kooperation_id: 'k1' } } }] }
  });

  it('weist fremde Uploads ab', async () => {
    const upload = createDashboardUpload({ supabase: supabase(), ablage: { sp: { driveId: 'd1' } } });
    await expect(upload.verwerfen({ uploadId: UP }, zugriff({ zugangId: 'z2' }))).rejects.toMatchObject({ status: 404 });
    await expect(upload.fertig({ uploadId: UP }, zugriff({ kooperationId: 'k2' }))).rejects.toMatchObject({ status: 404 });
  });

  it('startet nur, solange der Vertrag auf die Unterschrift wartet', async () => {
    const upload = createDashboardUpload({ supabase: supabase(), ablage: { sp: { driveId: 'd1' } } });
    const body = { ziel: 'vertrag', fileName: 'v.pdf', fileSize: 100 };
    await expect(upload.start(body, zugriff({ vertrag: { id: 'v1', zustand: 'pruefung' } }))).rejects.toMatchObject({ code: 'nicht_offen' });
    await expect(upload.start(body, zugriff({ vertrag: null }))).rejects.toMatchObject({ code: 'nicht_offen' });
    await expect(upload.start({ ...body, fileName: 'v.docx' }, zugriff())).rejects.toMatchObject({ code: 'bad_type' });
  });
});

describe('Ziel Vertrag', () => {
  const mitVertrag = (status, extra = {}) => createFakeSupabase({
    tabellen: { vertraege: [{ id: 'v1', status, zurueckgewiesen_grund: 'Seite 3', ...extra }] }
  });
  const jetzt = () => new Date('2026-12-08T13:20:00Z');

  it('legt die Datei als eingereicht ab und löscht die alte Rückmeldung', async () => {
    const supabase = mitVertrag('gesendet');
    const out = await zielVertrag.fertig({ supabase, z: zugriff({ vertrag: { id: 'v1', zustand: 'erneut' } }), up: { kontext: { bezug_id: 'v1' } }, commit, jetzt });
    expect(out).toEqual({ zustand: 'pruefung', datei: { name: 'v.pdf' } });
    expect(supabase.db.vertraege[0]).toMatchObject({
      eingereicht_ablage: 'sharepoint', eingereicht_item_id: 'i1', eingereicht_path: '/A/Vertraege/v.pdf',
      eingereicht_am: '2026-12-08T13:20:00.000Z', eingereicht_von: 'Michelle Veliu', zurueckgewiesen_grund: null
    });
    expect(supabase.db.vertraege[0].dropbox_file_url).toBeUndefined();
  });

  it('schreibt nichts, wenn der Vertrag inzwischen unterschrieben ist', async () => {
    const supabase = mitVertrag('unterschrieben');
    await expect(zielVertrag.fertig({ supabase, z: zugriff(), up: { kontext: { bezug_id: 'v1' } }, commit, jetzt }))
      .rejects.toMatchObject({ code: 'nicht_offen' });
    expect(supabase.db.vertraege[0].eingereicht_item_id).toBeUndefined();
  });

  it('merkt sich nur den ersten Download im Dashboard', async () => {
    const supabase = createFakeSupabase({
      tabellen: { vertraege: [{ id: 'v1', dashboard_heruntergeladen_am: null }, { id: 'v2', dashboard_heruntergeladen_am: '2026-12-01T08:00:00Z' }] }
    });
    await ersterDownload(supabase, 'v1');
    await ersterDownload(supabase, 'v2');
    expect(supabase.db.vertraege[0].dashboard_heruntergeladen_am).toEqual(expect.any(String));
    expect(supabase.db.vertraege[1].dashboard_heruntergeladen_am).toBe('2026-12-01T08:00:00Z');
  });

  it('nimmt den Upload auch vor dem Download an', async () => {
    const upload = createDashboardUpload({ supabase: createFakeSupabase({ tabellen: {} }), ablage: { sp: { driveId: 'd1' } } });
    const body = { ziel: 'vertrag', fileName: 'v.docx', fileSize: 100 };
    await expect(upload.start(body, zugriff({ vertrag: { id: 'v1', zustand: 'herunterladen' } }))).rejects.toMatchObject({ code: 'bad_type' });
  });

  it('weist einen Upload für einen anderen Vertrag ab', async () => {
    await expect(zielVertrag.fertig({ supabase: mitVertrag('gesendet'), z: zugriff(), up: { kontext: { bezug_id: 'v9' } }, commit, jetzt }))
      .rejects.toMatchObject({ code: 'nicht_offen' });
  });
});

describe('dateiHochladen', () => {
  afterEach(() => vi.unstubAllGlobals());

  const antworten = (fertigOk = true) => vi.fn(async (_url, init) => {
    const body = JSON.parse(init.body);
    const json = (status, data) => ({ ok: status < 400, status, json: async () => data });
    if (body.schritt === 'start') return json(200, { upload_id: UP, upload_url: 'https://sp/upload', chunk_bytes: 327680 });
    if (body.schritt === 'fertig') return fertigOk ? json(200, { zustand: 'pruefung' }) : json(409, { error: 'nicht offen', code: 'nicht_offen' });
    return json(200, { ok: true });
  });
  const basis = { token: 't', sitzung: 's', kooperationId: 'k1' };
  const file = { name: 'v.pdf', size: 100 };

  it('startet, lädt hoch und meldet fertig mit der Item-ID', async () => {
    const fetch = antworten();
    vi.stubGlobal('fetch', fetch);
    const out = await dateiHochladen(basis, { ziel: 'vertrag', file, uploadImpl: async () => ({ id: 'i1' }) });
    expect(out).toMatchObject({ ok: true, data: { zustand: 'pruefung' } });
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toMatchObject({ schritt: 'fertig', uploadId: UP, itemId: 'i1', token: 't', kooperationId: 'k1' });
  });

  it('verwirft, wenn das Hochladen scheitert', async () => {
    const fetch = antworten();
    vi.stubGlobal('fetch', fetch);
    const out = await dateiHochladen(basis, { ziel: 'vertrag', file, uploadImpl: async () => { throw new Error('netz'); } });
    expect(out).toMatchObject({ ok: false, fehler: 'Fehlgeschlagen — bitte erneut versuchen' });
    expect(JSON.parse(fetch.mock.calls[1][1].body).schritt).toBe('verwerfen');
  });

  it('gibt Fehler vom Server mit Code weiter', async () => {
    vi.stubGlobal('fetch', antworten(false));
    const out = await dateiHochladen(basis, { ziel: 'vertrag', file, uploadImpl: async () => ({ id: 'i1' }) });
    expect(out).toMatchObject({ ok: false, code: 'nicht_offen', status: 409 });
  });
});

describe('Vertrag prüfen im CRM', () => {
  const row = {
    id: 'v1', eingereicht_ablage: 'sharepoint', eingereicht_drive_id: 'd1', eingereicht_item_id: 'i1',
    eingereicht_url: 'https://x.sharepoint.com/v.pdf', eingereicht_path: '/A/v.pdf'
  };
  const jetzt = new Date('2026-12-09T08:00:00Z');

  it('Bestätigen macht die eingereichte Datei zur unterschriebenen', () => {
    expect(bestaetigenSpalten(row, 'b1', jetzt)).toEqual({
      signiert_ablage: 'sharepoint', signiert_drive_id: 'd1', signiert_item_id: 'i1',
      dropbox_file_url: 'https://x.sharepoint.com/v.pdf', dropbox_file_path: '/A/v.pdf',
      eingereicht_ablage: 'dropbox', eingereicht_drive_id: null, eingereicht_item_id: null, eingereicht_url: null, eingereicht_path: null,
      bestaetigt_am: '2026-12-09T08:00:00.000Z', bestaetigt_von: 'b1', status: 'unterschrieben'
    });
  });

  it('Zurückweisen leert die Datei und merkt den Grund', () => {
    expect(zurueckweisenSpalten('Seite 3 fehlt', 'b1', jetzt)).toMatchObject({
      eingereicht_item_id: null, eingereicht_url: null, eingereicht_am: null,
      zurueckgewiesen_grund: 'Seite 3 fehlt', zurueckgewiesen_am: '2026-12-09T08:00:00.000Z', zurueckgewiesen_von: 'b1'
    });
  });

  it('zeigt die Prüf-Aktionen nur bei Zur Prüfung und mit Schreibrecht', () => {
    const html = pruefAktionenHtml({ id: 'v1', status: 'zur_pruefung' }, true);
    expect(html).toContain('data-action="vertrag-bestaetigen"');
    expect(html).toContain('data-action="vertrag-eingereicht-ansehen"');
    expect(html).toContain('data-action="vertrag-zurueckweisen"');
    expect(pruefAktionenHtml({ id: 'v1', status: 'zur_pruefung' }, false)).toBe('');
    expect(pruefAktionenHtml({ id: 'v1', status: 'gesendet' }, true)).toBe('');
    ['vertrag-bestaetigen', 'vertrag-eingereicht-ansehen', 'vertrag-zurueckweisen']
      .forEach((a) => expect(GLOBAL_ACTIONS.has(a)).toBe(true));
  });

  it('zeigt in der Spalte Unterschrieben „Prüfen“ statt „Hochladen“, solange der Upload wartet', () => {
    const zeile = (status, canEdit) => renderVertraegeTableBody([{ id: 'v1', name: 'V', status, is_draft: false }], { canBulkDelete: false, canEdit, isAdmin: false });
    expect(zeile('zur_pruefung', true)).toContain('contract-signed-action--pruefen');
    expect(zeile('zur_pruefung', true)).not.toContain('contract-signed-action--upload');
    expect(zeile('gesendet', true)).toContain('contract-signed-action--upload');
    expect(zeile('zur_pruefung', false)).not.toContain('contract-signed-action--pruefen');
  });

  it('kennt den Status Zur Prüfung und behält ihn beim Finalisieren', () => {
    expect(VERTRAG_STATUS_VALUES).toContain('zur_pruefung');
    expect(vertragStatusLabel('zur_pruefung')).toBe('Zur Prüfung');
    expect(statusOnFinalize('zur_pruefung')).toBe('zur_pruefung');
  });
});
