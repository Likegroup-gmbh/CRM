// Staff-Aktionen am Dashboard-Zugang selbst (Tab „Dashboard-Zugang“ in Creator- und Management-Akte):
// zugangAnlegen (ohne Kooperation, optional mit Mail), neuerCode, widerrufen.
// Ein neuer Code macht den alten ungültig; angemeldete Geräte bleiben angemeldet.

import { generateCode, hashCode } from '../_shared/zugang/krypto.ts';
import { istUuid, jsonRes } from '../_shared/zugang/http.ts';
import { sendResendMail } from '../_shared/mail.ts';
import { dashboardZugangMail } from '../_shared/mail/index.ts';
import { creatorName } from './daten.ts';
import type { DashboardStaffKontext } from './daten.ts';
import { aktivesManagement, legeZugangAn } from './freischalten.ts';
import type { ManagementInfo } from './freischalten.ts';

export const ZUGANG_AKTIONEN = ['zugangAnlegen', 'neuerCode', 'widerrufen'];

type Ziel = { art: 'creator'; creatorId: string } | { art: 'management'; managementId: string };

async function hatAktivenZugang(ctx: DashboardStaffKontext, ziel: Ziel): Promise<boolean> {
  const spalte = ziel.art === 'creator' ? 'creator_id' : 'management_id';
  const id = ziel.art === 'creator' ? ziel.creatorId : ziel.managementId;
  const { data } = await ctx.admin.from('dashboard_zugang').select('id').eq(spalte, id).is('revoked_at', null).maybeSingle();
  return Boolean(data);
}

/** Wohin der neue Zugang gehört und an wen die Mail geht. */
async function zielUndMail(ctx: DashboardStaffKontext) {
  const { admin, body } = ctx;
  const empfaenger = String(body.empfaenger ?? '');
  const managementId = String(body.managementId ?? '');
  if (istUuid(managementId)) {
    const { data } = await admin.from('management').select('id, firmenname, email').eq('id', managementId).maybeSingle();
    const m = data as ManagementInfo | null;
    if (!m) return { fehler: 'Management nicht gefunden.' };
    return {
      ziel: { art: 'management', managementId } as Ziel,
      mailAn: empfaenger === 'management' ? m.email : null,
      mail: { art: 'management' as const, anrede: '', creatorName: '' },
    };
  }

  const creatorId = String(body.creatorId ?? '');
  if (!istUuid(creatorId)) return { fehler: 'Ungültiger Creator.' };
  const { data: c } = await admin.from('creator').select('id, vorname, nachname, mail').eq('id', creatorId).maybeSingle();
  const creator = c as { vorname: string | null; nachname: string | null; mail: string | null } | null;
  if (!creator) return { fehler: 'Creator nicht gefunden.' };
  if (empfaenger === 'management') {
    const m = await aktivesManagement(admin, creatorId);
    if (!m) return { fehler: 'Für diesen Creator ist kein aktives Management hinterlegt.' };
    return {
      ziel: { art: 'management', managementId: m.id } as Ziel,
      mailAn: m.email,
      mail: { art: 'management' as const, anrede: '', creatorName: creatorName(creator) },
    };
  }
  return {
    ziel: { art: 'creator', creatorId } as Ziel,
    mailAn: empfaenger === 'creator' ? creator.mail : null,
    mail: { art: 'creator' as const, anrede: String(creator.vorname ?? ''), creatorName: creatorName(creator) },
  };
}

async function zugangAnlegen(ctx: DashboardStaffKontext): Promise<Response> {
  const { headers, body, staff, origin } = ctx;
  const empfaenger = String(body.empfaenger ?? '');
  if (!['creator', 'management', 'link'].includes(empfaenger)) {
    return jsonRes({ error: 'Bitte wählen, wie der Zugang geteilt wird.' }, 400, headers);
  }
  const plan = await zielUndMail(ctx);
  if ('fehler' in plan) return jsonRes({ error: plan.fehler }, 400, headers);
  if (empfaenger !== 'link' && !plan.mailAn) {
    return jsonRes({ error: 'Es ist keine E-Mail-Adresse hinterlegt. Bitte „Nur Link kopieren“ wählen.' }, 400, headers);
  }
  if (await hatAktivenZugang(ctx, plan.ziel)) {
    return jsonRes({ error: 'Es gibt schon einen aktiven Zugang.' }, 409, headers);
  }

  const neu = await legeZugangAn(ctx, plan.ziel);
  if (!neu) return jsonRes({ error: 'Der Zugang konnte nicht angelegt werden.' }, 500, headers);
  const link = `${origin}/c/${neu.token}`;
  let gesendetAn: string | null = null;
  let mailFehler: string | undefined;
  if (plan.mailAn) {
    const { betreff, html } = dashboardZugangMail({
      ...plan.mail,
      absenderName: staff.name || '',
      code: neu.code,
      link,
      basisUrl: origin,
    });
    const result = await sendResendMail({ to: plan.mailAn, subject: betreff, html, replyTo: staff.email });
    if (result.ok) gesendetAn = plan.mailAn;
    else mailFehler = result.error;
  }
  return jsonRes({ success: true, token: neu.token, link, code: neu.code, gesendetAn, mailFehler }, 200, headers);
}

async function aktiverZugang(ctx: DashboardStaffKontext) {
  const id = String(ctx.body.zugangId ?? '');
  if (!istUuid(id)) return null;
  const { data } = await ctx.admin.from('dashboard_zugang').select('id, token, revoked_at').eq('id', id).maybeSingle();
  const z = data as { id: string; token: string; revoked_at: string | null } | null;
  return z && !z.revoked_at ? z : null;
}

async function neuerCode(ctx: DashboardStaffKontext): Promise<Response> {
  const z = await aktiverZugang(ctx);
  if (!z) return jsonRes({ error: 'Dieser Zugang ist nicht (mehr) aktiv.' }, 404, ctx.headers);
  const code = generateCode();
  const { error } = await ctx.admin
    .from('dashboard_zugang')
    .update({ code_hash: await hashCode('dashboard-code', code, ctx.secret), code_erstellt_am: new Date().toISOString() })
    .eq('id', z.id);
  if (error) return jsonRes({ error: 'Der neue Code konnte nicht gespeichert werden.' }, 500, ctx.headers);
  return jsonRes({ success: true, token: z.token, link: `${ctx.origin}/c/${z.token}`, code }, 200, ctx.headers);
}

async function widerrufen(ctx: DashboardStaffKontext): Promise<Response> {
  const z = await aktiverZugang(ctx);
  if (!z) return jsonRes({ error: 'Dieser Zugang ist nicht (mehr) aktiv.' }, 404, ctx.headers);
  const { error } = await ctx.admin
    .from('dashboard_zugang')
    .update({ revoked_at: new Date().toISOString(), revoked_by: ctx.staff.id })
    .eq('id', z.id);
  if (error) return jsonRes({ error: 'Widerrufen hat nicht geklappt.' }, 500, ctx.headers);
  return jsonRes({ success: true }, 200, ctx.headers);
}

export function zugangAktion(ctx: DashboardStaffKontext): Promise<Response> {
  if (ctx.action === 'zugangAnlegen') return zugangAnlegen(ctx);
  if (ctx.action === 'neuerCode') return neuerCode(ctx);
  return widerrufen(ctx);
}
