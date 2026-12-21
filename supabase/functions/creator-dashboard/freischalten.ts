// Staff-Aktionen an einer Kooperation: status, freischalten, sperren (ADR 0105).
// Freischalten legt den Dashboard-Zugang an, wenn der Creator noch keinen hat (weder eigenen
// noch über sein Management). Hat er einen, wird nur freigeschaltet: kein neuer Code, keine Mail.

import { generateCode, generateToken, hashCode } from '../_shared/zugang/krypto.ts';
import { istUuid, jsonRes } from '../_shared/zugang/http.ts';
import { sendResendMail } from '../_shared/mail.ts';
import { dashboardZugangMail } from '../_shared/mail/index.ts';
import { creatorName } from './daten.ts';
import type { Admin, DashboardStaffKontext } from './daten.ts';

interface KoopInfo {
  id: string;
  name: string | null;
  creator_id: string | null;
  briefing: { aktivierung_name: string | null } | null;
  creator: { vorname: string | null; nachname: string | null; mail: string | null } | null;
}

export interface ManagementInfo {
  id: string;
  firmenname: string | null;
  email: string | null;
}

async function ladeKoop(admin: Admin, id: string): Promise<KoopInfo | null> {
  const { data } = await admin
    .from('kooperationen')
    .select('id, name, creator_id, briefing:briefing_id(aktivierung_name), creator:creator_id(vorname, nachname, mail)')
    .eq('id', id)
    .maybeSingle();
  return (data as unknown as KoopInfo | null) ?? null;
}

export async function aktivesManagement(admin: Admin, creatorId: string): Promise<ManagementInfo | null> {
  const { data } = await admin
    .from('creator_management')
    .select('management:management_id(id, firmenname, email)')
    .eq('creator_id', creatorId)
    .eq('ist_aktiv', true)
    .order('created_at', { ascending: false })
    .limit(1);
  return ((data ?? [])[0] as { management: ManagementInfo | null } | undefined)?.management ?? null;
}

/** Welcher aktive Zugang öffnet das Dashboard dieses Creators schon? */
async function vorhandenerZugang(admin: Admin, creatorId: string, management: ManagementInfo | null) {
  const { data: eigener } = await admin
    .from('dashboard_zugang')
    .select('id')
    .eq('creator_id', creatorId)
    .is('revoked_at', null)
    .maybeSingle();
  if (eigener) return 'creator' as const;
  if (!management) return null;
  const { data: ueberManagement } = await admin
    .from('dashboard_zugang')
    .select('id')
    .eq('management_id', management.id)
    .is('revoked_at', null)
    .maybeSingle();
  return ueberManagement ? 'management' as const : null;
}

async function status(ctx: DashboardStaffKontext, koop: KoopInfo): Promise<Response> {
  const { admin, headers } = ctx;
  const management = await aktivesManagement(admin, koop.creator_id!);
  const [{ data: freigabe }, zugang] = await Promise.all([
    admin.from('dashboard_kooperation').select('freigeschaltet_am, gesperrt_am').eq('kooperation_id', koop.id).maybeSingle(),
    vorhandenerZugang(admin, koop.creator_id!, management),
  ]);
  const f = freigabe as { freigeschaltet_am: string; gesperrt_am: string | null } | null;
  return jsonRes({
    freigeschaltet: Boolean(f && !f.gesperrt_am),
    freigeschaltetAm: f && !f.gesperrt_am ? f.freigeschaltet_am : null,
    zugang,
    creatorName: creatorName(koop.creator),
    creatorMail: koop.creator?.mail || null,
    management: management ? { name: management.firmenname || 'Management', email: management.email || null } : null,
  }, 200, headers);
}

export async function legeZugangAn(
  ctx: DashboardStaffKontext,
  ziel: { art: 'creator'; creatorId: string } | { art: 'management'; managementId: string },
): Promise<{ token: string; code: string } | null> {
  const token = generateToken();
  const code = generateCode();
  const { error } = await ctx.admin.from('dashboard_zugang').insert({
    token,
    code_hash: await hashCode('dashboard-code', code, ctx.secret),
    art: ziel.art,
    creator_id: ziel.art === 'creator' ? ziel.creatorId : null,
    management_id: ziel.art === 'management' ? ziel.managementId : null,
    created_by: ctx.staff.id,
  });
  if (error) {
    console.error('dashboard_zugang insert error:', error);
    return null;
  }
  return { token, code };
}

