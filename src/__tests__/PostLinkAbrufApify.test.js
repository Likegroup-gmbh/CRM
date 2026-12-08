import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createHandler } = require('../../netlify/functions/post-link-abruf.js');
const { findMediaViaApify, mediaAusItem, istCollab, eingabeFuer, wartenAus } = require('../../netlify/functions/_shared/instagram-post-apify.js');

const POST_ID = '11111111-2222-3333-4444-555555555555';
const LINK = 'https://www.instagram.com/p/DgaMj3Suako/?hl=de';

const item = (extra = {}) => ({
  id: '4042598856628218152',
  shortCode: 'DgaMj3Suako',
  type: 'Video',
  ownerUsername: 'deutschetelekom',
  timestamp: '2026-12-01T14:33:01.000Z',
  likesCount: 100,
  commentsCount: 8,
  videoPlayCount: 21681,
  url: 'https://www.instagram.com/p/DgaMj3Suako/',
  ...extra
});

const lauf = (extra = {}) => ({ runId: 'run1', status: 'SUCCEEDED', datasetId: 'ds1', fertig: true, ...extra });

/** Fake der Apify-Hilfen, nur was findMediaViaApify aufruft. */
const fakeApify = ({ start = { ok: true, lauf: lauf() }, items = { ok: true, items: [item()] } } = {}) => ({
  apifyKonfig: vi.fn(() => ({ token: 't', actor: 'apify~instagram-scraper', maxUsd: 0.5 })),
  laufStarten: vi.fn().mockResolvedValue(start),
  laufItems: vi.fn().mockResolvedValue(items),
  laufAbbrechen: vi.fn().mockResolvedValue({ ok: true })
});

describe('Apify-Item zu Media', () => {
  it('übernimmt Typ, Zähler, Datum und Link', () => {
    expect(mediaAusItem(item())).toEqual({
      id: '4042598856628218152',
      media_type: 'VIDEO',
      timestamp: '2026-12-01T14:33:01.000Z',
      permalink: 'https://www.instagram.com/p/DgaMj3Suako/',
      view_count: 21681,
      like_count: 100,
      comments_count: 8
    });
  });

  it('ausgeblendete Likes (-1) fehlen statt negativ zu zählen', () => {
    const media = mediaAusItem(item({ likesCount: -1 }));
    expect(media.like_count).toBeUndefined();
    expect(media.comments_count).toBe(8);
  });

  it('Bild und Karussell, Aufrufe nur bei Videos', () => {
    expect(mediaAusItem(item({ type: 'Image', videoPlayCount: undefined }))).toMatchObject({ media_type: 'IMAGE', view_count: undefined });
    expect(mediaAusItem(item({ type: 'Sidecar' })).media_type).toBe('CAROUSEL_ALBUM');
  });

  it('fremder Co-Autor ist ein Collab, sonst organisches UGC', () => {
    expect(istCollab(item())).toBe(false);
    expect(istCollab(item({ coauthorProducers: [{ username: 'andere' }] }))).toBe(true);
    expect(istCollab(item({ coauthorProducers: [{ username: 'deutschetelekom' }] }))).toBe(false);
  });

  it('fragt genau einen Beitrag an', () => {
    expect(eingabeFuer('DgaMj3Suako')).toEqual({
      username: ['https://www.instagram.com/p/DgaMj3Suako/'], resultsLimit: 1
    });
  });

  it('Wartezeit folgt der verbleibenden Function-Zeit', () => {
    expect(wartenAus(24)).toBe(19);
    expect(wartenAus(40)).toBe(20);
    expect(wartenAus(6)).toBe(4);
  });
});

