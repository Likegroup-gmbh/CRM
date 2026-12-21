// Tab Konzepte: Einreichungen des Creators über die Konzept-Einladung seines Casting-Eintrags
// (ADR 0059) und neue Konzepte aus dem Dashboard. Die Form rechnet konzeptAnsicht.ts.
// Casting-Eintrag zur Kooperation: gleiche Kampagne, gleiche Linie (auch beide leer, ADR 0010), gleicher Creator.

import { clientIp, jsonRes } from '../_shared/zugang/http.ts';
import { einladungBereich, merkeVersuch, zaehleVersuche } from '../_shared/zugang/limit.ts';
import { EINLADUNG_SPALTEN, OFFEN_MAX, SUBMIT_MAX_PRO_STUNDE, konzeptGesperrt, nutzbar } from '../einladung/daten.ts';
import type { EinladungRow } from '../einladung/daten.ts';
import { meldeEinreichung } from '../einladung/einreichen.ts';
import type { Admin, DashboardKontext, ZugangRow } from './daten.ts';
import { nichtSichtbar, sichtbareKooperation } from './zugriff.ts';
import type { KoopRow } from './zugriff.ts';
import { konzeptListe, pruefeKonzept, stueckLabel } from './konzeptAnsicht.ts';
import type { ContentStueck, EinreichungRow, IdeeStand } from './konzeptAnsicht.ts';

const EINREICHUNG_SPALTEN = 'id, status, payload, created_at, strategie_item_id, rueckmeldung';

async function eintraegeDerKooperation(admin: Admin, koop: KoopRow): Promise<string[]> {
  if (!koop.kampagne_id) return [];
  const casting = admin.from('creator_auswahl').select('id').eq('kampagne_id', koop.kampagne_id);
  const { data: castings } = await (koop.briefing_id ? casting.eq('briefing_id', koop.briefing_id) : casting.is('briefing_id', null));
  const ids = (castings ?? []).map((c: { id: string }) => c.id);
  if (!ids.length) return [];
  const { data } = await admin.from('creator_auswahl_items').select('id')
    .in('creator_auswahl_id', ids).eq('creator_id', koop.creator_id);
  return (data ?? []).map((e: { id: string }) => e.id);
}

async function einladungenDerKooperation(admin: Admin, koop: KoopRow): Promise<EinladungRow[]> {
  const eintraege = await eintraegeDerKooperation(admin, koop);
  if (!eintraege.length) return [];
  const { data } = await admin.from('einladung').select(EINLADUNG_SPALTEN)
    .eq('art', 'konzept').in('creator_auswahl_item_id', eintraege).order('created_at', { ascending: false });
  return (data ?? []) as unknown as EinladungRow[];
}

/** Die neueste nutzbare Einladung, über die der Creator einreichen darf, sonst der Grund dagegen. */
async function aktiveEinladung(admin: Admin, einladungen: EinladungRow[]): Promise<{ einladung: EinladungRow | null; grund: string | null }> {
  const einladung = einladungen.find((e) => !nutzbar(e)) ?? null;
  if (!einladung) {
    return { einladung: null, grund: einladungen.length ? 'Konzepte kannst du gerade nicht einreichen. Bitte beim Team melden.' : null };
  }
  const grund = await konzeptGesperrt(admin, einladung);
  return grund ? { einladung: null, grund: 'Konzepte kannst du für diese Kooperation nicht mehr einreichen.' } : { einladung, grund: null };
}

async function ladeEinreichungen(admin: Admin, einladungen: EinladungRow[]): Promise<EinreichungRow[]> {
  if (!einladungen.length) return [];
  const { data } = await admin.from('einreichung').select(EINREICHUNG_SPALTEN)
    .in('einladung_id', einladungen.map((e) => e.id));
  return (data ?? []) as unknown as EinreichungRow[];
}

async function ladeStuecke(admin: Admin, koopId: string): Promise<ContentStueck[]> {
  const { data } = await admin.from('kooperation_videos').select('id, position, strategie_item_id')
    .eq('kooperation_id', koopId).order('position', { ascending: true });
  return (data ?? []) as unknown as ContentStueck[];
}

/**
 * Tab sichtbar, solange eine Konzept-Einladung nutzbar ist oder es schon Einreichungen gibt.
 * Zahl bleibt 0: der Creator muss hier nichts.
 */
