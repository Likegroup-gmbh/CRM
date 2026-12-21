// „Meine Daten“: Stammdaten des Creators lesen (meineDaten) und speichern (meineDatenSpeichern).
// Gespeichert wird über die RPC creator_dashboard_speichern, die auch den Eintrag im
// Änderungsprotokoll schreibt (Quelle Creator-Dashboard, Name aus der Sitzung).

import { jsonRes } from '../_shared/zugang/http.ts';
import { STAMMDATEN_SPALTEN } from '../_shared/stammdaten/felder.ts';
import { stammdatenPruefen } from '../_shared/stammdaten/pruefen.ts';
import { creatorDesZugangs, waehleCreator } from './daten.ts';
import type { Admin, CreatorKurz, DashboardKontext, ZugangRow } from './daten.ts';

const MAX_NEUER_BESITZ = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nichtDeiner = (headers: Record<string, string>) =>
  jsonRes({ error: 'Diese Daten gehören nicht (mehr) zu deinem Zugang.', nichtSichtbar: true }, 404, headers);

function ids(wert: unknown): string[] | null {
  if (!Array.isArray(wert)) return null;
  return [...new Set(wert.map(String).filter((id) => UUID.test(id)))];
}

async function ansicht(admin: Admin, creator: CreatorKurz) {
  const [werte, branchen, besitz, alleBranchen, alleBesitz] = await Promise.all([
    admin.from('creator').select(STAMMDATEN_SPALTEN.join(', ')).eq('id', creator.id).maybeSingle(),
    admin.from('creator_branchen').select('branche_id').eq('creator_id', creator.id),
    admin.from('creator_besitz').select('besitz_id').eq('creator_id', creator.id),
    admin.from('branchen_creator').select('id, name').order('name'),
    admin.from('besitz').select('id, name, angelegt_von_creator_id').order('name'),
  ]);
  return {
    creator,
    werte: werte.data ?? {},
    branchen: ((branchen.data ?? []) as { branche_id: string }[]).map((r) => r.branche_id),
    besitz: ((besitz.data ?? []) as { besitz_id: string }[]).map((r) => r.besitz_id),
    optionen: {
      branchen: (alleBranchen.data ?? []) as { id: string; name: string }[],
      besitz: ((alleBesitz.data ?? []) as { id: string; name: string; angelegt_von_creator_id: string | null }[])
        .map((b) => ({ id: b.id, name: b.name, eigener: b.angelegt_von_creator_id === creator.id })),
    },
  };
}

export async function meineDaten(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  const creator = waehleCreator(await creatorDesZugangs(ctx.admin, zugang), ctx.body.creatorId);
  if (!creator) return nichtDeiner(ctx.headers);
  return jsonRes(await ansicht(ctx.admin, creator), 200, ctx.headers);
}

export async function meineDatenSpeichern(ctx: DashboardKontext, zugang: ZugangRow, name: string): Promise<Response> {
  const { admin, body, headers } = ctx;
  const liste = await creatorDesZugangs(admin, zugang);
  const creator = liste.find((c) => c.id === String(body.creatorId ?? ''));
  if (!creator) return nichtDeiner(headers);

  const eingabe = (body.werte && typeof body.werte === 'object' ? body.werte : {}) as Record<string, unknown>;
  const { werte, fehler } = stammdatenPruefen(eingabe);
  if (Object.keys(fehler).length) {
    return jsonRes({ error: 'Nicht gespeichert. Bitte prüf das markierte Feld.', felder: fehler }, 400, headers);
  }
  const neu = Array.isArray(body.besitzNeu)
    ? [...new Set(body.besitzNeu.map((t) => String(t ?? '').trim()).filter(Boolean))]
    : [];
  if (neu.length > MAX_NEUER_BESITZ || neu.some((t) => t.length > 60)) {
    return jsonRes({
      error: 'Nicht gespeichert. Bitte prüf das markierte Feld.',
      felder: { besitz: `Bitte höchstens ${MAX_NEUER_BESITZ} neue Einträge mit je bis zu 60 Zeichen.` },
    }, 400, headers);
  }

  const { error } = await admin.rpc('creator_dashboard_speichern', {
    p_creator: creator.id,
    p_werte: werte,
    p_branchen: ids(body.branchen),
    p_besitz: ids(body.besitz),
    p_besitz_neu: neu.length ? neu : null,
    p_von: name,
  });
  if (error) {
    console.error('meineDatenSpeichern', error);
    return jsonRes({ error: 'Speichern hat nicht geklappt. Bitte versuch es noch einmal.' }, 500, headers);
  }
  return jsonRes({ ...(await ansicht(admin, creator)), gespeichertAm: new Date().toISOString() }, 200, headers);
}
