// TikTok-Link-Abruf der Auswertung (ADR 0094): Apify-Lauf für ein Video, Polling über die runId
// und der Handler post-link-abruf, der den Post schreibt. Apify ist ein Fake, es läuft nichts.

import { describe, expect, it, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  holeTikTokVideo, kennzahlenAusVideo, videoAusItems, eingabeFuer, videoIdAus
} = require('../../netlify/functions/_shared/tiktok/post-abruf.js');
const { createHandler, tiktokPatch } = require('../../netlify/functions/post-link-abruf.js');

const POST_ID = '11111111-2222-3333-4444-555555555555';
const VIDEO_ID = '7301234567890123456';
const LINK = `https://www.tiktok.com/@Lea.Berg/video/${VIDEO_ID}?is_from_webapp=1`;
const KANONISCH = `https://www.tiktok.com/@Lea.Berg/video/${VIDEO_ID}`;
const RUN_ID = 'run1234567890';

/** Dataset-Item des Actors clockworks/tiktok-scraper */
const item = (extra = {}) => ({
  id: VIDEO_ID,
  webVideoUrl: KANONISCH,
  text: 'Unboxing',
  createTimeISO: '2026-12-01T14:33:01.000Z',
  authorMeta: { name: 'lea.berg', nickName: 'Lea', fans: 1200 },
  playCount: 48210,
  diggCount: 3100,
  commentCount: 87,
  shareCount: 240,
  collectCount: 510,
  ...extra
});

const lauf = (extra = {}) => ({ runId: RUN_ID, status: 'SUCCEEDED', datasetId: 'ds1', fertig: true, ...extra });

const fakeApify = ({ start = { ok: true, lauf: lauf() }, stand = { ok: true, lauf: lauf() }, items = { ok: true, items: [item()] } } = {}) => ({
  apifyKonfig: vi.fn(() => ({ token: 't', actor: 'clockworks~tiktok-scraper', maxUsd: 0.5 })),
  laufStarten: vi.fn().mockResolvedValue(start),
  laufStand: vi.fn().mockResolvedValue(stand),
  laufItems: vi.fn().mockResolvedValue(items)
});

describe('Eingabe und Kennzahlen', () => {
  it('fragt genau ein Video an, ohne Query im Link', () => {
    expect(videoIdAus(LINK)).toBe(VIDEO_ID);
    const input = eingabeFuer(KANONISCH);
    expect(input).toMatchObject({ postURLs: [KANONISCH], profiles: [], resultsPerPage: 1, shouldDownloadVideos: false });
  });

  it('Kurzlinks tragen keine ID', () => {
    expect(videoIdAus('https://vm.tiktok.com/ZMabc123/')).toBeNull();
  });

  it('übernimmt Aufrufe, Likes, Kommentare, Geteilt und Gespeichert, was fehlt, fehlt', () => {
    const video = { aufrufe: 100, likes: 10, kommentare: 2, shares: 3, gespeichert: 4 };
    expect(kennzahlenAusVideo(video)).toEqual({ views: 100, likes: 10, comments: 2, shares: 3, saves: 4 });
    expect(kennzahlenAusVideo({ aufrufe: 100, likes: null, kommentare: 0 })).toEqual({ views: 100, comments: 0 });
  });
});

describe('Video aus den Items', () => {
  it('nimmt das Video mit der ID aus dem Link', () => {
    const res = videoAusItems([item({ id: '7300000000000000001' }), item()], KANONISCH);
    expect(res).toMatchObject({ ok: true, video: { id: VIDEO_ID, aufrufe: 48210, autor: 'lea.berg' } });
  });

  it('bei einem Kurzlink gilt das einzige Video', () => {
    expect(videoAusItems([item()], 'https://vm.tiktok.com/ZMabc123/').ok).toBe(true);
  });

  it('ein anderes Video als im Link wird nicht übernommen', () => {
    const res = videoAusItems([item({ id: '7300000000000000001' })], KANONISCH);
    expect(res).toEqual({ ok: false, error: 'TikTok lieferte ein anderes Video als das im Link' });
  });

  it('Fehler-Items werden übersetzt, ohne Grund bleibt ein allgemeiner Text', () => {
    expect(videoAusItems([{ errorCode: 'PRIVATE', error: 'Video is private' }], KANONISCH).error).toBe('Das Video ist privat');
    expect(videoAusItems([{ errorCode: 'X', error: 'Video not found' }], KANONISCH).error).toMatch(/gibt es nicht mehr/);
    expect(videoAusItems([], KANONISCH, lauf({ status: 'FAILED' })).error).toBe('Apify-Lauf endete mit FAILED');
    expect(videoAusItems([], KANONISCH, lauf()).error).toMatch(/liefert das Video nicht/);
  });
});