export async function konzepteSichtbar(admin: Admin, koop: KoopRow): Promise<boolean> {
  const einladungen = await einladungenDerKooperation(admin, koop);
  if (einladungen.some((e) => !nutzbar(e))) return true;
  if (!einladungen.length) return false;
  const { count } = await admin.from('einreichung').select('id', { count: 'exact', head: true })
    .in('einladung_id', einladungen.map((e) => e.id));
  return (count ?? 0) > 0;
}

async function markeDerKooperation(admin: Admin, koop: KoopRow): Promise<string | null> {
  if (koop.kampagne_id) {
    const { data } = await admin.from('kampagne').select('marke:marke_id(markenname)').eq('id', koop.kampagne_id).maybeSingle();
    const name = (data as { marke: { markenname: string | null } | null } | null)?.marke?.markenname;
    if (name) return name;
  }
  return koop.unternehmen?.firmenname ?? null;
}

/** Antwort: { konzepte, einreichen: { moeglich, grund }, contentStuecke: [{ id, label }], marke } */
export async function konzepte(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(ctx.headers);
  const { koop } = treffer;
  const einladungen = await einladungenDerKooperation(ctx.admin, koop);
  const [aktiv, rows, stuecke, marke] = await Promise.all([
    aktiveEinladung(ctx.admin, einladungen),
    ladeEinreichungen(ctx.admin, einladungen),
    ladeStuecke(ctx.admin, koop.id),
    markeDerKooperation(ctx.admin, koop),
  ]);
  const ideeIds = rows.map((r) => r.strategie_item_id).filter(Boolean) as string[];
  const { data: ideen } = ideeIds.length
    ? await ctx.admin.from('strategie_items').select('id, skript_freigabe, nicht_umsetzen').in('id', ideeIds)
    : { data: [] };

  return jsonRes({
    konzepte: konzeptListe(rows, (ideen ?? []) as IdeeStand[], stuecke),
    einreichen: { moeglich: Boolean(aktiv.einladung), grund: aktiv.grund },
    contentStuecke: stuecke.map((s) => ({ id: s.id, label: stueckLabel(s) })),
    marke,
  }, 200, ctx.headers);
}

/** Neues Konzept aus dem Dashboard: landet wie das Webformular als offene Einreichung beim Team. */
export async function konzeptEinreichen(ctx: DashboardKontext, zugang: ZugangRow, name: string): Promise<Response> {
  const { admin, headers } = ctx;
  const treffer = await sichtbareKooperation(admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(headers);
  const { einladung, grund } = await aktiveEinladung(admin, await einladungenDerKooperation(admin, treffer.koop));
  if (!einladung) return jsonRes({ error: grund ?? 'Für diese Kooperation sind keine Konzepte vorgesehen.' }, 409, headers);

  const bereich = einladungBereich('submit');
  if (await zaehleVersuche(admin, bereich, einladung.id, 60) >= SUBMIT_MAX_PRO_STUNDE) {
    return jsonRes({ error: 'Zu viele Einreichungen. Bitte später erneut versuchen.' }, 429, headers);
  }
  const { count: offen } = await admin.from('einreichung').select('id', { count: 'exact', head: true })
    .eq('einladung_id', einladung.id).eq('status', 'offen');
  if ((offen ?? 0) >= OFFEN_MAX) {
    return jsonRes({ error: 'Es liegen schon sehr viele offene Konzepte vor. Bitte beim Team melden.' }, 429, headers);
  }

  const geprueft = pruefeKonzept(ctx.body.formData, await ladeStuecke(admin, treffer.koop.id));
  if ('fehler' in geprueft) return jsonRes({ error: geprueft.fehler }, 400, headers);

  await merkeVersuch(admin, bereich, einladung.id, clientIp(ctx.req) || 'unknown');
  const absender = name.trim() || treffer.person.name;
  const { error } = await admin.from('einreichung').insert({
    einladung_id: einladung.id,
    absender_name: absender,
    payload: { formData: geprueft.formData },
    dateien: [],
  });
  if (error) {
    console.error('konzept einreichung insert error:', error);
    return jsonRes({ error: 'Das Konzept konnte nicht gespeichert werden.' }, 500, headers);
  }
  await meldeEinreichung(ctx, einladung, absender).catch((e) => console.error('konzept mail error:', e));
  return konzepte(ctx, zugang);
}
