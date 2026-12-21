import { describe, expect, it } from 'vitest';
import { createRequire } from 'module';
import { USERNAME, RUNS, reelItems, profilItem, fakeApify } from './instagramApifyTestKit.js';

const require = createRequire(import.meta.url);
const {
  apifyStarten,
  apifyStand,
  mediaAusReel,
  profilAusApify,
  REELS
} = require('../../netlify/functions/_shared/instagram-apify-profil.js');
const { computeInstagramCpm } = require('../../netlify/functions/_shared/instagram-cpm.js');

const ENV = { APIFY_TOKEN: 'a' };

describe('Reel-Item zu Business-Discovery-Media', () => {
  it('übernimmt Aufrufe, Zähler, Datum, Link und Vorschaubild', () => {
    const [item] = reelItems(1, { displayUrl: 'https://scontent.cdninstagram.com/x.jpg' });
    expect(mediaAusReel(item)).toEqual({
      id: 'r0',
      media_type: 'VIDEO',
      view_count: 20000,
      like_count: 800,
      comments_count: 40,
      timestamp: item.timestamp,
      permalink: 'https://www.instagram.com/reel/SC0/',
      caption: 'Reel 0',
      thumbnail_url: 'https://scontent.cdninstagram.com/x.jpg'
    });
  });

  it('videoViewCount nur als Ersatz, ausgeblendete Likes (-1) fehlen', () => {
    const [item] = reelItems(1, { videoPlayCount: undefined, videoViewCount: 900, likesCount: -1 });
    const media = mediaAusReel(item);
    expect(media.view_count).toBe(900);
    expect(media.like_count).toBeUndefined();
  });

  it('Paid Partnership wird zum Werbe-Marker und zählt nicht im CPM', () => {
    const items = reelItems(40).map((it, i) => (i < 5 ? { ...it, paidPartnership: true } : it));
    const media = items.map(mediaAusReel);
    expect(media[0].ad_marker).toBe('paid partnership');
    expect(computeInstagramCpm(media).skipped_ads).toBe(5);
  });
});

describe('Profil und Media aus beiden Datasets', () => {
  it('Profil-Scraper liefert Follower, Bio und Website', () => {
    const r = profilAusApify({ reelItems: reelItems(3), profilItems: [profilItem()], username: USERNAME });
    expect(r.ok).toBe(true);
    expect(r.profile).toMatchObject({
      username: USERNAME,
      name: 'Lea Mustermann',
      followers_count: 52000,
      media_count: 310,
      biography: 'Kontakt: lea@example.com',
      website: 'https://lea.example.com'
    });
    expect(r.media).toHaveLength(3);
  });

  it('ohne Profil-Lauf kommen die Follower aus dem Pool', () => {
    const r = profilAusApify({ reelItems: reelItems(3), profilItems: [], username: USERNAME, pool: { follower_instagram: 4100 } });
    expect(r.profile).toMatchObject({ followers_count: 4100, name: 'Lea M.' });
  });

  it('Reels anderer Accounts und angepinnte fallen raus', () => {
    const items = [...reelItems(2), ...reelItems(1, { id: 'fremd', ownerUsername: 'marke' }), ...reelItems(1, { id: 'pin', isPinned: true })];
    expect(profilAusApify({ reelItems: items, username: USERNAME }).media.map((m) => m.id)).toEqual(['r0', 'r1']);
  });

  it('Ergebnis eines anderen Handles wird nicht übernommen', () => {
    const r = profilAusApify({ reelItems: reelItems(2, { ownerUsername: 'andere' }), username: USERNAME });
    expect(r).toEqual({ ok: false, fehler: `Das Ergebnis gehört zu @andere, nicht zu @${USERNAME}` });
  });

  it('privates Profil und Fehler-Items geben einen lesbaren Grund', () => {
    expect(profilAusApify({ reelItems: [], profilItems: [profilItem({ private: true })], username: USERNAME }).fehler).toBe('Profil ist privat');
    expect(profilAusApify({ reelItems: [{ error: 'not_found', errorDescription: 'User not found' }], username: USERNAME }).fehler).toBe('Profil nicht gefunden');
    expect(profilAusApify({ reelItems: [], username: USERNAME }).fehler).toMatch(/keine Reels/);
  });
});

