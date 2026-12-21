// Tab Skripte: lädt die freigegebenen Skripte an den Content-Stücken einer Kooperation und die
// Rückfragen dieser Kooperation, nimmt neue Rückfragen an. Die Form rechnet skriptAnsicht.ts.

import { jsonRes } from '../_shared/zugang/http.ts';
import type { Admin, DashboardKontext, ZugangRow } from './daten.ts';
import { nichtSichtbar, sichtbareKooperation } from './zugriff.ts';
import { oeffentlicheBloecke, pruefeRueckfrage, rueckfragenAnsicht, skriptListe } from './skriptAnsicht.ts';
import type { RueckfrageRow, SkriptEintrag, VideoMitSkript } from './skriptAnsicht.ts';

const DETAIL_SPALTEN = 'id, titel, video_laenge, hook, hauptteil, cta, hook_visuell, hauptteil_visuell, cta_visuell, '
  + 'hook_variante_1, hook_variante_2, hook_variante_3, rezept, caption, text_hook, dokument_bloecke, '
  + 'unternehmen(firmenname, logo_url), marke(markenname, logo_url), kampagne(kampagnenname, eigener_name), '
  + 'produkt(name), strategie_item:strategie_item_id(video_link)';

const RUECKFRAGE_SPALTEN = 'id, parent_id, sektion, ist_visuell, selektion_text, inhalt, author_name, created_by, '
  + 'created_at, erledigt_at';

type Zeile = Record<string, unknown>;

export async function skripteDerKooperation(admin: Admin, koopId: string): Promise<SkriptEintrag[]> {
  const { data } = await admin.from('kooperation_videos')
    .select('position, skript:skript_id(id, titel, status, video_laenge)')
    .eq('kooperation_id', koopId).not('skript_id', 'is', null);
  return skriptListe((data ?? []) as unknown as VideoMitSkript[]);
}

async function ladeDetails(admin: Admin, ids: string[]): Promise<Zeile[]> {
  if (!ids.length) return [];
  const { data } = await admin.from('skripte').select(DETAIL_SPALTEN).in('id', ids);
  return ((data ?? []) as Zeile[]).map((s) => ({ ...s, dokument_bloecke: oeffentlicheBloecke(s.dokument_bloecke) }));
}

async function ladeRueckfragen(admin: Admin, koopId: string, skriptId: string) {
  const { data } = await admin.from('skript_rueckfragen').select(RUECKFRAGE_SPALTEN)
    .eq('kooperation_id', koopId).eq('skript_id', skriptId).order('created_at', { ascending: true });
  return rueckfragenAnsicht((data ?? []) as unknown as RueckfrageRow[]);
}

/**
 * Liste der Skripte; mit skriptId zusätzlich das Skript samt Rückfragen, mit alle=true alle Skripte
 * für den Sammel-Download. Der Creator steht dabei, weil das PDF ihn im Anschreiben nennt.
 */
export async function skripte(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(ctx.headers);
  const { koop, person } = treffer;
  const liste = await skripteDerKooperation(ctx.admin, koop.id);
  const skriptId = String(ctx.body.skriptId ?? '');
  const gewaehlt = liste.find((s) => s.id === skriptId) ?? null;
  const ids = ctx.body.alle === true ? liste.map((s) => s.id) : gewaehlt ? [gewaehlt.id] : [];

  const [details, rueckfragen, creator] = await Promise.all([
    ladeDetails(ctx.admin, ids),
    gewaehlt ? ladeRueckfragen(ctx.admin, koop.id, gewaehlt.id) : Promise.resolve(null),
    ids.length
      ? ctx.admin.from('creator').select('id, vorname, nachname, profilbild_url, instagram').eq('id', koop.creator_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  return jsonRes({
    creatorName: person.name,
    skripte: liste,
    details,
    rueckfragen,
    creator: creator.data ?? null,
  }, 200, ctx.headers);
}

/** Neue Rückfrage des Creators. Nur zu Skripten, die er in dieser Kooperation sieht. */
export async function skriptRueckfrage(ctx: DashboardKontext, zugang: ZugangRow, name: string): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(ctx.headers);
  const skriptId = String(ctx.body.skriptId ?? '');
  const liste = await skripteDerKooperation(ctx.admin, treffer.koop.id);
  if (!liste.some((s) => s.id === skriptId)) {
    return jsonRes({ error: 'Dieses Skript ist für dich nicht (mehr) freigegeben.' }, 404, ctx.headers);
  }
  const eingabe = pruefeRueckfrage(ctx.body);
  if ('fehler' in eingabe) return jsonRes({ error: eingabe.fehler }, 400, ctx.headers);

  const { error } = await ctx.admin.from('skript_rueckfragen').insert({
    skript_id: skriptId,
    kooperation_id: treffer.koop.id,
    sektion: eingabe.sektion,
    ist_visuell: eingabe.istVisuell,
    selektion_text: eingabe.zitat,
    inhalt: eingabe.text,
    author_name: name.trim() || treffer.person.name,
    dashboard_zugang_id: zugang.id,
  });
  if (error) return jsonRes({ error: 'Die Rückfrage konnte nicht gespeichert werden.' }, 500, ctx.headers);
  return jsonRes({ rueckfragen: await ladeRueckfragen(ctx.admin, treffer.koop.id, skriptId) }, 200, ctx.headers);
}
