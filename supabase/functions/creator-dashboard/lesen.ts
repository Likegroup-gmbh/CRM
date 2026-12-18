// Lesende Aktionen mit Sitzung: uebersicht (Kooperationen eines Creators) und kooperation (Briefing).
// Liest mit Service Role, deshalb prüft jede Aktion zuerst, ob der Zugang den Creator sieht.

import { istUuid, jsonRes } from '../_shared/zugang/http.ts';
import { creatorDesZugangs, sichtbareKooperationIds } from './daten.ts';
import type { Admin, CreatorKurz, DashboardKontext, ZugangRow } from './daten.ts';
import { DASHBOARD_BRIEFING_SPALTEN, DASHBOARD_PRODUKT_SPALTEN } from './briefingSpalten.ts';

interface KoopRow {
  id: string;
  name: string | null;
  creator_id: string;
  briefing_id: string | null;
  content_deadline: string | null;
  videoanzahl: number | null;
  unternehmen: { firmenname: string | null } | null;
  briefing: { aktivierung_name: string | null } | null;
}

/** Firma und Marke für Logo und Name im Briefing-PDF. */
const BRIEFING_KOPF_SPALTEN = 'unternehmen:unternehmen_id(firmenname, logo_url), marke:marke_id(markenname, logo_url)';

const KOOP_SPALTEN = 'id, name, creator_id, briefing_id, content_deadline, videoanzahl, '
  + 'unternehmen:unternehmen_id(firmenname), briefing:briefing_id(aktivierung_name)';

/** Der Vertrag, der die Kooperation deckt (ohne abgelehnte), mit Lieferart und Content-Abgabe. */
async function vertraegeJeKooperation(admin: Admin, koopIds: string[]) {
  const map = new Map<string, { typ: string | null; lieferung_art: string | null; content_deadline: string | null }>();
  if (!koopIds.length) return map;
  const { data } = await admin
    .from('vertrag_kooperation')
    .select('kooperation_id, vertrag:vertrag_id(typ, lieferung_art, content_deadline, status)')
    .in('kooperation_id', koopIds);
  for (const zeile of (data ?? []) as { kooperation_id: string; vertrag: Record<string, string | null> | null }[]) {
    const v = zeile.vertrag;
    if (!v || v.status === 'abgelehnt') continue;
    map.set(zeile.kooperation_id, { typ: v.typ, lieferung_art: v.lieferung_art, content_deadline: v.content_deadline });
  }
  return map;
}

/** Abgeschlossen heißt: die letzte Rechnung der Kooperation ist Bezahlt. */
async function abgeschlosseneKooperationen(admin: Admin, koopIds: string[]): Promise<Set<string>> {
  const fertig = new Set<string>();
  if (!koopIds.length) return fertig;
  const { data } = await admin
    .from('rechnung')
    .select('kooperation_id, status, created_at')
    .in('kooperation_id', koopIds)
    .order('created_at', { ascending: false });
  const gesehen = new Set<string>();
  for (const r of (data ?? []) as { kooperation_id: string; status: string | null }[]) {
    if (gesehen.has(r.kooperation_id)) continue;
    gesehen.add(r.kooperation_id);
    if (r.status === 'Bezahlt') fertig.add(r.kooperation_id);
  }
  return fertig;
}

function waehleCreator(liste: CreatorKurz[], gewuenscht: unknown): CreatorKurz | null {
  const id = String(gewuenscht ?? '');
  return liste.find((c) => c.id === id) ?? liste[0] ?? null;
}

