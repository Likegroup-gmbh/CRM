// Gemeinsame Fakes fuer den Apify-Fallback des Instagram-Abrufs (sourcing-instagram-stats).
import { vi } from 'vitest';

const DAY_MS = 24 * 60 * 60 * 1000;

export const USERNAME = 'lea.m';
export const ITEM_ID = '11111111-2222-3333-4444-555555555555';
export const RUNS = { reels: 'reelRun12345', profil: 'profilRun1234' };

/** Reel-Items wie apify/instagram-reel-scraper, neueste zuerst, ab 5 Tagen alt. */
export function reelItems(anzahl = 40, extra = {}) {
  return Array.from({ length: anzahl }, (_, i) => ({
    id: `r${i}`,
    shortCode: `SC${i}`,
    type: 'Video',
    ownerUsername: USERNAME,
    ownerFullName: 'Lea M.',
    timestamp: new Date(Date.now() - (5 + i) * DAY_MS).toISOString(),
    videoPlayCount: 20000 + (i % 5) * 1000,
    likesCount: 800,
    commentsCount: 40,
    caption: `Reel ${i}`,
    displayUrl: null,
    ...extra
  }));
}

export const profilItem = (extra = {}) => ({
  username: USERNAME,
  fullName: 'Lea Mustermann',
  followersCount: 52000,
  postsCount: 310,
  profilePicUrlHD: null,
  biography: 'Kontakt: lea@example.com',
  externalUrl: 'https://lea.example.com',
  private: false,
  ...extra
});

/**
 * Supabase-Fake: jede Kette endet in single/maybeSingle oder wird direkt awaited.
 * calls haelt Tabelle, Operation und Payload fest.
 */
export function fakeSupabase({ item = null, pool = null } = {}) {
  const calls = [];
  const zeile = item || { id: ITEM_ID, name: null, link_instagram: `https://www.instagram.com/${USERNAME}/`, email: null, telefon: null, wohnort: null };

  const antwort = (q) => {
    calls.push(q);
    if (q.table === 'creator_auswahl_items') {
      return { data: q.op === 'update' ? { ...zeile, ...q.payload } : zeile, error: null };
    }
    if (q.table === 'sourcing_creator') {
      return { data: q.op === 'upsert' ? { id: 'pool1', ...q.payload } : pool, error: null };
    }
    return { data: { id: 'b1' }, error: null };
  };

  const from = (table) => {
    const q = { table, op: 'select', payload: null };
    const chain = {
      select: () => chain,
      eq: () => chain,
      update: (payload) => Object.assign(q, { op: 'update', payload }) && chain,
      upsert: (payload) => Object.assign(q, { op: 'upsert', payload }) && chain,
      single: async () => antwort(q),
      maybeSingle: async () => antwort(q),
      then: (res, rej) => Promise.resolve(antwort(q)).then(res, rej)
    };
    return chain;
  };
  return { from, calls };
}

/** Fake der Apify-Hilfen aus _shared/tiktok/apify.js. */
export function fakeApify({ start, stand, items } = {}) {
  const lauf = (runId, extra = {}) => ({ runId, status: 'SUCCEEDED', datasetId: `ds-${runId}`, fertig: true, ...extra });
  return {
    apifyKonfig: vi.fn((env, actor) => ({ token: env.APIFY_TOKEN || '', actor: actor.actorStandard, maxUsd: 0.5 })),
    laufStarten: vi.fn(start || (async (konfig) => ({
      ok: true,
      lauf: lauf(konfig.actor.includes('reel') ? RUNS.reels : RUNS.profil, { fertig: false, status: 'RUNNING' })
    }))),
    laufStand: vi.fn(stand || (async (konfig, runId) => ({ ok: true, lauf: lauf(runId) }))),
    laufItems: vi.fn(items || (async (konfig, datasetId) => ({
      ok: true,
      items: datasetId.includes('reel') ? reelItems() : [profilItem()]
    }))),
    laufAbbrechen: vi.fn(async () => ({ ok: true }))
  };
}