describe('Abruf über Apify', () => {
  it('liefert Zahlen und den echten Besitzer', async () => {
    const apify = fakeApify();
    const res = await findMediaViaApify('DgaMj3Suako', { apify, env: {} });
    expect(res).toMatchObject({ ok: true, username: 'deutschetelekom', collab: false, media: { view_count: 21681 } });
    expect(apify.laufStarten.mock.calls[0][0].maxUsd).toBe(0.1);
  });

  it('ohne Token kein Lauf', async () => {
    const apify = fakeApify();
    apify.apifyKonfig.mockReturnValue({ token: '', actor: 'x', maxUsd: 0.5 });
    const res = await findMediaViaApify('DgaMj3Suako', { apify });
    expect(res).toEqual({ ok: false, error: 'APIFY_TOKEN fehlt' });
    expect(apify.laufStarten).not.toHaveBeenCalled();
  });

  it('bricht einen Lauf ab, der nicht rechtzeitig fertig wird', async () => {
    const apify = fakeApify({ start: { ok: true, lauf: lauf({ fertig: false, status: 'RUNNING' }) } });
    const res = await findMediaViaApify('DgaMj3Suako', { apify });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/nicht rechtzeitig/);
    expect(apify.laufAbbrechen).toHaveBeenCalledWith(expect.anything(), 'run1');
    expect(apify.laufItems).not.toHaveBeenCalled();
  });

  it('nennt den Fehler des Scrapers, wenn der Beitrag nicht da ist', async () => {
    const apify = fakeApify({ items: { ok: true, items: [{ error: 'not_found', errorDescription: 'Post gelöscht' }] } });
    expect(await findMediaViaApify('DgaMj3Suako', { apify })).toEqual({ ok: false, error: 'Post gelöscht' });
  });

  it('ein Item mit anderem Shortcode zählt nicht', async () => {
    const apify = fakeApify({ items: { ok: true, items: [item({ shortCode: 'ANDERS' })] } });
    expect((await findMediaViaApify('DgaMj3Suako', { apify })).ok).toBe(false);
  });

  it('reicht Apify-HTTP-Fehler weiter', async () => {
    const apify = fakeApify({ start: { ok: false, status: 401, fehler: 'Apify lehnt den Token ab (401)' } });
    expect(await findMediaViaApify('DgaMj3Suako', { apify })).toEqual({ ok: false, error: 'Apify lehnt den Token ab (401)' });
  });
});