describe('Lauf: starten, weiterfragen, übernehmen', () => {
  it('startet mit 10 s Wartezeit und Kostendeckel und liefert das Video', async () => {
    const apify = fakeApify();
    const res = await holeTikTokVideo(LINK, { apify, env: {} });
    expect(res).toMatchObject({ ok: true, video: { id: VIDEO_ID } });
    const [konfig, input, opt] = apify.laufStarten.mock.calls[0];
    expect(konfig.maxUsd).toBe(0.5);
    expect(input.postURLs).toEqual([KANONISCH]);
    expect(opt).toEqual({ wartenS: 10 });
    expect(apify.laufStand).not.toHaveBeenCalled();
  });

  it('ist der Lauf nicht fertig, kommt die runId zurück', async () => {
    const apify = fakeApify({ start: { ok: true, lauf: lauf({ fertig: false, status: 'RUNNING' }) } });
    expect(await holeTikTokVideo(LINK, { apify, env: {} })).toEqual({ ok: true, pending: true, runId: RUN_ID });
    expect(apify.laufItems).not.toHaveBeenCalled();
  });

  it('mit runId wird der Stand abgefragt, kein zweiter Lauf gestartet', async () => {
    const apify = fakeApify();
    const res = await holeTikTokVideo(LINK, { runId: RUN_ID, apify, env: {} });
    expect(res.ok).toBe(true);
    expect(apify.laufStand).toHaveBeenCalledWith(expect.anything(), RUN_ID, { wartenS: 10 });
    expect(apify.laufStarten).not.toHaveBeenCalled();
  });

  it('ein Link ohne Video kostet keinen Lauf', async () => {
    const apify = fakeApify();
    for (const link of ['https://www.tiktok.com/@lea', 'https://www.tiktok.com/@lea/video/1', 'https://example.com/x']) {
      expect(await holeTikTokVideo(link, { apify, env: {} })).toEqual({ ok: false, error: 'Kein gültiger TikTok-Video-Link' });
    }
    expect(apify.laufStarten).not.toHaveBeenCalled();
  });

  it('ohne Token kein Lauf', async () => {
    const apify = fakeApify();
    apify.apifyKonfig.mockReturnValue({ token: '', actor: 'x', maxUsd: 0.5 });
    expect(await holeTikTokVideo(LINK, { apify, env: {} })).toEqual({ ok: false, error: 'APIFY_TOKEN fehlt in der Netlify-Umgebung' });
    expect(apify.laufStarten).not.toHaveBeenCalled();
  });

  it('reicht Apify-Fehler und fehlende Ergebnisse weiter', async () => {
    const abgelehnt = fakeApify({ start: { ok: false, status: 401, fehler: 'Apify lehnt den Token ab (401)' } });
    expect(await holeTikTokVideo(LINK, { apify: abgelehnt, env: {} })).toEqual({ ok: false, error: 'Apify lehnt den Token ab (401)' });

    const ohneDaten = fakeApify({ start: { ok: true, lauf: lauf({ datasetId: null, status: 'FAILED' }) } });
    expect((await holeTikTokVideo(LINK, { apify: ohneDaten, env: {} })).error).toBe('Apify-Lauf endete mit FAILED');

    const kaputt = fakeApify({ items: { ok: false, fehler: 'Apify HTTP 500' } });
    expect((await holeTikTokVideo(LINK, { apify: kaputt, env: {} })).error).toBe('Ergebnisse nicht abrufbar: Apify HTTP 500');
  });
});

