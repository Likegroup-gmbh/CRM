// rufeLinkAb (ADR 0094): Instagram antwortet gleich, ein TikTok-Lauf meldet pending mit runId,
// und der Client fragt mit derselben postId weiter, bis der Post da ist.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../core/auth/getAccessToken.js', () => ({ authorizedFetch: vi.fn() }));

const { authorizedFetch } = await import('../core/auth/getAccessToken.js');
const { rufeLinkAb } = await import('../modules/auswertung/auswertungPostsSpeichern.js');

const RUN_ID = 'run1234567890';

const antwort = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const zeile = (extra = {}) => ({
  id: 'p1', kooperation_id: 'ko1', video_id: 'v1', plattform: 'tiktok', link: 'https://www.tiktok.com/@lea/video/7301234567890123456',
  metrics: { views: 48210 }, source: 'api', status: 'confirmed', confirmed_by: null, ...extra
});
const bodies = () => authorizedFetch.mock.calls.map(([, opt]) => JSON.parse(opt.body));

describe('Link abrufen', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

  it('Instagram: eine Anfrage, der Post kommt gleich', async () => {
    authorizedFetch.mockResolvedValueOnce(antwort({ ok: true, post: zeile({ plattform: 'ig_reel' }) }));
    const post = await rufeLinkAb('p1');
    expect(bodies()).toEqual([{ postId: 'p1' }]);
    expect(post).toMatchObject({ id: 'p1', einheitId: 'video:v1', plattform: 'ig_reel', status: 'confirmed' });
  });

  it('TikTok: fragt mit der runId weiter, bis der Post kommt', async () => {
    authorizedFetch
      .mockResolvedValueOnce(antwort({ ok: true, pending: true, runId: RUN_ID }))
      .mockResolvedValueOnce(antwort({ ok: true, pending: true, runId: RUN_ID }))
      .mockResolvedValueOnce(antwort({ ok: true, post: zeile() }));
    const laeuft = rufeLinkAb('p1');
    await vi.advanceTimersByTimeAsync(10000);
    const post = await laeuft;
    expect(bodies()).toEqual([{ postId: 'p1' }, { postId: 'p1', runId: RUN_ID }, { postId: 'p1', runId: RUN_ID }]);
    expect(post).toMatchObject({ plattform: 'tiktok', metrics: { views: 48210 } });
  });

  it('ein Fehler der Function bricht ab und nennt den Hinweis', async () => {
    authorizedFetch.mockResolvedValueOnce(antwort({ error: 'x', hint: 'TikTok-Abruf fehlgeschlagen: Das Video ist privat' }, 502));
    await expect(rufeLinkAb('p1')).rejects.toThrow('TikTok-Abruf fehlgeschlagen: Das Video ist privat');
    expect(authorizedFetch).toHaveBeenCalledTimes(1);
  });

  it('läuft der Lauf zu lange, gibt der Client auf', async () => {
    authorizedFetch.mockResolvedValue(antwort({ ok: true, pending: true, runId: RUN_ID }));
    const laeuft = rufeLinkAb('p1');
    const erwartet = expect(laeuft).rejects.toThrow(/ungewöhnlich lange/);
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000);
    await erwartet;
  });
});
