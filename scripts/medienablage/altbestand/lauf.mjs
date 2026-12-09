// altbestand/lauf.mjs
// Ein Lauf ueber den Altbestand (ablage = 'dropbox' bzw. Dokument ohne SharePoint-Datei):
// offene Zeilen laden, je Zeile Ziel pruefen, Datei uebertragen, Zeile umstellen.
// Fortschritt steht in den Zeilen selbst: was umgestellt ist, wird beim naechsten Lauf nicht
// mehr geladen. Trockenlauf: nur pruefen und das Ziel nennen, nichts anlegen.

import { createRequire } from 'node:module';
import { AltbestandFehler, ergebnisAusFehler } from './bericht.mjs';
import { createQuelle, quelleAusUrl, nameAusPfad } from './quelle.mjs';
import { createZiel } from './ziel.mjs';
import { createSchreiben } from './schreiben.mjs';

const require = createRequire(import.meta.url);
const A = '../../../netlify/functions/_shared/ablage';
const { TABELLE } = require(`${A}/asset.js`);
const { dateiname } = require(`${A}/pfad.js`);
const dokument = require(`${A}/dokument.js`);

const SEITE = 1000;
const ASSET_TYPEN = ['spalte', 'video', 'story', 'still', 'roh'];
// Promote-Finale teilen die Datei des Originals und ziehen beim Umstellen mit (asset.umstellen)
const MIT_SOURCE = new Set(['video', 'story', 'still']);
export const ALLE_TYPEN = [...ASSET_TYPEN, ...dokument.TYPEN];

/**
 * @param {object} deps
 * @param {object} deps.supabase Service-Client
 * @param {object|null} deps.ablage ablageAusEnv() (sp, ordner); im Trockenlauf null
 */
