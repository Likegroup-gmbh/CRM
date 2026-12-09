// altbestand/dropboxSuche.mjs
// Rueckfall fuer tote Dropbox-Freigabelinks: Ist der Link widerrufen, die Datei aber noch da
// (verschoben, kopiert), findet die Dropbox-API sie ueber den exakten Dateinamen. Nur ein einziger
// aktiver Treffer zaehlt, bei mehreren bleibt der Link tot. Braucht DROPBOX_* in der Env-Datei.

import { AltbestandFehler } from './bericht.mjs';

const API = 'https://api.dropboxapi.com/2';
const CONTENT = 'https://content.dropboxapi.com/2';

/** Header-Wert fuer Dropbox-API-Arg: Nicht-ASCII als \uXXXX, sonst lehnt der HTTP-Header ab. */
const apiArg = (o) => JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

export function dropboxSucheAusEnv(env = process.env, fetchImpl) {
  const { DROPBOX_REFRESH_TOKEN: refreshToken, DROPBOX_APP_KEY: appKey, DROPBOX_APP_SECRET: appSecret } = env;
  return refreshToken && appKey && appSecret ? createDropboxSuche({ refreshToken, appKey, appSecret, fetchImpl }) : null;
}

export function createDropboxSuche({ refreshToken, appKey, appSecret, fetchImpl = (...a) => fetch(...a), jetzt = () => Date.now() }) {
  let token = null;
  let pfadWurzel = null;

  async function anmelden() {
    if (token && token.bis > jetzt()) return token.wert;
    const resp = await fetchImpl('https://api.dropboxapi.com/oauth2/token', {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken, client_id: appKey, client_secret: appSecret }),
    });
    const j = await resp.json().catch(() => null);
    if (!resp.ok || !j?.access_token) throw new AltbestandFehler(`dropbox_api_anmeldung_${resp.status}`);
    token = { wert: j.access_token, bis: jetzt() + (Number(j.expires_in) || 3600) * 1000 - 60_000 };
    return token.wert;
  }

  async function aufruf(endpunkt, body) {
    const kopf = { Authorization: `Bearer ${await anmelden()}`, 'Content-Type': 'application/json', ...(pfadWurzel || {}) };
    const resp = await fetchImpl(`${API}/${endpunkt}`, { method: 'POST', headers: kopf, body: JSON.stringify(body) });
    const j = await resp.json().catch(() => null);
    if (!resp.ok) throw new AltbestandFehler(`dropbox_api_${resp.status}`);
    return j;
  }

  /** Team-Ordner liegen im Root-Namespace, nicht im persoenlichen Home. */
  async function wurzel() {
    if (pfadWurzel) return;
    const resp = await fetchImpl(`${API}/users/get_current_account`, { method: 'POST', headers: { Authorization: `Bearer ${await anmelden()}` } });
    const root = (await resp.json().catch(() => null))?.root_info?.root_namespace_id;
    pfadWurzel = root ? { 'Dropbox-API-Path-Root': JSON.stringify({ '.tag': 'root', root }) } : {};
  }

  /** Genau eine aktive Datei mit exakt diesem Namen. -> { pfad, groesse } | null */
  async function finden(name) {
    if (!name) return null;
    await wurzel();
    const j = await aufruf('files/search_v2', { query: name, options: { max_results: 50, file_status: 'active', filename_only: true } });
    const treffer = (j?.matches || [])
      .map((m) => m.metadata?.metadata)
      .filter((m) => m?.['.tag'] === 'file' && m.name.toLowerCase() === String(name).toLowerCase());
    return treffer.length === 1 ? { pfad: treffer[0].path_lower, groesse: Number(treffer[0].size) } : null;
  }

  async function lesen(pfad, von, bis) {
    await wurzel();
    const kopf = {
      Authorization: `Bearer ${await anmelden()}`,
      'Dropbox-API-Arg': apiArg({ path: pfad }),
      Range: `bytes=${von}-${bis}`,
      ...pfadWurzel,
    };
    const resp = await fetchImpl(`${CONTENT}/files/download`, { method: 'POST', headers: kopf });
    if (resp.status !== 206 && resp.status !== 200) {
      await resp.arrayBuffer().catch(() => null);
      throw new AltbestandFehler(`dropbox_api_${resp.status}`);
    }
    const buf = Buffer.from(await resp.arrayBuffer());
    return resp.status === 200 ? buf.subarray(von, bis + 1) : buf;
  }

  return { finden, lesen };
}
