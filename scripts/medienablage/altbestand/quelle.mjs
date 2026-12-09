// altbestand/quelle.mjs
// Wo liegt eine Altbestand-Datei, und wie kommt sie in einen SharePoint-Ordner:
//   dropbox:  Freigabelink mit dl=1, Range-GET in Chunks in eine Upload-Session (deferCommit)
//   onedrive: Freigabelink im Tenant (persoenliches OneDrive), Kopie per Graph
//   storage:  Supabase-Storage, ganz in den Speicher, dann in die Session
// Dropbox braucht keinen Token: die Freigabelinks laden ohne Anmeldung (ADR 0085). Nur fuer tote
// Links sucht dropboxSuche.mjs dieselbe Datei ueber die API, wenn DROPBOX_* gesetzt ist.
// `vorCommit(name, groesse)` laeuft, bevor die Datei sichtbar wird (ablage_upload merken).

import { createRequire } from 'node:module';
import { AltbestandFehler } from './bericht.mjs';

const require = createRequire(import.meta.url);
const { CHUNK_BYTES } = require('../../../netlify/functions/_shared/ablage/konfig.js');
const { STORAGE_URL } = require('../../../netlify/functions/_shared/ablage/dokument.js');

const VERSUCHE = 4;
const KOPIE_TAKT_MS = 3000;
const KOPIE_WARTEN_MS = 10 * 60 * 1000;
const TOTER_LINK = new Set(['dropbox_keine_datei', 'dropbox_fehlt']);

/** Link aus file_url -> { art, url } | { art: 'storage', bucket, pfad } | null */
export function quelleAusUrl(url) {
  if (!url) return null;
  let u;
  try {
    u = new URL(String(url));
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host === 'dropbox.com' || host === 'www.dropbox.com' || host.endsWith('.dropboxusercontent.com')) {
    u.searchParams.delete('raw');
    u.searchParams.set('dl', '1');
    return { art: 'dropbox', url: u.toString() };
  }
  const m = STORAGE_URL.exec(String(url));
  if (m) return { art: 'storage', bucket: decodeURIComponent(m[1]), pfad: decodeURIComponent(m[2]) };
  if (host.endsWith('.sharepoint.com')) return { art: 'onedrive', url: String(url) };
  return null;
}

