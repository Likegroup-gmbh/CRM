// altbestand/schreiben.mjs
// Datenbank-Seite des Altbestand-Umzugs:
//   ablage_upload vor dem Commit: der Abgleich wartet dann auf die Zeile, statt selbst ein Asset
//     anzulegen (klassifizierung.js, upload_laeuft). kontext.altbestand merkt die Bestandszeile.
//   vorlauf(): Datei eines abgebrochenen Laufs im Zielordner wiederfinden statt doppelt hochzuladen.
//   asset()/dokument(): Bestandszeile auf die SharePoint-Datei umstellen. Hat der Abgleich die Datei
//     schon als eigene Zeile angelegt (Unique-Konflikt), weicht seine Zeile: uploaded_by, created_at
//     und Kommentare der Bestandszeile bleiben.
//   zellenLink(): Ordner-Link der Spalten-Zelle, nur wenn leer oder noch ein Dropbox-Link.

import { createRequire } from 'node:module';
import { AltbestandFehler } from './bericht.mjs';

const require = createRequire(import.meta.url);
const A = '../../../netlify/functions/_shared/ablage';
const { TYPEN, dateiSpalten, umstellen, entfernenNachItem, findeUeberall } = require(`${A}/asset.js`);
const { konfliktNamePasst } = require(`${A}/pfad.js`);
const dokument = require(`${A}/dokument.js`);

// So lange kann ein Commit bzw. eine Kopie noch nachlaufen, bevor ein offener Vorlauf verworfen wird
const VORLAUF_FRIST_MS = 30 * 60 * 1000;

export function createSchreiben({ supabase, sp, driveId = sp?.driveId, jetzt = () => Date.now() }) {
  const iso = () => new Date(jetzt()).toISOString();
  const uploads = () => supabase.from('ablage_upload');

  async function uploadMerken({ typ, ordner, name, groesse, kontext }) {
    const { data, error } = await uploads().insert({
      drive_id: driveId,
      parent_item_id: ordner.item_id,
      name,
      groesse: groesse || 0,
      typ,
      kontext,
      erstellt_at: iso(),
    }).select('id').single();
    if (error) throw error;
    return data.id;
  }

  async function uploadSetzen(id, patch) {
    if (!id) return;
    const { error } = await uploads().update(patch).eq('id', id);
    if (error) throw error;
  }

  /** Gehoert das Item schon einer anderen Zeile (Asset oder Dokument)? */
  async function fremdBelegt(itemId, e) {
    const a = await findeUeberall(supabase, driveId, itemId);
    if (a && !(a.typ === e.typ && a.row.id === e.row.id)) return true;
    const d = await dokument.findeNachItem(supabase, driveId, itemId);
    return !!d && !(d.typ === e.typ && d.row.id === e.row.id);
  }

  /**
   * Datei eines abgebrochenen Laufs im Zielordner. -> { item, upload } | null
   * Mit item_id im Vorlauf ist die Datei sicher die eigene, ohne nur bei gleichem Namen im Zielordner.
   */
  async function vorlauf(e, ordner) {
    const { data, error } = await uploads().select('*').eq('drive_id', driveId).eq('parent_item_id', ordner.item_id);
    if (error) throw error;
    const eigene = (data || [])
      .filter((u) => !u.abgeschlossen_at && u.kontext?.altbestand?.tabelle === e.tabelle && u.kontext?.altbestand?.id === e.row.id)
      .sort((a, b) => String(b.erstellt_at).localeCompare(String(a.erstellt_at)));
    let kinder = null;
    for (const up of eigene) {
      let item = up.item_id ? await sp.item(up.item_id) : null;
      if (!item && !up.item_id) {
        kinder ??= await sp.kinder(ordner.item_id);
        for (const k of kinder) {
          // Nur der Name zaehlt: SharePoint aendert die Groesse von Office- und JPEG-Dateien
          if (k.folder || !konfliktNamePasst(up.name, k.size, k)) continue;
          if (!(await fremdBelegt(k.id, e))) {
            item = k;
            break;
          }
        }
      }
      if (item) return { item, upload: up };
      if (jetzt() - (Date.parse(up.erstellt_at || '') || 0) < VORLAUF_FRIST_MS) throw new AltbestandFehler('vorlauf_offen');
      const { error: delErr } = await uploads().delete().eq('id', up.id);
      if (delErr) throw delErr;
    }
    return null;
  }

  async function asset(typ, row, item, { pfad, extra = {} }) {
    const werte = { ...dateiSpalten(item, { driveId, pfad }), ...extra };
    try {
      return await umstellen(supabase, typ, row, werte);
    } catch (err) {
      if (err?.code !== '23505') throw err;
    }
    for (const t of TYPEN) await entfernenNachItem(supabase, t, driveId, item.id);
    return umstellen(supabase, typ, row, werte);
  }

  async function dok(typ, row, item, { pfad }) {
    const { tabelle } = dokument.DOKUMENT[typ];
    const werte = dokument.spaltenAusItem(typ, item, { driveId, pfad });
    const setzen = () => supabase.from(tabelle).update(werte).eq('id', row.id);
    let { error } = await setzen();
    if (error?.code === '23505') {
      await dokument.entfernenNachItem(supabase, driveId, item.id);
      ({ error } = await setzen());
    }
    if (error) throw error;
  }

  async function zellenLink(row, link) {
    if (!link?.item_id) return;
    const url = (await sp.item(link.item_id, 'id,webUrl'))?.webUrl;
    if (!url) return;
    const { data: wert, error } = await supabase.from('custom_column_values').select('value')
      .eq('custom_column_id', row.custom_column_id).eq('entity_id', row.entity_id).maybeSingle();
    if (error) throw error;
    if (wert?.value && !/dropbox\.com/i.test(String(wert.value))) return;
    const { error: upErr } = await supabase.from('custom_column_values').upsert(
      { custom_column_id: row.custom_column_id, entity_id: row.entity_id, value: url, updated_at: iso() },
      { onConflict: 'custom_column_id,entity_id' },
    );
    if (upErr) throw upErr;
  }

  return {
    uploadMerken,
    uploadItem: (id, item) => uploadSetzen(id, { item_id: item.id }),
    uploadAbschliessen: (id) => uploadSetzen(id, { abgeschlossen_at: iso() }),
    vorlauf,
    asset,
    dokument: dok,
    zellenLink,
  };
}
