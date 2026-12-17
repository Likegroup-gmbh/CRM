// Staff-Aktion resend: Zugang erneut an Empfänger schicken.
// Der Code steht nie in der Mail. Den Link nimmt die Function aus der DB (Klartext-Token oder entschlüsselter
// token_enc). Liegt er nur als Hash vor (Zugang aus der Zeit vor token_enc), muss der Aufrufer den frisch
// erzeugten Link-Token mitsenden.

import { teilenMail } from '../_shared/mail/index.ts';
import { classifyShareEmails } from '../_shared/share-recipients.ts';
import { hashToken, timingSafeEqual } from '../_shared/zugang/krypto.ts';
import { abrufbarerToken } from '../_shared/zugang/linkSpeicher.ts';
import { jsonRes } from '../_shared/zugang/http.ts';
import {
  ENTITY_CONFIG,
  entityName,
  gueltigerToken,
  kampagneDisplayName,
  mailAccountLinks,
  parseEmails,
  scriptTitleList,
  sendInviteMails,
  zugangsLink,
} from './support.ts';
import type { StaffKontext } from './support.ts';

interface VersandZeile {
  id: string;
  token: string | null;
  token_enc: string | null;
  token_hash: string | null;
  zugangsart: string;
  entity_type: string;
  entity_id: string;
  rechte: string;
  label: string | null;
  revoked_at: string | null;
  skript_scope: string | null;
}

/** Abrufbarer Token aus der DB, sonst der mitgesendete Token, wenn sein Hash passt. */
async function versandToken(share: VersandZeile, raw: unknown, secret: string | null): Promise<string | null> {
  const gespeichert = await abrufbarerToken(share, secret);
  if (gespeichert) return gespeichert;
  const token = gueltigerToken(raw);
  if (!token || !share.token_hash) return null;
  return timingSafeEqual(await hashToken(token), share.token_hash) ? token : null;
}

export async function resend(ctx: StaffKontext, shareId: string): Promise<Response> {
  const { body, admin, headers, staff, origin } = ctx;
  const emails = parseEmails(body.emails ?? body.email);
  if (emails.length === 0) return jsonRes({ error: 'Bitte mindestens eine E-Mail angeben.' }, 400, headers);
  const { data } = await admin
    .from('list_shares')
    .select('id, token, token_enc, token_hash, zugangsart, entity_type, entity_id, rechte, label, revoked_at, skript_scope')
    .eq('id', shareId)
    .maybeSingle();
  const share = data as VersandZeile | null;
  if (!share || share.revoked_at) return jsonRes({ error: 'Zugang nicht gefunden.' }, 404, headers);
  const info = await entityName(admin, share.entity_type, share.entity_id);
  const entityConfig = ENTITY_CONFIG[share.entity_type];

  let empfaenger;
  try {
    empfaenger = await classifyShareEmails(admin, emails, share.entity_type, share.entity_id);
  } catch (err) {
    console.error('Empfänger-Aufteilung fehlgeschlagen:', err);
    return jsonRes({ error: 'Empfänger konnten nicht geprüft werden.' }, 500, headers);
  }
  const message = String(body.message ?? '').trim().slice(0, 500) || undefined;
  const accountResult = await mailAccountLinks({
    emails: empfaenger.listLink,
    entityType: share.entity_type,
    entityId: share.entity_id,
    entityLabel: entityConfig?.label || 'Liste',
    entityArticle: entityConfig?.article || 'die',
    entityName: info?.name || share.label || 'Unbenannt',
    sharedByName: staff.name || 'Ihr Ansprechpartner',
    message,
    replyTo: staff.email,
    origin,
  });
  if (empfaenger.guest.length === 0) {
    if (empfaenger.listLink.length > 0 && accountResult.error && accountResult.sent === 0) {
      return jsonRes({ error: accountResult.error, plan: empfaenger }, 502, headers);
    }
    return jsonRes({ success: true, mailed: accountResult.sent, plan: empfaenger }, 200, headers);
  }

  const token = await versandToken(share, body.token, ctx.secret);
  if (!token) {
    return jsonRes({ error: 'Dieser Link lässt sich nicht mehr anzeigen. Bitte zuerst einen neuen Link erzeugen.' }, 400, headers);
  }
  const allScripts = share.entity_type === 'skript' && share.skript_scope === 'kampagne';
  const paket = share.entity_type === 'skript_paket';
  const mailName = (allScripts || paket)
    ? (await kampagneDisplayName(admin, info?.kampagneId ?? null)) || info?.name || share.label
    : (info?.name || share.label || 'Unbenannt');
  const mailResult = await sendInviteMails({
    emails: empfaenger.guest,
    replyTo: staff.email,
    mail: teilenMail({
      entityLabel: entityConfig?.label || 'Liste',
      entityArticle: entityConfig?.article || 'die',
      entityName: mailName || 'Unbenannt',
      sharedByName: staff.name || 'Ihr Ansprechpartner',
      rechte: share.rechte,
      allScripts: allScripts || paket,
      titles: paket ? scriptTitleList(body.scriptTitles) : undefined,
      link: zugangsLink(origin, share.zugangsart, token),
      mitCode: share.zugangsart === 'code',
      message,
      basisUrl: origin,
    }),
  });
  if (mailResult.error && mailResult.sent === 0) return jsonRes({ error: mailResult.error, plan: empfaenger }, 502, headers);
  return jsonRes({ success: true, mailed: mailResult.sent + accountResult.sent, plan: empfaenger }, 200, headers);
}
