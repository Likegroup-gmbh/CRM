import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const {
  fetchProfileWithMedia,
  dreissigerNachholen,
  ABRUF_VERSION,
  PAGE_SIZE
} = require('../../netlify/functions/_shared/sourcing-instagram-apply.js');
const { computeInstagramCpm, WINDOW_LONG } = require('../../netlify/functions/_shared/instagram-cpm.js');

const HOUR_MS = 60 * 60 * 1000;
const KUEHL = JSON.stringify({ call_count: 5, total_time: 10, total_cputime: 5 });
const HEISS = JSON.stringify({ call_count: 40, total_time: 85, total_cputime: 30 });

/** Reels im Abstand von `abstandH` Stunden, ab `startH` Stunden in der Vergangenheit */
function reels(anzahl, startH, abstandH = 6) {
  return Array.from({ length: anzahl }, (_, i) => ({
    id: `r${startH}-${i}`,
    media_type: 'VIDEO',
    view_count: 20000 + (i % 5) * 1000,
    timestamp: new Date(Date.now() - (startH + i * abstandH) * HOUR_MS).toISOString(),
    permalink: `https://www.instagram.com/reel/${startH}-${i}/`,
    caption: `Reel ${startH}-${i}`
  }));
}

function seite(media, after = null, usage = KUEHL) {
  const bd = { username: 'sarabirgani', followers_count: 1000, media: { data: media } };
  if (after) bd.media.paging = { cursors: { after } };
  return {
    ok: true,
    status: 200,
    headers: { get: (k) => (k === 'x-app-usage' ? usage : null) },
    json: async () => ({ business_discovery: bd })
  };
}

function fehler(message) {
  return {
    ok: false,
    status: 500,
    headers: { get: (k) => (k === 'x-app-usage' ? KUEHL : null) },
    json: async () => ({ error: { message, code: 2 } })
  };
}

let antworten;
let fetchMock;

beforeEach(() => {
  process.env.META_IG_USER_ID = 'ig-1';
  process.env.META_ACCESS_TOKEN = 'tok';
  antworten = [];
  fetchMock = vi.fn(async () => antworten.shift());
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('Instagram-Abruf blaettert fuer den 30er', () => {
  it('Vielposter: 16 frische Reels auf Seite 1, Seite 2 fuellt den 30er', async () => {
    const frisch = reels(16, 10, 5);
    const alt = reels(PAGE_SIZE - 16, 100);
    antworten.push(seite([...frisch, ...alt], 'c1'), seite(reels(PAGE_SIZE, 400)));

    const res = await fetchProfileWithMedia('sarabirgani');

    expect(res.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(decodeURIComponent(fetchMock.mock.calls[1][0])).toContain('.after(c1)');
    expect(res.media).toHaveLength(PAGE_SIZE * 2);
    const stats = computeInstagramCpm(res.media);
    expect(stats.sample_30).toBe(WINDOW_LONG);
    expect(stats.views_30).not.toBeNull();
  });

  it('bleibt bei einer Seite, wenn die schon genug verwertbare Reels traegt', async () => {
    antworten.push(seite(reels(PAGE_SIZE, 100), 'c1'));
    const res = await fetchProfileWithMedia('sarabirgani');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.media).toHaveLength(PAGE_SIZE);
  });

  it('kein Weiterblaettern ohne Cursor', async () => {
    antworten.push(seite(reels(20, 100)));
    const res = await fetchProfileWithMedia('sarabirgani');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.media).toHaveLength(20);
  });

  it('Kontingent nach Seite 1 ueber 80 %: keine zweite Seite', async () => {
    antworten.push(seite(reels(20, 10), 'c1', HEISS));
    const res = await fetchProfileWithMedia('sarabirgani');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.ok).toBe(true);
  });

  it('gescheiterte Folgeseite: rechnet mit Seite 1 weiter', async () => {
    antworten.push(seite(reels(20, 10), 'c1'), fehler('kaputt'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await fetchProfileWithMedia('sarabirgani');
    expect(res.ok).toBe(true);
    expect(res.media).toHaveLength(20);
    warn.mockRestore();
  });

  it('gescheiterte erste Seite ist ein Fehler', async () => {
    antworten.push(fehler('Profil weg'));
    const res = await fetchProfileWithMedia('sarabirgani');
    expect(res).toMatchObject({ ok: false, error: 'Profil weg' });
  });
});

describe('Pool-Eintraege aus der 30-Beitraege-Zeit', () => {
  const pool = (extra = {}) => ({ ig_fetched_at: '2026-11-20T10:00:00Z', ig_views_30: null, ig_stats: {}, ...extra });

  it('holt einmal frisch, wenn der 30er fehlt', () => {
    expect(dreissigerNachholen(pool())).toBe(true);
  });

  it('laesst vorhandene 30er, neue Abrufe und leere Pools in Ruhe', () => {
    expect(dreissigerNachholen(pool({ ig_views_30: 41000 }))).toBe(false);
    expect(dreissigerNachholen(pool({ ig_stats: { abruf_version: ABRUF_VERSION } }))).toBe(false);
    expect(dreissigerNachholen(pool({ ig_fetched_at: null }))).toBe(false);
    expect(dreissigerNachholen(null)).toBe(false);
  });
});
