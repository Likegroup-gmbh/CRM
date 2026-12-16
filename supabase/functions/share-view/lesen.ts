// Ablauf eines Link-Zugangs: Token hashen, Zugang prüfen, Limit, Liste lesen.
// Kein JWT, keine Sitzung: jede Anfrage bringt den Token mit und bekommt nur die Liste.

import type { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { accountListPath } from '../_shared/share-recipients-plan.ts';
import { clientIp, jsonRes } from '../_shared/zugang/http.ts';
import { hashToken } from '../_shared/zugang/krypto.ts';
import { SHARE_VIEW, ansichtenGesperrt, merkeVersuch } from '../_shared/zugang/limit.ts';
import { istLesbar, listeBereinigen } from './leser/liste.ts';

type Admin = ReturnType<typeof createClient>;

interface LinkZeile {
  id: string;
  zugangsart: string;
  entity_type: string;
  entity_id: string;
  revoked_at: string | null;
  expires_at: string | null;
}

const UNGUELTIG = 'Dieser Link ist ungültig.';

export function gueltigerLinkToken(raw: unknown): string | null {
  const token = String(raw ?? '').trim();
  return /^[0-9a-f]{48}$/i.test(token) ? token : null;
}

export async function lesen(req: Request, admin: Admin, body: Record<string, unknown>, headers: Record<string, string>) {
  const token = gueltigerLinkToken(body.token);
  if (!token) return jsonRes({ error: UNGUELTIG }, 404, headers);

  const { data, error } = await admin
    .from('list_shares')
    .select('id, zugangsart, entity_type, entity_id, revoked_at, expires_at')
    .eq('token_hash', await hashToken(token))
    .maybeSingle();
  if (error) {
    console.error('share-view: Laden fehlgeschlagen:', error);
    return jsonRes({ error: 'Fehler beim Laden.' }, 500, headers);
  }
  const share = data as LinkZeile | null;
  if (!share) return jsonRes({ error: UNGUELTIG }, 404, headers);
  if (share.revoked_at) return jsonRes({ error: 'Dieser Zugang wurde widerrufen.' }, 403, headers);
  if (share.expires_at && new Date(share.expires_at).getTime() <= Date.now()) {
    return jsonRes({ error: 'Dieser Zugang ist abgelaufen.' }, 403, headers);
  }
  // Nachträglich mit Code versehen: derselbe Link, aber ab jetzt mit Code-Abfrage.
  if (share.zugangsart === 'code') return jsonRes({ codeNoetig: true }, 200, headers);
  if (!istLesbar(share.entity_type)) return jsonRes({ error: UNGUELTIG }, 404, headers);

  const ip = clientIp(req) || 'unknown';
  if (await ansichtenGesperrt(admin, share.id, ip)) {
    return jsonRes({ error: 'Zu viele Aufrufe. Bitte in ein paar Minuten erneut versuchen.' }, 429, headers);
  }
  await merkeVersuch(admin, SHARE_VIEW, share.id, ip);

  const { data: roh, error: rpcError } = await admin.rpc('share_liste_lesen', {
    p_entity_type: share.entity_type,
    p_entity_id: share.entity_id,
  });
  if (rpcError) {
    console.error('share-view: share_liste_lesen fehlgeschlagen:', rpcError);
    return jsonRes({ error: 'Fehler beim Laden.' }, 500, headers);
  }
  const liste = listeBereinigen(share.entity_type, roh as Record<string, unknown> | null);
  if (!liste) return jsonRes({ error: 'Diese Liste gibt es nicht mehr.' }, 404, headers);

  await admin.from('list_shares').update({ last_access_at: new Date().toISOString() }).eq('id', share.id);
  return jsonRes({ liste, kontoPfad: accountListPath(share.entity_type, share.entity_id) }, 200, headers);
}