/** Letzter Pfadteil einer URL bzw. eines Pfads, ohne Query. */
export function nameAusPfad(s) {
  const teil = String(s || '').split(/[?#]/)[0].split('/').pop() || '';
  try {
    return decodeURIComponent(teil);
  } catch {
    return teil;
  }
}

/**
 * @param {object} deps
 * @param {object} deps.supabase Service-Client (Storage)
 * @param {object} [deps.sp] createSharePoint(); im Trockenlauf nicht noetig
 */
export function createQuelle({
  supabase,
  sp = null,
  dropboxSuche = null,
  fetchImpl = (...a) => fetch(...a),
  schlafen = (ms) => new Promise((r) => setTimeout(r, ms)),
  jetzt = () => Date.now(),
  chunkBytes = CHUNK_BYTES,
  kopieWartenMs = KOPIE_WARTEN_MS,
}) {
  async function holen(url, headers) {
    for (let versuch = 1; ; versuch++) {
      const resp = await fetchImpl(url, { headers, redirect: 'follow' });
      if ((resp.status === 429 || resp.status >= 500) && versuch < VERSUCHE) {
        await resp.arrayBuffer().catch(() => null);
        await schlafen(1000 * 2 ** versuch);
        continue;
      }
      return resp;
    }
  }

  const linkFehler = (resp) => new AltbestandFehler(resp.status === 404 || resp.status === 410 ? 'dropbox_fehlt' : `dropbox_${resp.status}`);

  /** Groesse ueber Range 0-0. Eine HTML-Seite statt der Datei heisst: Link tot oder gesperrt. */
  async function dropboxGroesse(url) {
    const resp = await holen(url, { Range: 'bytes=0-0' });
    await resp.arrayBuffer().catch(() => null);
    if (resp.status === 416) return 0;
    if (resp.status !== 206 && resp.status !== 200) throw linkFehler(resp);
    if (/text\/html/i.test(resp.headers.get('content-type') || '')) throw new AltbestandFehler('dropbox_keine_datei');
    const m = /\/(\d+)\s*$/.exec(resp.headers.get('content-range') || '');
    if (m) return Number(m[1]);
    const laenge = Number(resp.headers.get('content-length'));
    if (resp.status === 200 && laenge > 0) return laenge;
    throw new AltbestandFehler('dropbox_ohne_groesse');
  }

  async function rangeLesen(url, von, bis) {
    const resp = await holen(url, { Range: `bytes=${von}-${bis}` });
    if (resp.status !== 206 && !(resp.status === 200 && von === 0)) {
      await resp.arrayBuffer().catch(() => null);
      throw linkFehler(resp);
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    return resp.status === 200 ? buf.subarray(0, bis - von + 1) : buf;
  }

  async function storageLesen(q) {
    const { data, error } = await supabase.storage.from(q.bucket).download(q.pfad);
    if (error) {
      // Fehlendes Objekt meldet supabase-js teils nur als StorageUnknownError "{}" mit 400 in originalError
      const status = error.statusCode || error.status || error.originalError?.status || '';
      if (/not.?found|404/i.test(`${error.message} ${status}`) || status === 400) throw new AltbestandFehler('storage_fehlt');
      throw new AltbestandFehler(`storage: ${String(error.message).slice(0, 200)}`);
    }
    return Buffer.from(await data.arrayBuffer());
  }

  /** Bytes in eine Session mit deferCommit; erst nach vorCommit wird die Datei sichtbar. */
  async function inSession(ordner, name, groesse, lesen, vorCommit) {
    const { uploadUrl } = await sp.uploadSession(ordner.item_id, name, { conflict: 'rename', deferCommit: true });
    try {
      for (let von = 0; von < groesse; von += chunkBytes) {
        const bis = Math.min(groesse, von + chunkBytes) - 1;
        const buf = await lesen(von, bis);
        if (buf.length !== bis - von + 1) throw new AltbestandFehler('quelle_unvollstaendig');
        await sp.chunkHochladen(uploadUrl, buf, von, groesse);
      }
      await vorCommit(name, groesse);
    } catch (err) {
      await sp.sessionVerwerfen(uploadUrl).catch(() => {});
      throw err;
    }
    return sp.sessionAbschliessen(uploadUrl);
  }

  async function kopie(q, ordner, name, vorCommit) {
    let f;
    try {
      f = await sp.freigabeAufloesen(q.url);
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) throw new AltbestandFehler('onedrive_kein_zugriff');
      if (err?.status === 400 || err?.status === 404 || err?.status === 410) throw new AltbestandFehler('onedrive_fehlt');
      throw err;
    }
    if (f.ordner) throw new AltbestandFehler('onedrive_ordner', { ueberspringen: true });
    await vorCommit(name, f.groesse ?? 0);
    const monitor = await sp.kopieren(f.driveId, f.itemId, ordner.item_id, name);
    if (!monitor) throw new AltbestandFehler('kopie_ohne_monitor');
    const ende = jetzt() + kopieWartenMs;
    for (;;) {
      const st = await sp.kopierStatus(monitor);
      if (st.status === 'completed' && st.itemId) {
        const item = await sp.item(st.itemId);
        if (!item) throw new AltbestandFehler('kopie_ohne_item');
        return { item, groesse: f.groesse ?? null };
      }
      if (st.status === 'failed') throw new AltbestandFehler('kopie_fehlgeschlagen');
      if (jetzt() >= ende) throw new AltbestandFehler('kopie_dauert');
      await schlafen(KOPIE_TAKT_MS);
    }
  }

  /**
   * Datei in den Ordner uebertragen. -> { item, groesse } (groesse: Soll-Groesse der Quelle)
   * @param {{ item_id: string }} a.ordner Zielordner
   * @param {string} a.name bereinigter Dateiname
   */
  /** Toter Link: dieselbe Datei ueber die Dropbox-API (exakter Name, genau ein Treffer). */
  async function dropboxErsatz(err, suchName) {
    if (!dropboxSuche || !TOTER_LINK.has(err?.grund)) throw err;
    const fund = await dropboxSuche.finden(suchName);
    if (!fund) throw err;
    return { groesse: fund.groesse, lesen: (von, bis) => dropboxSuche.lesen(fund.pfad, von, bis), ersatz: fund.pfad };
  }

  async function uebertragen(q, { ordner, name, suchName = name, vorCommit = async () => {} }) {
    if (!sp) throw new Error('SharePoint fehlt');
    if (q.art === 'onedrive') return kopie(q, ordner, name, vorCommit);
    if (q.art === 'dropbox') {
      const d = await dropboxGroesse(q.url)
        .then((groesse) => ({ groesse, lesen: (von, bis) => rangeLesen(q.url, von, bis) }))
        .catch((err) => dropboxErsatz(err, suchName));
      if (!d.groesse) throw new AltbestandFehler('leer', { ueberspringen: true });
      const item = await inSession(ordner, name, d.groesse, d.lesen, vorCommit);
      return { item, groesse: d.groesse, ...(d.ersatz ? { ersatz: d.ersatz } : {}) };
    }
    if (q.art === 'storage') {
      const inhalt = await storageLesen(q);
      if (!inhalt.length) throw new AltbestandFehler('leer', { ueberspringen: true });
      const item = await inSession(ordner, name, inhalt.length, async (von, bis) => inhalt.subarray(von, bis + 1), vorCommit);
      return { item, groesse: inhalt.length };
    }
    throw new AltbestandFehler(`quelle_${q.art}`, { ueberspringen: true });
  }

  /** Trockenlauf mit --links: Ist der Dropbox-Link noch ladbar? -> Groesse */
  async function groesse(q) {
    return q.art === 'dropbox' ? dropboxGroesse(q.url) : null;
  }

  return { uebertragen, groesse };
}
