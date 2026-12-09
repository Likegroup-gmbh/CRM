// altbestand/ziel.mjs
// Zielordner einer Altbestand-Zeile, nach den Fachspalten der Zeile (nicht nach dem alten Dropbox-Pfad):
//   spalte:              <Kooperation>/<Spaltenname>/[Video_<N>_<Thema>/]  (ordner.spalteZiel)
//   video, story, still: Videos/Video_<N>/Feedbackschleife_<K> bzw. Finale_Version/...  (ordner.zielOrdner)
//   roh:                 Rohmaterial
//   Dokumente:           <Firma>/<Bereich>/<Ebenen>  (ordner.dokumentKette)
// pruefen() liest nur (Trockenlauf), sicherstellen() legt die Ordner an.
// Spalten werden geprueft wie beim Upload (schreiben-spalte.js): Upload-Typ, Kooperation bzw.
// Video vorhanden und in derselben Kampagne wie die Spalte. Sonst ist die Zeile eine Waise.

import { createRequire } from 'node:module';
import { waise } from './bericht.mjs';

const require = createRequire(import.meta.url);
const A = '../../../netlify/functions/_shared/ablage';
const { ladeKooperation } = require(`${A}/kooperation.js`);
const { ladeSpalte } = require(`${A}/ordner-spalte.js`);
const { NAMEN } = require(`${A}/pfad.js`);
const dokument = require(`${A}/dokument.js`);

const VIDEO_SELECT = 'id, kooperation_id, position, thema';

/**
 * @param {object} deps
 * @param {object} deps.supabase Service-Client
 * @param {object|null} deps.ordner Register (ordner.js); im Trockenlauf null
 */
export function createZiel({ supabase, ordner }) {
  async function einzeln(tabelle, select, id) {
    if (!id) return null;
    const { data, error } = await supabase.from(tabelle).select(select).eq('id', id).maybeSingle();
    if (error) throw error;
    return data || null;
  }

  const kopf = (koop) => [NAMEN.kampagne(koop.kampagne), NAMEN.kooperation(koop)];

  async function spalte(row) {
    const s = await ladeSpalte(supabase, row.custom_column_id);
    if (!s) throw waise('spalte_fehlt');
    if (s.field_type !== 'upload') throw waise('keine_upload_spalte');
    let video = null;
    let kooperationId = row.entity_id;
    if (s.entity_type === 'video') {
      video = await einzeln('kooperation_videos', VIDEO_SELECT, row.entity_id);
      if (!video) throw waise('video_fehlt');
      kooperationId = video.kooperation_id;
    }
    const koop = await ladeKooperation(supabase, kooperationId);
    if (!koop) throw waise('kooperation_fehlt');
    if (koop.kampagne_id !== s.kampagne_id) throw waise('andere_kampagne');
    const ctx = {
      typ: 'spalte',
      kooperation_id: koop.id,
      kooperation_video_id: video?.id || null,
      custom_column_id: s.id,
      entity_id: row.entity_id,
    };
    return {
      ctx,
      vorschau: [...kopf(koop), NAMEN.spalte(s), video && NAMEN.video(video)].filter(Boolean).join('/'),
      sicherstellen: () => ordner.spalteZiel(ctx, { koop, spalte: s, video }),
    };
  }

  async function medien(typ, row) {
    const ctx = {
      typ,
      kooperation_id: row.kooperation_id || null,
      kooperation_video_id: row.video_id || null,
      story_id: row.story_id || null,
      version_number: Number(row.version_number) || 1,
      is_final: !!row.is_final,
      variant_name: row.variant_name || null,
    };
    if (typ === 'story' && !ctx.story_id) throw waise('story_fehlt');
    let video = null;
    if (ctx.kooperation_video_id) {
      video = await einzeln('kooperation_videos', VIDEO_SELECT, ctx.kooperation_video_id);
      if (!video) throw waise('video_fehlt');
      ctx.kooperation_id ||= video.kooperation_id;
    } else if (typ === 'video' || typ === 'story') {
      throw waise('video_fehlt');
    }
    if (typ === 'story' && !(await einzeln('kooperation_story', 'id', ctx.story_id))) throw waise('story_fehlt');
    if (!ctx.kooperation_id) throw waise('kooperation_fehlt');
    const koop = await ladeKooperation(supabase, ctx.kooperation_id);
    if (!koop) throw waise('kooperation_fehlt');

    const runde = ctx.is_final ? NAMEN.finale() : NAMEN.schleife(ctx.version_number);
    const unten = typ === 'roh' ? ['Rohmaterial'] : ['Videos', video ? NAMEN.video(video) : '<erstes Video>', runde];
    return {
      ctx,
      vorschau: [...kopf(koop), ...unten].join('/'),
      sicherstellen: () => ordner.zielOrdner(ctx, { koop }),
    };
  }

  async function dok(typ, row) {
    const def = dokument.DOKUMENT[typ];
    const bezugId = dokument.bezugIdVon(typ, row);
    const bezug = bezugId ? await dokument.ladeBezug(supabase, typ, bezugId) : null;
    if (!bezug) throw waise('bezug_fehlt');
    if (!bezug.unternehmen) throw waise('ohne_unternehmen');
    const dokumentTyp = row.dokument_typ || null;
    const ebenen = dokument.dokumentEbenen(typ, bezug, { dokumentTyp });
    return {
      ctx: { typ, bezug_id: bezugId, dokument_typ: dokumentTyp },
      vorschau: [NAMEN.unternehmen(bezug.unternehmen), NAMEN.bereich(def.bereich), ...ebenen.map((e) => e.name)].join('/'),
      sicherstellen: async () => ({ ordner: await ordner.dokumentKette(bezug.unternehmen, def.bereich, ebenen) }),
    };
  }

  /**
   * @param {{ typ: string, row: object }} e
   * @returns {Promise<{ ctx: object, vorschau: string, sicherstellen: () => Promise<{ ordner, link?, kooperation_video_id? }> }>}
   */
  async function pruefen(e) {
    if (e.typ === 'spalte') return spalte(e.row);
    if (dokument.istDokument(e.typ)) return dok(e.typ, e.row);
    return medien(e.typ, e.row);
  }

  return { pruefen };
}
