// _shared/dashboard/insights.js
// Insights aus dem Creator-Dashboard (PRD 3.6) in drei Schritten: ablegen (signierte Upload-URL für
// einen Screenshot), speichern (Link und Screenshots am Post des Content-Stücks), abrufen (Zahlen zum
// Link wie „Abrufen“ im CRM, danach bestätigt). Neue Screenshots liest die KI (dashboard-insights-
// ki-background), gestartet vom Server: gleich nach dem Speichern, mit neuem Link erst nach dem Abruf,
// weil beide sonst die Zahlen des anderen überschreiben. Ein bestätigter Post sperrt das Stück.

const crypto = require('crypto');
const { istUuid } = require('../ablage/konfig');
const { AblageFehler } = require('../ablage/http');
const { POST_SPALTEN, TABELLE } = require('../post-zugriff');
const { abrufAusfuehren, abrufSperre } = require('../../post-link-abruf');
const r = require('./insightsRegeln');

const PRO_STUNDE = { insights_lesen: 20, insights_abruf: 20 };
const ZU_VIEL = {
  insights_lesen: 'Du hast gerade viele Screenshots gespeichert. Bitte versuch es später noch einmal.',
  insights_abruf: 'Du hast gerade viele Links gespeichert. Bitte versuch es später noch einmal.',
};
const GESPERRT = 'Die Insights sind bestätigt. Änderungen laufen über das Team.';

/**
 * @param {{ supabase, kiStarten: (postId: string) => Promise<void>, jetzt?, abruf? }} deps
 */