async function freischalten(ctx: DashboardStaffKontext, koop: KoopInfo): Promise<Response> {
  const { admin, headers, body, staff, origin } = ctx;
  const empfaenger = String(body.empfaenger ?? '');
  const creatorId = koop.creator_id!;
  const management = await aktivesManagement(admin, creatorId);
  const vorhanden = await vorhandenerZugang(admin, creatorId, management);

  if (!vorhanden && !['creator', 'management', 'link'].includes(empfaenger)) {
    return jsonRes({ error: 'Bitte wählen, wie der Zugang geteilt wird.' }, 400, headers);
  }
  if (!vorhanden && empfaenger === 'management' && !management) {
    return jsonRes({ error: 'Für diesen Creator ist kein aktives Management hinterlegt.' }, 400, headers);
  }
  const mailAn = !vorhanden && empfaenger === 'creator' ? koop.creator?.mail
    : !vorhanden && empfaenger === 'management' ? management?.email : null;
  if (!vorhanden && empfaenger !== 'link' && !mailAn) {
    return jsonRes({ error: 'Es ist keine E-Mail-Adresse hinterlegt. Bitte „Nur Link kopieren“ wählen.' }, 400, headers);
  }

  const { error } = await admin.from('dashboard_kooperation').upsert({
    kooperation_id: koop.id,
    freigeschaltet_am: new Date().toISOString(),
    freigeschaltet_von: staff.id,
    gesperrt_am: null,
    gesperrt_von: null,
  }, { onConflict: 'kooperation_id' });
  if (error) {
    console.error('dashboard_kooperation upsert error:', error);
    return jsonRes({ error: 'Freischalten fehlgeschlagen.' }, 500, headers);
  }
  if (vorhanden) return jsonRes({ success: true, zugangVorhanden: vorhanden }, 200, headers);

  const neu = await legeZugangAn(ctx, empfaenger === 'management'
    ? { art: 'management', managementId: management!.id }
    : { art: 'creator', creatorId });
  if (!neu) return jsonRes({ error: 'Der Zugang konnte nicht angelegt werden.' }, 500, headers);

  const link = `${origin}/c/${neu.token}`;
  let gesendetAn: string | null = null;
  let mailFehler: string | undefined;
  if (mailAn) {
    const { betreff, html } = dashboardZugangMail({
      art: empfaenger === 'management' ? 'management' : 'creator',
      anrede: empfaenger === 'management' ? '' : String(koop.creator?.vorname ?? ''),
      creatorName: creatorName(koop.creator),
      kooperation: koop.briefing?.aktivierung_name || koop.name || '',
      absenderName: staff.name || '',
      code: neu.code,
      link,
      basisUrl: origin,
    });
    const result = await sendResendMail({ to: mailAn, subject: betreff, html, replyTo: staff.email });
    if (result.ok) gesendetAn = mailAn;
    else mailFehler = result.error;
  }
  return jsonRes({
    success: true, zugangVorhanden: null, token: neu.token, link, code: neu.code, gesendetAn, mailFehler,
  }, 200, headers);
}

async function sperren(ctx: DashboardStaffKontext, koop: KoopInfo): Promise<Response> {
  const { error } = await ctx.admin
    .from('dashboard_kooperation')
    .update({ gesperrt_am: new Date().toISOString(), gesperrt_von: ctx.staff.id })
    .eq('kooperation_id', koop.id)
    .is('gesperrt_am', null);
  if (error) return jsonRes({ error: 'Sperren fehlgeschlagen.' }, 500, ctx.headers);
  return jsonRes({ success: true }, 200, ctx.headers);
}

export async function kooperationAktion(ctx: DashboardStaffKontext): Promise<Response> {
  const { body, admin, headers, action } = ctx;
  const koopId = String(body.kooperationId ?? '');
  if (!istUuid(koopId)) return jsonRes({ error: 'Ungültige Kooperation.' }, 400, headers);
  const koop = await ladeKoop(admin, koopId);
  if (!koop) return jsonRes({ error: 'Kooperation nicht gefunden.' }, 404, headers);
  if (!koop.creator_id) return jsonRes({ error: 'Der Kooperation ist kein Creator zugeordnet.' }, 400, headers);

  if (action === 'status') return status(ctx, koop);
  if (action === 'freischalten') return freischalten(ctx, koop);
  return sperren(ctx, koop);
}