export async function uebersicht(ctx: DashboardKontext, zugang: ZugangRow, name: string): Promise<Response> {
  const { admin, headers, body } = ctx;
  const creator = await creatorDesZugangs(admin, zugang);
  const aktiv = waehleCreator(creator, body.creatorId);
  if (!aktiv) {
    return jsonRes({ art: zugang.art, name, creator: [], aktiverCreator: null, kooperationen: [] }, 200, headers);
  }

  const ids = await sichtbareKooperationIds(admin, aktiv.id);
  const { data } = ids.length
    ? await admin.from('kooperationen').select(KOOP_SPALTEN).in('id', ids)
    : { data: [] };
  const koops = (data ?? []) as unknown as KoopRow[];
  const [vertraege, fertig] = await Promise.all([
    vertraegeJeKooperation(admin, ids),
    abgeschlosseneKooperationen(admin, ids),
  ]);

  const kooperationen = koops.map((k) => {
    const v = vertraege.get(k.id);
    return {
      id: k.id,
      titel: k.briefing?.aktivierung_name || k.name || 'Kooperation',
      unternehmen: k.unternehmen?.firmenname || '',
      vertragTyp: v?.typ ?? null,
      lieferart: v?.lieferung_art ?? null,
      contentAbgabe: v?.content_deadline || k.content_deadline || null,
      abgeschlossen: fertig.has(k.id),
    };
  }).sort((a, b) => String(a.contentAbgabe ?? '9999').localeCompare(String(b.contentAbgabe ?? '9999')));

  return jsonRes({ art: zugang.art, name, creator, aktiverCreator: aktiv.id, kooperationen }, 200, headers);
}

async function ladeProdukte(admin: Admin, briefingId: string) {
  const { data } = await admin
    .from('campaign_briefing_produkt')
    .select(`produkt:produkt_id(${DASHBOARD_PRODUKT_SPALTEN})`)
    .eq('briefing_id', briefingId);
  return ((data ?? []) as { produkt: { name?: string } | null }[])
    .map((r) => r.produkt)
    .filter(Boolean)
    .sort((a, b) => String(a?.name ?? '').localeCompare(String(b?.name ?? ''), 'de'));
}

export async function kooperation(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  const { admin, headers, body } = ctx;
  const koopId = String(body.kooperationId ?? '');
  if (!istUuid(koopId)) return jsonRes({ error: 'Ungültige Kooperation.' }, 400, headers);

  const { data: koopRow } = await admin.from('kooperationen').select(KOOP_SPALTEN).eq('id', koopId).maybeSingle();
  const koop = koopRow as unknown as KoopRow | null;
  const creator = await creatorDesZugangs(admin, zugang);
  const person = koop ? creator.find((c) => c.id === koop.creator_id) : null;
  const sichtbar = person ? (await sichtbareKooperationIds(admin, person.id)).includes(koopId) : false;
  if (!koop || !person || !sichtbar) {
    return jsonRes({ error: 'Diese Kooperation ist nicht (mehr) freigeschaltet.', nichtSichtbar: true }, 404, headers);
  }

  const [vertraege, briefingRes, videos] = await Promise.all([
    vertraegeJeKooperation(admin, [koopId]),
    koop.briefing_id
      ? admin
        .from('campaign_briefings')
        .select(`${DASHBOARD_BRIEFING_SPALTEN}, ${BRIEFING_KOPF_SPALTEN}`)
        .eq('id', koop.briefing_id)
        .maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from('kooperation_videos').select('id', { count: 'exact', head: true }).eq('kooperation_id', koopId),
  ]);
  const briefing = briefingRes.data as Record<string, unknown> | null;
  const v = vertraege.get(koopId);

  return jsonRes({
    id: koop.id,
    titel: koop.briefing?.aktivierung_name || koop.name || 'Kooperation',
    unternehmen: koop.unternehmen?.firmenname || '',
    creatorName: person.name,
    contentAbgabe: v?.content_deadline || koop.content_deadline || (briefing?.content_deadline as string | null) || null,
    videoanzahl: videos.count ?? koop.videoanzahl ?? null,
    briefing: briefing && briefing.is_draft !== true
      ? { ...briefing, produkte: koop.briefing_id ? await ladeProdukte(admin, koop.briefing_id) : [] }
      : null,
  }, 200, headers);
}
