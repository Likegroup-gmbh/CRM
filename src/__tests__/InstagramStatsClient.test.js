import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../core/auth/getAccessToken.js', () => ({
  authorizedFetch: vi.fn(),
}));

const { authorizedFetch } = await import('../core/auth/getAccessToken.js');
const { fetchInstagramStats, previewInstagramStats, IG_STATS_ENDPOINT } = await import('../modules/creator-auswahl/creatorAuswahlInstagram.js');

const RUNS = { reels: 'reelRun12345', profil: 'profilRun1234' };
const HOT = { call_count: 20, total_time: 99, total_cputime: 10 };
const antwort = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
const bodies = () => authorizedFetch.mock.calls.map(([, init]) => JSON.parse(init.body));

describe('Instagram-Abruf (Client)', () => {
  beforeEach(() => authorizedFetch.mockReset());

  it('Meta-Treffer: eine Anfrage, kein Warten', async () => {
    authorizedFetch.mockResolvedValueOnce(antwort(200, { ok: true, source: 'meta', item: { id: 'i1' }, meta_usage: HOT }));
    const beimWarten = vi.fn();
    const r = await fetchInstagramStats('i1', { force: true, beimWarten });

    expect(authorizedFetch.mock.calls[0][0]).toBe(IG_STATS_ENDPOINT);
    expect(bodies()).toEqual([{ item_id: 'i1', force: true }]);
    expect(beimWarten).not.toHaveBeenCalled();
    expect(r).toMatchObject({ item: { id: 'i1' }, source: 'meta', metaUsage: HOT, rateLimited: false });
  });

  it('Meta voll: fragt den Apify-Stand ab und behält den Kontingent-Stand', async () => {
    authorizedFetch
      .mockResolvedValueOnce(antwort(200, { ok: true, fertig: false, fallback: 'apify', runs: RUNS, meta_usage: HOT }))
      .mockResolvedValueOnce(antwort(200, { ok: true, fertig: false, fallback: 'apify', runs: RUNS }))
      .mockResolvedValueOnce(antwort(200, { ok: true, source: 'apify', item: { id: 'i1', follower_instagram: 52000 } }));
    const beimWarten = vi.fn();
    const r = await fetchInstagramStats('i1', { usage: HOT, beimWarten, pauseMs: 0 });

    expect(beimWarten).toHaveBeenCalledTimes(1);
    expect(bodies()).toEqual([
      { item_id: 'i1', force: false, usage: HOT },
      { aktion: 'apify-stand', runs: RUNS, item_id: 'i1' },
      { aktion: 'apify-stand', runs: RUNS, item_id: 'i1' },
    ]);
    expect(r).toMatchObject({ source: 'apify', item: { follower_instagram: 52000 }, metaUsage: HOT });
  });

  it('Vorschau pollt mit Link statt Zeile', async () => {
    authorizedFetch
      .mockResolvedValueOnce(antwort(200, { ok: true, fertig: false, runs: RUNS }))
      .mockResolvedValueOnce(antwort(200, { ok: true, preview: true, source: 'apify', username: 'lea.m', fields: { follower_instagram: 5 } }));
    const r = await previewInstagramStats('@lea.m', { beimWarten: () => {}, pauseMs: 0 });

    expect(bodies()[1]).toEqual({ aktion: 'apify-stand', runs: RUNS, preview: true, link: '@lea.m' });
    expect(r).toEqual({ username: 'lea.m', source: 'apify', fields: { follower_instagram: 5 } });
  });

  it('429 ohne Apify bleibt wiederholbar, mit Hinweis und Kontingent', async () => {
    authorizedFetch.mockResolvedValueOnce(antwort(429, { error: 'Meta-Kontingent voll', hint: 'später', meta_usage: HOT }));
    const err = await fetchInstagramStats('i1').catch((e) => e);
    expect(err).toMatchObject({ message: 'Meta-Kontingent voll', retryable: true, hint: 'später', metaUsage: HOT });
  });

  it('Scraper-Fehler beim Stand: nicht wiederholbar, Kontingent aus dem Start', async () => {
    authorizedFetch
      .mockResolvedValueOnce(antwort(200, { ok: true, fertig: false, runs: RUNS, meta_usage: HOT }))
      .mockResolvedValueOnce(antwort(422, { error: 'Profil ist privat', hint: 'Link prüfen' }));
    const err = await fetchInstagramStats('i1', { beimWarten: () => {}, pauseMs: 0 }).catch((e) => e);
    expect(err).toMatchObject({ message: 'Profil ist privat', retryable: false, hint: 'Link prüfen', metaUsage: HOT });
  });

  it('tote Session geht unverändert durch', async () => {
    const tot = Object.assign(new Error('Session abgelaufen'), { sessionDead: true });
    authorizedFetch.mockRejectedValueOnce(tot);
    await expect(fetchInstagramStats('i1')).rejects.toBe(tot);
  });
});