function createInsights({ supabase, kiStarten, jetzt = () => new Date(), abruf = abrufAusfuehren }) {
  async function limit(k, aktion) {
    const seit = new Date(jetzt().getTime() - 60 * 60 * 1000).toISOString();
    const { count } = await supabase.from('dashboard_verify_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('zugang_id', k.zugangId).eq('aktion', aktion).gte('attempted_at', seit);
    if ((count || 0) >= PRO_STUNDE[aktion]) throw new AblageFehler(429, ZU_VIEL[aktion], 'rate_limited');
    await supabase.from('dashboard_verify_attempts').insert({ zugang_id: k.zugangId, aktion });
  }

  /** Content-Stück dieser Kooperation, seine Posts und der Post, den der Creator bearbeiten darf. */
  async function stueckMitPost(k, videoId, postId) {
    if (!istUuid(videoId)) throw new AblageFehler(400, 'Content-Stück fehlt');
    const { data: stueck } = await supabase.from('kooperation_videos').select('id, content_format')
      .eq('id', videoId).eq('kooperation_id', k.kooperationId).maybeSingle();
    if (!stueck) throw new AblageFehler(404, 'Content-Stück nicht gefunden');
    const { data: posts } = await supabase.from(TABELLE).select(`${POST_SPALTEN}, api_raw`).eq('video_id', videoId);
    if ((posts || []).some((p) => p.status === 'confirmed')) throw new AblageFehler(409, GESPERRT, 'gesperrt');
    if (postId && !istUuid(postId)) throw new AblageFehler(400, 'Post fehlt');
    const post = (posts || []).find((p) => p.id === postId) || null;
    if (!post && posts?.length) throw new AblageFehler(409, 'Die Insights wurden gerade geändert. Bitte lade die Seite neu.', 'veraltet');
    if (!post && postId) {
      const { data: fremd } = await supabase.from(TABELLE).select('id').eq('id', postId).maybeSingle();
      if (fremd) throw new AblageFehler(404, 'Post nicht gefunden');
    }
    return { stueck, post };
  }

  /** body: { videoId, postId?, fileName, fileSize, contentType } → { postId, pfad, token } */
  async function ablegen(body, k) {
    await stueckMitPost(k, body.videoId, body.postId || null);
    const postId = body.postId || crypto.randomUUID();
    const name = r.pruefeBild(body);
    const pfad = r.screenshotPfad({
      kampagneId: k.kampagneId, postId, fileName: name, contentType: body.contentType, jetztMs: jetzt().getTime(),
    });
    const { data, error } = await supabase.storage.from(r.BUCKET).createSignedUploadUrl(pfad);
    if (error || !data?.token) throw new AblageFehler(502, 'Der Upload ist gerade nicht möglich. Bitte versuch es gleich noch einmal.');
    return { postId, pfad, token: data.token };
  }

  /** Alles im Ordner des Posts, was nicht mehr in der Liste steht, kommt weg (entfernt oder abgebrochen). */
  async function aufraeumen(ordner, behalten) {
    const { data } = await supabase.storage.from(r.BUCKET).list(ordner, { limit: 100 });
    const vorhanden = (data || []).map((f) => `${ordner}/${f.name}`);
    const weg = vorhanden.filter((p) => !behalten.includes(p));
    if (weg.length) await supabase.storage.from(r.BUCKET).remove(weg);
    return vorhanden;
  }

  /**
   * body: { videoId, postId, link, pfade } → { postId|null, abrufen }
   * Ohne Link und Screenshots verschwindet der eigene Entwurf wieder (Offen).
   */
  async function speichern(body, k) {
    if (!istUuid(body.postId)) throw new AblageFehler(400, 'Post fehlt');
    const { stueck, post } = await stueckMitPost(k, body.videoId, body.postId);
    const link = r.pruefeLink(body.link, { nurBilder: r.nurScreenshots(stueck.content_format) });
    const ordner = r.ordnerVon(k.kampagneId, body.postId);
    const gewuenscht = r.eigenePfade(body.pfade, ordner);
    const vorhanden = await aufraeumen(ordner, gewuenscht);
    const pfade = gewuenscht.filter((p) => vorhanden.includes(p));

    if (!link && !pfade.length) {
      if (post?.dashboard_eingereicht_at) await supabase.from(TABELLE).delete().eq('id', post.id);
      else if (post) await supabase.from(TABELLE).update({ link: null, screenshot_pfade: [] }).eq('id', post.id);
      return { postId: null, abrufen: false };
    }

    const bilderNeu = !r.gleicheListe(post?.screenshot_pfade || [], pfade);
    const lesen = bilderNeu && pfade.length > 0;
    if (lesen) await limit(k, 'insights_lesen');
    const patch = {
      plattform: r.plattformFuer({ link, contentFormat: stueck.content_format, bisher: post?.plattform }),
      link: link || null,
      screenshot_pfade: pfade,
      dashboard_eingereicht_at: jetzt().toISOString(),
      dashboard_eingereicht_von: k.name || null,
      ...(bilderNeu ? { ...r.ohneScreenshotWerte(post), ki_status: lesen ? 'laeuft' : null, ki_fehler: null } : {}),
    };
    const { data: gespeichert, error } = post
      ? await supabase.from(TABELLE).update(patch).eq('id', post.id).select(POST_SPALTEN).single()
      : await supabase.from(TABELLE).insert({
        id: body.postId, video_id: stueck.id, kooperation_id: k.kooperationId, kampagne_id: k.kampagneId,
        source: 'manuell', status: 'draft', metrics: {}, ...patch,
      }).select(POST_SPALTEN).single();
    if (error) throw new AblageFehler(500, 'Speichern ist fehlgeschlagen. Bitte versuch es erneut.');
    const abrufen = Boolean(link) && link !== (post?.link || '') && !abrufSperre(gespeichert);
    if (lesen && !abrufen) await kiStarten(gespeichert.id);
    return { postId: gespeichert.id, abrufen };
  }

  /** Nach dem Abruf: liegt ein angeforderter KI-Lauf noch in der Warteschlange, jetzt starten. */
  async function wartendeKi(postId) {
    const { data } = await supabase.from(TABELLE).select('ki_status, ki_schritt').eq('id', postId).maybeSingle();
    if (data?.ki_status === 'laeuft' && data.ki_schritt === 'wartet') await kiStarten(postId);
  }

  /**
   * body: { postId, runId? } → { fertig, pending?, runId?, bestaetigt?, hinweis? }
   * Scheitert der Abruf, bleibt der Post Eingereicht und das Team ruft im CRM ab.
   */
  async function abrufen(body, k) {
    if (!istUuid(body.postId)) throw new AblageFehler(400, 'Post fehlt');
    const { data: post } = await supabase.from(TABELLE).select(`${POST_SPALTEN}, api_raw`)
      .eq('id', body.postId).eq('kooperation_id', k.kooperationId).maybeSingle();
    if (!post?.dashboard_eingereicht_at || post.status === 'confirmed') throw new AblageFehler(404, 'Post nicht gefunden');
    const runId = body.runId ? String(body.runId) : null;
    if (!runId) await limit(k, 'insights_abruf');
    const res = await abruf({}, { post, runId, userId: null, service: supabase });
    const antwort = JSON.parse(res.body || '{}');
    if (res.statusCode === 200 && antwort.pending) return { fertig: false, pending: true, runId: antwort.runId };
    await wartendeKi(post.id);
    if (res.statusCode !== 200) return { fertig: true, bestaetigt: false, hinweis: antwort.hint || antwort.error || null };
    return { fertig: true, bestaetigt: antwort.post?.status === 'confirmed' };
  }

  return { ablegen, speichern, abrufen };
}

module.exports = { createInsights, GESPERRT };