describe('Handler mit Apify-Fallback', () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; });

  function setup({ creator = 'lulouisaa', meta, apify, metaEnv = true, apifyEnv = true } = {}) {
    if (metaEnv) { process.env.META_ACCESS_TOKEN = 't'; process.env.META_IG_USER_ID = 'ig1'; }
    else { delete process.env.META_ACCESS_TOKEN; delete process.env.META_IG_USER_ID; }
    if (apifyEnv) process.env.APIFY_TOKEN = 'a'; else delete process.env.APIFY_TOKEN;

    const zeile = { id: POST_ID, kooperation_id: 'ko1', plattform: 'ig_reel', link: LINK, account_handle: null, posted_at: null, metrics: {}, confidence: null, source: 'manuell', status: 'draft' };
    const updates = [];
    const caller = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: zeile, error: null }) }) }) }) };
    const service = {
      from: (table) => table === 'kooperationen'
        ? { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { creator: { instagram: creator } } }) }) }) }
        : { update: (patch) => { updates.push(patch); return { eq: () => ({ select: () => ({ single: async () => ({ data: { ...zeile, ...patch }, error: null }) }) }) }; } }
    };
    const findMedia = meta || vi.fn().mockResolvedValue({ ok: false, not_found: true, error: 'nicht gefunden', error_code: null, rate_limited: false });
    const findMediaApify = apify || vi.fn().mockResolvedValue({ ok: true, media: mediaAusItem(item()), username: 'deutschetelekom' });
    const handler = createHandler({
      verifyAuth: async () => ({ user: { id: 'u1' } }),
      callerClient: () => caller,
      serviceClient: () => service,
      findMedia,
      findMediaApify
    });
    const call = () => handler({ httpMethod: 'POST', headers: { authorization: 'Bearer jwt' }, body: JSON.stringify({ postId: POST_ID }) });
    return { call, updates, findMedia, findMediaApify };
  }

  it('findet Meta den Beitrag nicht, holt Apify ihn und setzt den echten Besitzer', async () => {
    const { call, updates, findMediaApify } = setup();
    const res = await call();
    expect(res.statusCode).toBe(200);
    expect(findMediaApify).toHaveBeenCalledWith('DgaMj3Suako', expect.objectContaining({ verbleibendS: expect.any(Number) }));
    expect(updates[0]).toMatchObject({ account_handle: 'deutschetelekom', status: 'confirmed', source: 'api' });
    expect(updates[0].metrics).toEqual({ views: 21681, likes: 100, comments: 8 });
    expect(updates[0].api_raw).toMatchObject({ quelle: 'apify', username: 'deutschetelekom', post_art: 'ugc' });
  });

  it('Meta-Treffer kostet keinen Apify-Lauf', async () => {
    const meta = vi.fn().mockResolvedValue({ ok: true, media: { id: 'm1', media_type: 'VIDEO', view_count: 5000, like_count: 1, comments_count: 1, timestamp: '2026-12-01T10:00:00+0000' } });
    const { call, findMediaApify, updates } = setup({ meta });
    expect((await call()).statusCode).toBe(200);
    expect(findMediaApify).not.toHaveBeenCalled();
    expect(updates[0]).toMatchObject({ account_handle: 'lulouisaa' });
    expect(updates[0].api_raw.quelle).toBe('meta');
  });

  it('ohne Instagram beim Creator geht der Abruf trotzdem über Apify', async () => {
    const { call, findMedia, findMediaApify } = setup({ creator: null });
    expect((await call()).statusCode).toBe(200);
    expect(findMedia).not.toHaveBeenCalled();
    expect(findMediaApify).toHaveBeenCalled();
  });

  it('ohne Meta-Env geht der Abruf über Apify', async () => {
    const { call, findMedia, findMediaApify } = setup({ metaEnv: false });
    expect((await call()).statusCode).toBe(200);
    expect(findMedia).not.toHaveBeenCalled();
    expect(findMediaApify).toHaveBeenCalled();
  });

  it('Rate-Limit bei Meta fängt Apify ab', async () => {
    const meta = vi.fn().mockResolvedValue({ ok: false, rate_limited: true, error: 'limit', error_code: 4 });
    expect((await setup({ meta }).call()).statusCode).toBe(200);
  });

  it('scheitert auch Apify, steht beides im Hinweis', async () => {
    const apify = vi.fn().mockResolvedValue({ ok: false, error: 'Post gelöscht' });
    const res = await setup({ apify }).call();
    const body = JSON.parse(res.body);
    expect(res.statusCode).toBe(502);
    expect(body.hint).toMatch(/taucht der Beitrag nicht auf/);
    expect(body.hint).toMatch(/Apify ist gescheitert: Post gelöscht/);
  });

  it('ohne Apify-Token bleibt es beim Meta-Hinweis', async () => {
    const { call, findMediaApify } = setup({ apifyEnv: false });
    const res = await call();
    expect(res.statusCode).toBe(502);
    expect(JSON.parse(res.body).hint).not.toMatch(/Apify/);
    expect(findMediaApify).not.toHaveBeenCalled();
  });

  it('ohne Account und ohne Apify: 400 wie bisher', async () => {
    const { call } = setup({ creator: null, apifyEnv: false });
    const res = await call();
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).hint).toMatch(/kein Instagram-Profil/);
  });

  it('nur Apify scheitert und Meta war nicht möglich: Apify-Fehler als Hinweis', async () => {
    const apify = vi.fn().mockResolvedValue({ ok: false, error: 'Apify HTTP 500' });
    const res = await setup({ creator: null, apify }).call();
    expect(res.statusCode).toBe(502);
    expect(JSON.parse(res.body).hint).toMatch(/Apify-Abruf fehlgeschlagen: Apify HTTP 500/);
  });
});