describe('Apify-Läufe', () => {
  it('startet Reel- und Profil-Scraper parallel', async () => {
    const apify = fakeApify();
    const r = await apifyStarten(USERNAME, { env: ENV, apify });
    expect(r).toEqual({ ok: true, runs: RUNS });
    const [reelCall, profilCall] = apify.laufStarten.mock.calls;
    expect(reelCall[1]).toMatchObject({ username: [USERNAME], resultsLimit: REELS, skipPinnedPosts: true, skipTrialReels: true });
    expect(profilCall[1]).toEqual({ usernames: [USERNAME] });
  });

  it('ohne Token kein Lauf', async () => {
    const apify = fakeApify();
    expect(await apifyStarten(USERNAME, { env: {}, apify })).toEqual({ ok: false, fehler: 'APIFY_TOKEN fehlt' });
    expect(apify.laufStarten).not.toHaveBeenCalled();
  });

  it('scheitert der Reel-Start, wird der Profil-Lauf abgebrochen', async () => {
    const apify = fakeApify({
      start: async (konfig) => (konfig.actor.includes('reel')
        ? { ok: false, fehler: 'Apify HTTP 402' }
        : { ok: true, lauf: { runId: RUNS.profil, fertig: false } })
    });
    expect(await apifyStarten(USERNAME, { env: ENV, apify })).toEqual({ ok: false, fehler: 'Apify HTTP 402' });
    expect(apify.laufAbbrechen).toHaveBeenCalledWith(expect.anything(), RUNS.profil, {});
  });

  it('scheitert nur der Profil-Start, geht es ohne weiter', async () => {
    const apify = fakeApify({
      start: async (konfig) => (konfig.actor.includes('reel')
        ? { ok: true, lauf: { runId: RUNS.reels, fertig: false } }
        : { ok: false, fehler: 'Apify HTTP 500' })
    });
    expect(await apifyStarten(USERNAME, { env: ENV, apify })).toEqual({ ok: true, runs: { reels: RUNS.reels, profil: null } });
  });

  it('Stand: nicht fertig, solange ein Lauf noch läuft', async () => {
    const apify = fakeApify({
      stand: async (konfig, runId) => ({ ok: true, lauf: { runId, fertig: runId === RUNS.reels, datasetId: 'ds' } })
    });
    expect(await apifyStand(RUNS, { env: ENV, apify })).toEqual({ ok: true, fertig: false });
    expect(apify.laufItems).not.toHaveBeenCalled();
  });

  it('Stand: beide fertig, liefert beide Datasets', async () => {
    const r = await apifyStand(RUNS, { env: ENV, apify: fakeApify() });
    expect(r.fertig).toBe(true);
    expect(r.reelItems).toHaveLength(40);
    expect(r.profilItems).toEqual([profilItem()]);
  });

  it('Stand ohne Profil-Lauf fragt nur die Reels ab', async () => {
    const apify = fakeApify();
    const r = await apifyStand({ reels: RUNS.reels, profil: null }, { env: ENV, apify });
    expect(apify.laufStand).toHaveBeenCalledTimes(1);
    expect(r.profilItems).toEqual([]);
  });

  it('Reel-Lauf ohne Dataset ist ein Fehler', async () => {
    const apify = fakeApify({ stand: async (konfig, runId) => ({ ok: true, lauf: { runId, fertig: true, status: 'FAILED', datasetId: null } }) });
    expect(await apifyStand(RUNS, { env: ENV, apify })).toEqual({ ok: false, fehler: 'Ergebnisse nicht abrufbar: Apify-Lauf endete mit FAILED' });
  });
});