describe('Handler: TikTok-Link', () => {
  const zeile = (extra = {}) => ({
    id: POST_ID, kooperation_id: 'ko1', plattform: 'tiktok', link: LINK, account_handle: 'marke',
    posted_at: null, metrics: {}, confidence: null, source: 'manuell', status: 'draft', ...extra
  });

  function setup({ post = zeile(), findTikTok } = {}) {
    const updates = [];
    const caller = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: post, error: null }) }) }) }) };
    const service = {
      from: () => ({
        update: (patch) => {
          updates.push(patch);
          return { eq: () => ({ select: () => ({ single: async () => ({ data: { ...post, ...patch }, error: null }) }) }) };
        }
      })
    };
    const abrufen = findTikTok || vi.fn().mockResolvedValue({ ok: true, video: { id: VIDEO_ID, url: KANONISCH, autor: 'Lea.Berg', datum: '2026-12-01T14:33:01.000Z', aufrufe: 48210, likes: 3100, kommentare: 87, shares: 240, gespeichert: 510 } });
    const findMedia = vi.fn();
    const handler = createHandler({
      verifyAuth: async () => ({ user: { id: 'u1' } }),
      callerClient: () => caller,
      serviceClient: () => service,
      findTikTok: abrufen,
      findMedia
    });
    const call = (body = { postId: POST_ID }) => handler({ httpMethod: 'POST', headers: { authorization: 'Bearer jwt' }, body: JSON.stringify(body) });
    return { call, updates, findTikTok: abrufen, findMedia };
  }

  it('schreibt Zahlen, Autor und Datum und bestätigt den Post', async () => {
    const { call, updates, findTikTok, findMedia } = setup();
    const res = await call();
    expect(res.statusCode).toBe(200);
    expect(findTikTok).toHaveBeenCalledWith(LINK, { runId: null });
    expect(findMedia).not.toHaveBeenCalled();
    expect(updates[0]).toMatchObject({
      plattform: 'tiktok', account_handle: 'lea.berg', posted_at: '2026-12-01', status: 'confirmed', source: 'api', confirmed_by: 'u1'
    });
    expect(updates[0].metrics).toEqual({ views: 48210, likes: 3100, comments: 87, shares: 240, saves: 510 });
    expect(updates[0].api_raw).toMatchObject({ quelle: 'apify', media_id: VIDEO_ID, username: 'lea.berg' });
    expect(JSON.parse(res.body).post.status).toBe('confirmed');
  });

  it('meldet pending mit runId, solange der Lauf läuft, und schreibt nichts', async () => {
    const { call, updates } = setup({ findTikTok: vi.fn().mockResolvedValue({ ok: true, pending: true, runId: RUN_ID }) });
    const res = await call();
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ ok: true, pending: true, runId: RUN_ID });
    expect(updates).toHaveLength(0);
  });

  it('reicht die runId der Nachfrage weiter', async () => {
    const { call, findTikTok } = setup();
    await call({ postId: POST_ID, runId: RUN_ID });
    expect(findTikTok).toHaveBeenCalledWith(LINK, { runId: RUN_ID });
  });

  it('eine ungültige runId wird abgewiesen', async () => {
    const { call, findTikTok } = setup();
    const res = await call({ postId: POST_ID, runId: '../x' });
    expect(res.statusCode).toBe(400);
    expect(findTikTok).not.toHaveBeenCalled();
  });

  it('Fehler von Apify oder TikTok: 502 mit Hinweis, der Post bleibt unberührt', async () => {
    const { call, updates } = setup({ findTikTok: vi.fn().mockResolvedValue({ ok: false, error: 'Das Video ist privat' }) });
    const res = await call();
    expect(res.statusCode).toBe(502);
    expect(JSON.parse(res.body).hint).toBe('TikTok-Abruf fehlgeschlagen: Das Video ist privat');
    expect(updates).toHaveLength(0);
  });

  it('ein TikTok-Profil-Link wird nicht abgerufen', async () => {
    const { call, findTikTok } = setup({ post: zeile({ link: 'https://www.tiktok.com/@lea' }) });
    const res = await call();
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).hint).toMatch(/TikTok-Video-Link/);
    expect(findTikTok).not.toHaveBeenCalled();
  });

  it('Werte aus dem Screenshot gewinnen, ein Entwurf mit KI-Werten bleibt Entwurf', () => {
    const vonKi = zeile({ metrics: { views: 50000, saves: 600 }, confidence: { views: 0.9, saves: 0.9 }, source: 'ki' });
    const video = { id: VIDEO_ID, autor: 'lea.berg', aufrufe: 48210, likes: 3100, shares: 240, gespeichert: 510 };
    const patch = tiktokPatch(vonKi, video, { userId: 'u1', jetzt: new Date('2026-12-08T10:00:00Z') });
    expect(patch.metrics).toEqual({ views: 50000, saves: 600, likes: 3100, shares: 240 });
    expect(patch.source).toBe('ki');
    expect(patch).not.toHaveProperty('status');
    expect(patch.measured_at).toBe('2026-12-08');
  });

  it('ohne Autor im Ergebnis bleibt der Account am Post stehen', () => {
    const patch = tiktokPatch(zeile(), { id: VIDEO_ID, aufrufe: 1 }, { userId: 'u1' });
    expect(patch.account_handle).toBe('marke');
  });
});