export function createLauf({ supabase, ablage = null, dropboxSuche = null, fetchImpl, schlafen, jetzt = () => Date.now(), chunkBytes, kopieWartenMs }) {
  const sp = ablage?.sp || null;
  const quelle = createQuelle({ supabase, sp, dropboxSuche, fetchImpl, schlafen, jetzt, chunkBytes, kopieWartenMs });
  const ziel = createZiel({ supabase, ordner: ablage?.ordner || null });
  const schreiben = sp ? createSchreiben({ supabase, sp, jetzt }) : null;

  async function seiten(abfrage) {
    const out = [];
    for (let von = 0; ; von += SEITE) {
      const { data, error } = await abfrage().order('id', { ascending: true }).range(von, von + SEITE - 1);
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < SEITE) return out;
    }
  }

  async function offeneAssets(typ) {
    const rows = await seiten(() => {
      const q = supabase.from(TABELLE[typ]).select('*').eq('ablage', 'dropbox');
      return MIT_SOURCE.has(typ) ? q.is('source_asset_id', null) : q;
    });
    return rows.map((row) => ({
      typ,
      tabelle: TABELLE[typ],
      row,
      quelle: quelleAusUrl(row.file_url),
      name: row.file_name || nameAusPfad(row.file_url),
    }));
  }

  async function offeneDokumente(typ) {
    const def = dokument.DOKUMENT[typ];
    const extra = typ === 'auftragsdokument' ? ['dokument_typ'] : [];
    const rows = await seiten(() => supabase.from(def.tabelle).select(dokument.spaltenSelect(typ, extra)).eq(def.spalten.ablage, 'dropbox'));
    return rows.flatMap((row) => {
      const q = dokument.quelleVon(typ, row);
      if (!q) return [];
      const pfad = row[def.spalten.pfad] || (def.alt && row[def.alt.pfad]) || q.pfad || q.url;
      return [{
        typ,
        tabelle: def.tabelle,
        row,
        quelle: q.quelle === 'storage' ? { art: 'storage', bucket: q.bucket, pfad: q.pfad } : quelleAusUrl(q.url),
        name: (def.spalten.name && row[def.spalten.name]) || nameAusPfad(pfad),
      }];
    });
  }

  /** Offene Zeilen in fester Reihenfolge: Spalten, Medien, Dokumente. */
  async function laden({ typen = ALLE_TYPEN, ids = null, spalte = null } = {}) {
    const out = [];
    for (const typ of ALLE_TYPEN.filter((t) => typen.includes(t))) {
      out.push(...(dokument.istDokument(typ) ? await offeneDokumente(typ) : await offeneAssets(typ)));
    }
    return out.filter((e) => (!ids || ids.includes(e.row.id)) && (!spalte || e.row.custom_column_id === spalte));
  }

  function quellePflicht(e) {
    if (!e.quelle) throw new AltbestandFehler('unbekannte_quelle', { ueberspringen: true });
  }

  async function planen(e, { links = false } = {}) {
    quellePflicht(e);
    const g = await ziel.pruefen(e);
    const r = { status: 'geplant', ziel: g.vorschau };
    if (links && e.quelle.art === 'dropbox') r.groesse = await quelle.groesse(e.quelle);
    return r;
  }

  function extraSpalten(e, g, z) {
    if (e.typ === 'spalte') return { kooperation_id: g.ctx.kooperation_id };
    // Bild ohne Video liegt jetzt beim ersten Video und haengt auch dort
    if (e.typ === 'still' && !e.row.video_id && z.kooperation_video_id) return { video_id: z.kooperation_video_id };
    return {};
  }

  // Ordner anlegen nacheinander: parallele Laeufe in denselben Ordner wuerden ihn doppelt anlegen
  let ordnerKette = Promise.resolve();
  function seriell(fn) {
    const p = ordnerKette.then(fn);
    ordnerKette = p.catch(() => {});
    return p;
  }

  async function umziehen(e) {
    quellePflicht(e);
    const g = await ziel.pruefen(e);
    const z = await seriell(() => g.sicherstellen());
    const kontext = { ...g.ctx, ordner_pfad: z.ordner.pfad, altbestand: { tabelle: e.tabelle, id: e.row.id } };

    let item;
    let ersatz;
    let uploadId = null;
    const fund = await schreiben.vorlauf(e, z.ordner);
    if (fund) {
      item = fund.item;
      uploadId = fund.upload.id;
    } else {
      const merken = async (name, gr) => {
        uploadId = await schreiben.uploadMerken({ typ: e.typ, ordner: z.ordner, name, groesse: gr, kontext });
      };
      ({ item, ersatz } = await quelle.uebertragen(e.quelle, { ordner: z.ordner, name: dateiname(e.name), suchName: e.name, vorCommit: merken }));
      if (!item?.id) throw new AltbestandFehler('commit_ohne_item');
    }
    // Keine Groessenpruefung nach dem Commit: jeder Chunk ist auf Laenge geprueft, Graph schliesst die
    // Session nur vollstaendig ab, und SharePoint schreibt Metadaten in Office- und JPEG-Dateien.
    await schreiben.uploadItem(uploadId, item);

    const pfad = `${z.ordner.pfad}/${item.name}`;
    if (dokument.istDokument(e.typ)) await schreiben.dokument(e.typ, e.row, item, { pfad });
    else await schreiben.asset(e.typ, e.row, item, { pfad, extra: extraSpalten(e, g, z) });
    if (e.typ === 'spalte') await schreiben.zellenLink(e.row, z.link);
    await schreiben.uploadAbschliessen(uploadId);
    return {
      status: 'fertig', pfad, item_id: item.id, bytes: Number(item.size) || 0,
      ...(fund ? { wiederaufnahme: true } : {}),
      ...(ersatz ? { dropbox_ersatz: ersatz } : {}),
    };
  }

  /**
   * @param {{ trocken?: boolean, links?: boolean, limit?: number, typen?: string[], ids?: string[], spalte?: string,
   *           parallel?: number, melden?: (e, r) => void }} o
   */
  async function lauf({ trocken = true, links = false, limit = 0, parallel = 1, melden = () => {}, ...filter } = {}) {
    if (!trocken && !schreiben) throw new Error('SharePoint nicht konfiguriert');
    const offen = await laden(filter);
    const auswahl = limit > 0 ? offen.slice(0, limit) : offen;
    if (!trocken) await ablage.ordner.wurzel();
    let naechster = 0;
    async function arbeiter() {
      while (naechster < auswahl.length) {
        const e = auswahl[naechster++];
        let r;
        try {
          r = trocken ? await planen(e, { links }) : await umziehen(e);
        } catch (err) {
          r = ergebnisAusFehler(err);
        }
        melden(e, r);
      }
    }
    await Promise.all(Array.from({ length: Math.max(1, parallel) }, arbeiter));
    return { offen: offen.length, bearbeitet: auswahl.length };
  }

  return { laden, planen, umziehen, lauf };
}
