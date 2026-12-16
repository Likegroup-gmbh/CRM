// Vor jeder Staff-Aktion: Welche Ressource betrifft sie, und sieht der Mitarbeiter sie selbst?
// Wer eine Ressource nicht sieht, kann sie weder teilen noch ihre Zugänge verwalten.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { darfTeilen } from '../_shared/zugang/darfTeilen.ts';
import { istUuid, jsonRes } from '../_shared/zugang/http.ts';
import { gueltigerToken, ladeShare } from './support.ts';
import type { StaffKontext } from './support.ts';
import { SHARE_AKTIONEN } from './verwalten.ts';

type Ziel = { entityType: string; entityId: string };

const MIT_ENTITY = ['create', 'send_account_links', 'plan'];

/** Ziel der Aktion, null = keine Ressource betroffen, Response = Fehler beim Laden. */
async function zielDerAktion(ctx: StaffKontext): Promise<Ziel | null | Response> {
  const { action, body } = ctx;
  if (MIT_ENTITY.includes(action)) {
    const entityId = String(body.entityId ?? '');
    // plan für ein noch nicht angelegtes Skript-Paket: nur Mail-Aufteilung, keine Daten.
    if (action === 'plan' && !istUuid(entityId)) return null;
    return { entityType: String(body.entityType ?? ''), entityId };
  }
  if (action === 'preview') {
    const token = gueltigerToken(body.token);
    if (!token) return null;
    const share = await ladeShare(ctx, token);
    if (share instanceof Response) return share;
    return { entityType: share.entity_type, entityId: share.entity_id };
  }
  if (SHARE_AKTIONEN.includes(action)) {
    const shareId = String(body.shareId ?? '').trim();
    if (!istUuid(shareId)) return null;
    const { data, error } = await ctx.admin
      .from('list_shares')
      .select('entity_type, entity_id')
      .eq('id', shareId)
      .maybeSingle();
    if (error) return jsonRes({ error: 'Fehler beim Laden.' }, 500, ctx.headers);
    if (!data) return jsonRes({ error: 'Zugang nicht gefunden.' }, 404, ctx.headers);
    return { entityType: data.entity_type, entityId: data.entity_id };
  }
  return null;
}

/** null = darf, sonst die fertige Fehlerantwort. */
export async function pruefeBerechtigung(ctx: StaffKontext): Promise<Response | null> {
  const ziel = await zielDerAktion(ctx);
  if (ziel instanceof Response) return ziel;
  if (!ziel) return null;
  // Ungültige Typen/IDs lehnen die Aktionen selbst mit 400 ab.
  if (!istUuid(ziel.entityId)) return null;

  const nutzer = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    auth: { persistSession: false },
    global: { headers: { Authorization: ctx.req.headers.get('Authorization') ?? '' } },
  });
  if (await darfTeilen(nutzer, ziel.entityType, ziel.entityId)) return null;
  return jsonRes({ error: 'Diese Ressource ist für dich nicht sichtbar.' }, 403, ctx.headers);
}
