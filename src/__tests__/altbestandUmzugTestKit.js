// Gemeinsame Fakes fuer die Tests des Altbestand-Umzugs (scripts/medienablage/altbestand/):
// Kampagne mit einer Kooperation und einem Video, Upload-Spalten auf beiden Ebenen,
// Fake-Dropbox (Freigabelinks mit Range) und Fake-SharePoint aus fixtures/fakeSupabase.js.

import { createRequire } from 'module';
import { createFakeSupabase, createFakeSharePoint, ORDNER_UNIQUE } from './fixtures/fakeSupabase.js';
import { createLauf } from '../../scripts/medienablage/altbestand/lauf.mjs';

const require = createRequire(import.meta.url);
const { createOrdner } = require('../../netlify/functions/_shared/ablage/ordner.js');

export const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const K1 = id(1);
export const KA1 = id(2);
export const U1 = id(3);
export const V1 = id(4);
export const K_WEG = id(5);
export const SK = id(31);
export const SV = id(32);
export const SX = id(33);
export const UPLOADER = id(90);

const koop = () => ({
  id: K1, name: 'Lisa', kampagne_id: KA1, creator_id: 'cr1', produktion_id: null,
  kampagne: {
    id: KA1, kampagnenname: 'Auftrag', eigener_name: 'Sommer', unternehmen_id: U1, marke_id: null,
    unternehmen: { id: U1, firmenname: 'Firma', ist_test: false }, marke: null,
  },
});

const SPALTEN = [
  { id: SK, name: 'Fragebogen', field_type: 'upload', entity_type: 'kooperation', kampagne_id: KA1 },
  { id: SV, name: 'Untertitel', field_type: 'upload', entity_type: 'video', kampagne_id: KA1 },
  { id: SX, name: 'Fremd', field_type: 'upload', entity_type: 'kooperation', kampagne_id: id(98) },
];

export const dropboxLink = (pfad) => `https://www.dropbox.com/scl/fi/${pfad}?rlkey=abc&dl=0`;

/** Spalten-Datei im Altbestand (Dropbox-Link). */
export function spaltenAsset(n, { spalte = SK, entity = K1, datei = 'Fragebogen.pdf', groesse = 10 } = {}) {
  return {
    id: id(100 + n), custom_column_id: spalte, entity_id: entity, ablage: 'dropbox',
    file_name: datei, file_size: groesse, file_path: `/Alt/Dropbox/${datei}`, file_url: dropboxLink(`f${n}/${encodeURIComponent(datei)}`),
    uploaded_by: UPLOADER, created_at: '2026-06-01T10:00:00Z',
  };
}

function antwort(status, buf, kopf = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (k) => kopf[k.toLowerCase()] ?? null },
    arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
  };
}

/** Dropbox-Freigabelinks: Pfad -> Inhalt; Range wie beim echten Download (206 + Content-Range). */
export function fakeDropbox(dateien = {}) {
  const calls = [];
  const fetchImpl = async (url, { headers = {} } = {}) => {
    calls.push([url, headers.Range || null]);
    const inhalt = dateien[new URL(url).pathname];
    if (!inhalt) return antwort(404, Buffer.from('<html>weg</html>'), { 'content-type': 'text/html' });
    const m = /bytes=(\d+)-(\d+)/.exec(headers.Range || '');
    if (!m) return antwort(200, inhalt, { 'content-length': String(inhalt.length) });
    const von = Number(m[1]);
    const bis = Math.min(Number(m[2]), inhalt.length - 1);
    return antwort(206, inhalt.subarray(von, bis + 1), {
      'content-range': `bytes ${von}-${bis}/${inhalt.length}`, 'content-type': 'application/binary',
    });
  };
  return { fetchImpl, calls, dateien };
}

/** Inhalt zu einem Asset aus spaltenAsset() (Pfad wie im Link). */
export const inhaltFuer = (asset, text = '0123456789') => ({ [new URL(asset.file_url).pathname]: Buffer.from(text) });

export function setup({ assets = [], tabellen = {}, dateien = {} } = {}) {
  const supabase = createFakeSupabase({
    tabellen: {
      ablage_stand: [{ drive_id: 'd1', root_item_id: 'root' }],
      ablage_ordner: [],
      ablage_upload: [],
      kooperationen: [koop()],
      kooperation_videos: [{ id: V1, kooperation_id: K1, position: 1, thema: 'Unboxing' }],
      custom_columns: SPALTEN,
      custom_column_assets: assets,
      custom_column_values: [],
      ...tabellen,
    },
    unique: {
      ablage_ordner: ORDNER_UNIQUE,
      custom_column_assets: [{ name: 'ux_custom_column_assets_ablage_item', key: (r) => (r.item_id ? `${r.drive_id}|${r.item_id}` : null) }],
    },
    rpc: { ablage_pfad_umschreiben: () => 0, ablage_url_umschreiben: () => 0 },
  });
  const sp = createFakeSharePoint();
  const ordner = createOrdner({ supabase, sp, schlafen: async () => {} });
  const dropbox = fakeDropbox(dateien);
  const lauf = (o = {}) => {
    const ergebnisse = [];
    const l = createLauf({
      supabase, ablage: o.trocken ? null : { sp, ordner }, dropboxSuche: o.dropboxSuche, fetchImpl: dropbox.fetchImpl, schlafen: async () => {}, chunkBytes: 4,
    });
    return l.lauf({ trocken: false, ...o, melden: (e, r) => ergebnisse.push({ e, r }) }).then((x) => ({ ...x, ergebnisse }));
  };
  return { supabase, sp, ordner, dropbox, lauf, db: supabase.db };
}

/** Dateien (keine Ordner) unter einem Eltern-Item. */
export const dateienIn = (sp, parentId) => [...sp.items.values()].filter((i) => i.parent === parentId && !i.folder);

/** Ein Aufruf von supabase.from(tabelle).<methode> scheitert einmal (Netz weg zwischen zwei Schritten). */
export function einmalScheitern(supabase, tabelle, methode) {
  const from = supabase.from;
  supabase.from = (t) => {
    const b = from(t);
    if (t !== tabelle) return b;
    b[methode] = () => {
      supabase.from = from;
      throw new Error('Netz weg');
    };
    return b;
  };
}
