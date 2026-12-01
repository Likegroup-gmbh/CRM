// Gemeinsame Fakes für Leselink je Video (freigabe.js) und hinterlegten SharePoint-Link (fremdlink.js).

import { createFakeSupabase, createFakeSharePoint } from './fixtures/fakeSupabase.js';

export const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const K1 = id(1);
export const K2 = id(2);
export const V1 = id(3);
export const V2 = id(4);
export const V3 = id(5);

export const ADMIN = { id: 'ad', rolle: 'admin', freigeschaltet: true };
export const MA = { id: 'ma', rolle: 'mitarbeiter', freigeschaltet: true };
export const KUNDE = { id: 'ku', rolle: 'kunde', freigeschaltet: true };

/**
 * Service-Client (`supabase`) mit allen Zeilen, Aufrufer (`caller`) sieht per RLS V1..V3, der Kunde nur K1,
 * Mitarbeiter sind nur K1 zugeordnet. Der Fake-SharePoint merkt sich das Drive je Leselink und kennt
 * ein zweites Drive "d2" für von Hand hinterlegte Links.
 */
export function setupVideoLink({ assets = [], videos = {} } = {}) {
  const sp = createFakeSharePoint();
  const drives = [];
  const leselink = sp.leselink.bind(sp);
  sp.leselink = async (itemId, ablauf, opts = {}) => {
    drives.push(['leselink', itemId, opts.drive]);
    return leselink(itemId, ablauf);
  };
  const entfernen = sp.freigabeEntfernen.bind(sp);
  sp.freigabeEntfernen = async (itemId, permissionId, opts = {}) => {
    drives.push(['freigabeEntfernen', itemId, opts.drive]);
    return entfernen(itemId, permissionId);
  };
  const zeilen = [
    { id: V1, kooperation_id: K1, ...videos[V1] },
    { id: V2, kooperation_id: K2, ...videos[V2] },
    { id: V3, kooperation_id: K1, ...videos[V3] },
  ];
  const supabase = createFakeSupabase({
    tabellen: {
      kooperation_videos: zeilen,
      kooperation_video_asset: assets,
      ablage_ordner: [],
      ablage_freigabelink: [],
    },
  });
  const caller = createFakeSupabase({
    tabellen: {
      kooperation_videos: zeilen.map(({ id: vid, kooperation_id }) => ({ id: vid, kooperation_id })),
      kooperationen: [{ id: K1 }],
    },
    rpc: { ablage_meine_kooperationen: ({ p_ids }) => p_ids.filter((k) => k === K1).map((k) => ({ kooperation_id: k })) },
  });
  const jetzt = () => Date.parse('2026-12-01T12:00:00Z');
  return { sp, supabase, caller, drives, jetzt };
}
