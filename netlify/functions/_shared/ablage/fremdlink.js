// _shared/ablage/fremdlink.js
// Von Hand hinterlegter SharePoint-Link je Kooperationsvideo (Kooperationstabelle, Content-Zelle).
// Mitarbeiter laden selbst nach SharePoint hoch und fügen den Link ein. Der Server löst ihn über die
// shares-API auf (nur Links unseres Tenants) und speichert drive_id/item_id; daraus entstehen der
// Kunden-Leselink (freigabe.js, ordner_art 'fremdlink') und die Dateien für das ZIP der Übersicht.
// Schreiben nur Team, Dateien lesen jeder mit Zugriff auf die Kooperation.

const { istUuid } = require('./konfig');
const { istStaff, sichtbar, erlaubteKooperationen } = require('./zugriff');
const { AblageFehler } = require('./http');
const { linksWiderrufen } = require('./freigabe');

const MAX_DATEIEN = 200;
const SPALTEN = 'id, kooperation_id, sharepoint_link, sharepoint_drive_id, sharepoint_item_id';
const KIND_FELDER = 'id,name,size,file,folder,lastModifiedDateTime';
// Graph antwortet so auf Links, die es nicht kennt oder die nicht in unserem Tenant liegen
const UNBEKANNT = new Set([400, 401, 403, 404]);

/** Site und OneDrive desselben Tenants: firma.sharepoint.com und firma-my.sharepoint.com. */
function tenantHosts(host) {
  const m = /^([a-z0-9-]+?)(?:-my)?\.sharepoint\.com$/i.exec(host || '');
  if (!m) return null;
  const t = m[1].toLowerCase();
  return new Set([`${t}.sharepoint.com`, `${t}-my.sharepoint.com`]);
}

function linkPruefen(url, host) {
  let u;
  try {
    u = new URL(String(url || '').trim());
  } catch {
    throw new AblageFehler(400, 'Kein gültiger Link', 'link_ungueltig');
  }
  if (u.protocol !== 'https:' || !/\.sharepoint\.com$/i.test(u.hostname)) {
    throw new AblageFehler(400, 'Nur SharePoint-Links', 'link_ungueltig');
  }
  const erlaubt = tenantHosts(host);
  if (erlaubt && !erlaubt.has(u.hostname.toLowerCase())) {
    throw new AblageFehler(422, 'Der Link gehört nicht zu unserem SharePoint', 'fremder_tenant');
  }
  return u.toString();
}

/**
 * @param {{ supabase: object, ablage: object|null, jetzt?: () => number }} deps
 */
