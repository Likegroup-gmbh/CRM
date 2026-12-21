import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRequire } from 'module';
import { USERNAME, ITEM_ID, RUNS, reelItems, profilItem, fakeSupabase } from './instagramApifyTestKit.js';

const require = createRequire(import.meta.url);
const { createHandler } = require('../../netlify/functions/sourcing-instagram-stats.js');
const { CALC_VERSION } = require('../../netlify/functions/_shared/instagram-cpm.js');

const ENV = { APIFY_TOKEN: 'a', META_ACCESS_TOKEN: 't', META_IG_USER_ID: 'ig1' };
const META_VOLL = { ok: false, rate_limited: true, error: 'Application request limit reached', error_code: 4 };

/** Vollstaendiger, aber veralteter Pool-Stand: ohne force geht der Abruf trotzdem zu Meta. */
const veralteterPool = (extra = {}) => ({
  id: 'pool1',
  ig_username: USERNAME,
  ig_fetched_at: '2026-11-01T10:00:00Z',
  profile_image_url: 'https://s/p.avif',
  follower_instagram: 4100,
  ig_views_12: 30000,
  ig_views_30: 28000,
  ig_stats: { calc_version: CALC_VERSION - 1, engagement_rate: 2 },
  ...extra
});

function setup({ pool = null, env = ENV, meta = META_VOLL, start, stand } = {}) {
  const supabase = fakeSupabase({ pool });
  const fetchProfileWithMedia = vi.fn().mockResolvedValue(meta);
  const apifyStarten = vi.fn(start || (async () => ({ ok: true, runs: RUNS })));
  const apifyStand = vi.fn(stand || (async () => ({
    ok: true, fertig: true, reelItems: reelItems(), profilItems: [profilItem()]
  })));
  const handler = createHandler({
    createSupabase: () => supabase,
    verifyAuth: async () => ({ user: { id: 'u1' } }),
    fetchProfileWithMedia,
    apifyStarten,
    apifyStand,
    storeImagePair: async () => null,
    env
  });
  const call = async (body) => {
    const res = await handler({ httpMethod: 'POST', headers: {}, body: JSON.stringify(body) });
    return { status: res.statusCode, body: JSON.parse(res.body) };
  };
  return { call, supabase, fetchProfileWithMedia, apifyStarten, apifyStand };
}

const updatesAn = (supabase, table) => supabase.calls.filter((c) => c.table === table && c.op !== 'select');

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('Meta voll: Apify springt ein', () => {
  it('Rate-Limit ohne Pool startet die Apify-Läufe', async () => {
    const { call, apifyStarten, supabase } = setup();
    const res = await call({ item_id: ITEM_ID });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, fertig: false, fallback: 'apify', runs: RUNS, username: USERNAME });
    expect(apifyStarten).toHaveBeenCalledWith(USERNAME, { env: ENV });
    expect(updatesAn(supabase, 'creator_auswahl_items')).toEqual([]);
  });

  it('Kontingent schon bei 95 %: Apify direkt, ohne Meta-Call', async () => {
    const { call, apifyStarten, fetchProfileWithMedia } = setup();
    const res = await call({ item_id: ITEM_ID, usage: { call_count: 20, total_time: 97, total_cputime: 10 } });
    expect(res.body.fertig).toBe(false);
    expect(fetchProfileWithMedia).not.toHaveBeenCalled();
    expect(apifyStarten).toHaveBeenCalled();
  });

  it('Rate-Limit mit Pool und ohne force liefert weiter den Pool', async () => {
    const { call, apifyStarten } = setup({ pool: veralteterPool() });
    const res = await call({ item_id: ITEM_ID });
    expect(res.body).toMatchObject({ ok: true, source: 'pool', rate_limited: true });
    expect(apifyStarten).not.toHaveBeenCalled();
  });

  it('force mit Pool: Rate-Limit startet Apify', async () => {
    const { call, apifyStarten } = setup({ pool: veralteterPool() });
    const res = await call({ item_id: ITEM_ID, force: true });
    expect(res.body.fertig).toBe(false);
    expect(apifyStarten).toHaveBeenCalled();
  });

  it('ohne Apify-Token bleibt es beim 429 und der Fehler steht an der Zeile', async () => {
    const { call, apifyStarten, supabase } = setup({ env: { META_ACCESS_TOKEN: 't', META_IG_USER_ID: 'ig1' } });
    const res = await call({ item_id: ITEM_ID });
    expect(res.status).toBe(429);
    expect(res.body.hint).toBe('Meta-Rate-Limit erreicht – später erneut versuchen.');
    expect(apifyStarten).not.toHaveBeenCalled();
    expect(updatesAn(supabase, 'creator_auswahl_items')[0].payload.ig_fetch_error).toBe(META_VOLL.error);
  });

  it('scheitert der Apify-Start, nennt der Hinweis den Grund', async () => {
    const { call } = setup({ start: async () => ({ ok: false, fehler: 'Apify HTTP 402' }) });
    const res = await call({ item_id: ITEM_ID });
    expect(res.status).toBe(429);
    expect(res.body.hint).toMatch(/Instagram-Scraper ist gescheitert.*Apify HTTP 402/);
  });

  it('andere Meta-Fehler kosten keinen Apify-Lauf', async () => {
    const { call, apifyStarten } = setup({ meta: { ok: false, rate_limited: false, error: 'kein Business-Account', error_code: 110 } });
    const res = await call({ item_id: ITEM_ID });
    expect(res.status).toBe(502);
    expect(apifyStarten).not.toHaveBeenCalled();
  });
});

describe('aktion apify-stand', () => {
  it('Lauf noch nicht fertig: dieselben runs zurück', async () => {
    const { call } = setup({ stand: async () => ({ ok: true, fertig: false }) });
    const res = await call({ aktion: 'apify-stand', runs: RUNS, item_id: ITEM_ID });
    expect(res.body).toMatchObject({ ok: true, fertig: false, runs: RUNS });
  });

  it('fertig: rechnet, schreibt Pool und Zeile mit source apify', async () => {
    const { call, supabase, apifyStand } = setup();
    const res = await call({ aktion: 'apify-stand', runs: RUNS, item_id: ITEM_ID });
    expect(apifyStand).toHaveBeenCalledWith(RUNS, { env: ENV });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, source: 'apify', username: USERNAME });
    expect(res.body.stats.views_30).not.toBeNull();

    const [upsert] = updatesAn(supabase, 'sourcing_creator');
    expect(upsert.op).toBe('upsert');
    expect(upsert.payload).toMatchObject({ ig_username: USERNAME, follower_instagram: 52000, email: 'lea@example.com' });
    expect(upsert.payload.ig_stats).toMatchObject({ quelle: 'apify', website: 'https://lea.example.com' });
    expect(res.body.item).toMatchObject({ follower_instagram: 52000, ig_fetch_error: null });
  });

  it('Vorschau schreibt keine Zeile und liefert die Felder', async () => {
    const { call, supabase } = setup();
    const res = await call({ aktion: 'apify-stand', runs: RUNS, preview: true, link: `@${USERNAME}` });
    expect(res.body).toMatchObject({ ok: true, preview: true, source: 'apify' });
    expect(res.body.fields.follower_instagram).toBe(52000);
    expect(updatesAn(supabase, 'creator_auswahl_items')).toEqual([]);
  });

  it('Ergebnis eines anderen Handles: 422 und Fehler an der Zeile', async () => {
    const { call, supabase } = setup({
      stand: async () => ({ ok: true, fertig: true, reelItems: reelItems(3, { ownerUsername: 'andere' }), profilItems: [] })
    });
    const res = await call({ aktion: 'apify-stand', runs: RUNS, item_id: ITEM_ID });
    expect(res.status).toBe(422);
    expect(updatesAn(supabase, 'creator_auswahl_items')[0].payload.ig_fetch_error).toMatch(/@andere/);
  });

  it('Apify-Fehler: 502 mit Hinweis', async () => {
    const { call } = setup({ stand: async () => ({ ok: false, fehler: 'Zeitüberschreitung bei Apify' }) });
    const res = await call({ aktion: 'apify-stand', runs: RUNS, item_id: ITEM_ID });
    expect(res.status).toBe(502);
    expect(res.body.error).toBe('Zeitüberschreitung bei Apify');
  });

  it('ungültige runs: 400 ohne Apify', async () => {
    const { call, apifyStand } = setup();
    expect((await call({ aktion: 'apify-stand', runs: { reels: '../x' }, item_id: ITEM_ID })).status).toBe(400);
    expect((await call({ aktion: 'apify-stand', item_id: ITEM_ID })).status).toBe(400);
    expect(apifyStand).not.toHaveBeenCalled();
  });
});