function createFremdlink({ supabase, ablage, jetzt = () => Date.now() }) {
  const sp = ablage?.sp || null;
  const host = ablage?.konfig?.host || '';

  async function videoPruefen({ benutzer, caller }, videoId, { team = false } = {}) {
    if (!istUuid(videoId)) throw new AblageFehler(400, 'video_id fehlt');
    if (!benutzer || benutzer.freigeschaltet === false) throw new AblageFehler(403, 'Keine Berechtigung');
    if (team && !istStaff(benutzer)) throw new AblageFehler(403, 'Nur interne Mitarbeiter');
    const v = await sichtbar(caller, 'kooperation_videos', videoId, 'id, kooperation_id');
    if (!v) throw new AblageFehler(404, 'Video nicht gefunden');
    const erlaubt = await erlaubteKooperationen({ benutzer, caller }, [v.kooperation_id]);
    if (!erlaubt.has(v.kooperation_id)) throw new AblageFehler(404, 'Video nicht gefunden');
    if (!sp) throw new AblageFehler(409, 'SharePoint ist nicht eingerichtet', 'nicht_sharepoint');
    return v;
  }

  async function gespeichert(videoId) {
    const { data, error } = await supabase.from('kooperation_videos').select(SPALTEN).eq('id', videoId).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function aufloesen(url) {
    try {
      const it = await sp.freigabeAufloesen(url);
      if (it?.itemId && it.driveId) return it;
    } catch (err) {
      if (!UNBEKANNT.has(err?.status)) throw err;
    }
    throw new AblageFehler(422, 'Link nicht gefunden oder nicht in unserem SharePoint', 'link_unbekannt');
  }

  async function speichern(videoId, werte) {
    const { error } = await supabase.from('kooperation_videos').update(werte).eq('id', videoId);
    if (error) throw error;
  }

  /** Kunden-Leselinks auf das bisherige Ziel zurückziehen, sonst zeigt ein alter Link weiter darauf. */
  async function altLinksWiderrufen(alt, grund) {
    if (!alt?.sharepoint_item_id) return;
    const { data, error } = await supabase.from('ablage_freigabelink')
      .select('id, drive_id, item_id, permission_id')
      .eq('kooperation_id', alt.kooperation_id).eq('drive_id', alt.sharepoint_drive_id)
      .eq('item_id', alt.sharepoint_item_id).eq('ordner_art', 'fremdlink').is('widerrufen_at', null);
    if (error) throw error;
    if (data?.length) await linksWiderrufen({ supabase, sp, jetzt }, data, grund);
  }

  /** { video_id, url } -> Link prüfen, auflösen, speichern. `vorher` erlaubt im Frontend "Rückgängig". */
  async function hinterlegen(ctx) {
    const v = await videoPruefen(ctx, ctx.body.video_id, { team: true });
    const url = linkPruefen(ctx.body.url, host);
    const it = await aufloesen(url);
    const alt = await gespeichert(v.id);
    await speichern(v.id, { sharepoint_link: url, sharepoint_drive_id: it.driveId, sharepoint_item_id: it.itemId });
    if (alt?.sharepoint_item_id && alt.sharepoint_item_id !== it.itemId) await altLinksWiderrufen(alt, 'fremdlink_ersetzt');
    return { sharepoint_link: url, name: it.name || null, ordner: !!it.ordner, vorher: alt?.sharepoint_link || null };
  }

  async function entfernen(ctx) {
    const v = await videoPruefen(ctx, ctx.body.video_id, { team: true });
    const alt = await gespeichert(v.id);
    if (!alt?.sharepoint_link && !alt?.sharepoint_item_id) return { ok: true, vorher: null };
    await speichern(v.id, { sharepoint_link: null, sharepoint_drive_id: null, sharepoint_item_id: null });
    await altLinksWiderrufen(alt, 'fremdlink_entfernt');
    return { ok: true, vorher: alt.sharepoint_link || null };
  }

  /** Dateien hinter dem Link (eine Datei oder die Dateien direkt im Ordner) mit frischer Download-URL. */
  async function dateien(ctx) {
    const v = await videoPruefen(ctx, ctx.body.video_id);
    const g = await gespeichert(v.id);
    if (!g?.sharepoint_item_id) return { dateien: [] };
    const drive = g.sharepoint_drive_id;
    const it = await sp.downloadUrl(g.sharepoint_item_id, { drive });
    if (!it) return { dateien: [] };
    // Nur Dateien tragen eine downloadUrl; ohne ist es ein Ordner
    if (it.url) return { dateien: [{ name: it.name, groesse: it.groesse || 0, url: it.url }] };
    const kinder = (await sp.kinder(g.sharepoint_item_id, KIND_FELDER, { drive }))
      .filter((k) => k.file && !String(k.name || '').startsWith('.'))
      .slice(0, MAX_DATEIEN);
    if (!kinder.length) return { dateien: [] };
    const urls = await sp.downloadUrls(kinder.map((k) => k.id), { drive });
    return {
      dateien: kinder
        .map((k) => ({ name: k.name, groesse: k.size || 0, url: urls.get(k.id) || null, geaendert: k.lastModifiedDateTime || null }))
        .filter((d) => d.url),
    };
  }

  return { hinterlegen, entfernen, dateien };
}

module.exports = { createFremdlink, linkPruefen, tenantHosts };
