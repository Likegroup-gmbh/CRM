// creator-anfrage-send.js
// Creator-Anfrage (ADR 0086): eine Mail je Creator bzw. je Management, eigener Link.
// Der Server loest die Empfaenger selbst auf, buendelt, verschickt und setzt den Status.
// Schlaegt der Versand fehl, wird die Anfrage wieder geloescht.

const crypto = require('crypto');
const { verifyAuth, requireInternal, authErrorBody } = require('./_shared/verify-auth');
const { sendResendMail } = require('./_shared/resend');
const { creatorAnfrageMail } = require('./_shared/mail-system');
const { hashToken, getServiceClient, json, parseBody } = require('./_shared/bewerbung');
const { textToHtml, pageBaseFromEvent } = require('./management-anfrage-send');
const regeln = require('./_shared/creator-anfrage-regeln');

const CONCURRENCY = 5;
const MAX_BETREFF = 200;
const MAX_BODY = 8000;
const ARTEN = new Set(['anfrage', 'nachfassen']);

function anfrageLink(pageBase, token) {
  return `${pageBase}/src/creator-anfrage/anfrage.html?token=${encodeURIComponent(token)}`;
}

function pruefeText(text) {
  const betreff = String(text?.betreff || '').trim();
  const body = String(text?.body || '').trim();
  if (!betreff || !body) return { error: 'Betreff und Text sind Pflicht.' };
  if (betreff.length > MAX_BETREFF || body.length > MAX_BODY) return { error: 'Betreff oder Text ist zu lang.' };
  return { betreff, body, vorlageId: text?.vorlageId || null };
}

/** Gewaehlten Ansprechpartner je Management merken ('' = allgemeine Adresse). */
async function merkeAnsprechpartner(supabase, ctx, wahl) {
  for (const [managementId, apId] of Object.entries(wahl || {})) {
    const management = ctx.managements[managementId];
    if (!management) continue;
    const person = apId ? ctx.ansprechpartner[apId] : null;
    const next = person && person.management_id === managementId ? person.id : null;
    if ((management.anfrage_ansprechpartner_id || null) === next) continue;
    const { error } = await supabase.from('management').update({ anfrage_ansprechpartner_id: next }).eq('id', managementId);
    if (error) throw error;
    management.anfrage_ansprechpartner_id = next;
  }
}

async function sendCreatorAnfragen({ supabase, sendMail, benutzer, pageBase, now = () => new Date() }, payload) {
  const castingId = payload?.castingId;
  const art = ARTEN.has(payload?.art) ? payload.art : 'anfrage';
  const itemIds = [...new Set((Array.isArray(payload?.eintraege) ? payload.eintraege : []).filter(Boolean))];
  const wahl = { management: payload?.wahl?.management || {}, ansprechpartner: payload?.wahl?.ansprechpartner || {} };

  if (!castingId) return { status: 400, body: { error: 'Casting fehlt.' } };
  if (!itemIds.length) return { status: 400, body: { error: 'Wähle mindestens einen Creator.' } };
  if (!pageBase) return { status: 500, body: { error: 'Basis-URL fehlt' } };

  const basis = await regeln.ladeBasis(supabase, castingId);
  if (!basis) return { status: 400, body: { error: 'Casting nicht gefunden' } };

  const { data: items, error: itemError } = await supabase
    .from('creator_auswahl_items')
    .select(regeln.ITEM_SPALTEN)
    .eq('creator_auswahl_id', castingId)
    .in('id', itemIds);
  if (itemError) throw itemError;

  const ctx = await regeln.ladeKontext(supabase, items || []);
  await merkeAnsprechpartner(supabase, ctx, wahl.ansprechpartner);
  const stand = art === 'nachfassen' ? await regeln.ladeAnfrageStand(supabase, castingId) : {};

  const errors = [];
  const zeilen = [];
  for (const item of items || []) {
    const name = regeln.eintragName(item, ctx);
    const letzte = stand[item.id]?.letzte;
    const ziel = art === 'nachfassen'
      ? (letzte ? regeln.zielAusLetzterAnfrage(item, letzte, ctx, name) : { typ: null, email: '' })
      : regeln.zielFuerEintrag(item, ctx, wahl);
    if (!ziel.typ || !ziel.email) {
      errors.push({ name, email: '', error: art === 'nachfassen' ? 'Noch nicht angefragt' : 'Keine E-Mail' });
      continue;
    }
    zeilen.push({ item, ziel, name });
  }
  const mails = regeln.buendeln(zeilen);

  const texte = {};
  for (const typ of new Set(mails.map((mail) => mail.typ))) {
    const checked = pruefeText(payload?.texte?.[typ]);
    if (checked.error) return { status: 400, body: { error: checked.error } };
    texte[typ] = checked;
  }

  const itemById = new Map((items || []).map((item) => [item.id, item]));
  const mitarbeiter = [benutzer?.vorname, benutzer?.nachname].filter(Boolean).join(' ') || benutzer?.name || '';
  let sent = 0;
  let failed = errors.length;

  const sendOne = async (mail) => {
    const text = texte[mail.typ];
    const vars = regeln.mailVariablen(mail, { ...basis, mitarbeiter });
    const betreff = regeln.renderText(text.betreff, vars).trim();
    const body = regeln.renderText(text.body, vars).trim();
    const token = crypto.randomBytes(32).toString('hex');

    const { data: anfrage, error: insertError } = await supabase
      .from('creator_anfrage')
      .insert({
        creator_auswahl_id: castingId,
        empfaenger_typ: mail.typ,
        creator_id: mail.creatorId,
        management_id: mail.managementId,
        ansprechpartner_id: mail.ansprechpartnerId,
        email: mail.email,
        token_hash: hashToken(token),
        betreff,
        body,
        vorlage_id: text.vorlageId,
        art,
        created_by: benutzer?.id || null,
      })
      .select('id')
      .single();
    if (insertError || !anfrage?.id) {
      failed += 1;
      errors.push({ name: mail.name, email: mail.email, error: insertError?.message || 'Anfrage konnte nicht angelegt werden' });
      return;
    }

    const rollback = async () => {
      const { error } = await supabase.from('creator_anfrage').delete().eq('id', anfrage.id);
      if (error) console.error('[creator-anfrage-send] Anfrage nach Fehlversand nicht geloescht:', error);
    };

    const { error: eintragError } = await supabase.from('creator_anfrage_eintrag').insert(
      mail.items.map((row) => ({ anfrage_id: anfrage.id, item_id: row.id, creator_auswahl_id: castingId }))
    );
    if (eintragError) {
      await rollback();
      failed += 1;
      errors.push({ name: mail.name, email: mail.email, error: eintragError.message });
      return;
    }

    const { html } = creatorAnfrageMail({ betreff, textHtml: textToHtml(body), link: anfrageLink(pageBase, token), basisUrl: pageBase });
    let result;
    try {
      result = await sendMail({ to: mail.email, subject: betreff, html, replyTo: benutzer?.email || '' });
    } catch (err) {
      result = { ok: false, error: err?.message || 'Versand fehlgeschlagen' };
    }
    if (!result?.ok) {
      await rollback();
      failed += 1;
      errors.push({ name: mail.name, email: mail.email, error: result?.error || 'Versand fehlgeschlagen' });
      return;
    }

    sent += 1;
    if (result.id) await supabase.from('creator_anfrage').update({ resend_id: result.id }).eq('id', anfrage.id);
    const offen = mail.items.map((row) => itemById.get(row.id)).filter((item) => regeln.prozessStatus(item) === 'offen');
    if (offen.length) {
      const { error } = await supabase
        .from('creator_auswahl_items')
        .update(regeln.statusUpdates('angefragt', now()))
        .in('id', offen.map((item) => item.id));
      if (error) console.error('[creator-anfrage-send] Status Angefragt nicht gesetzt:', error);
    }
  };

  for (let i = 0; i < mails.length; i += CONCURRENCY) {
    const results = await Promise.allSettled(mails.slice(i, i + CONCURRENCY).map(sendOne));
    for (const r of results) {
      if (r.status === 'rejected') {
        failed += 1;
        errors.push({ name: '', email: '', error: 'Versand fehlgeschlagen' });
        console.error('[creator-anfrage-send] Mail fehlgeschlagen:', r.reason);
      }
    }
  }

  return { status: 200, body: { sent, failed, total: mails.length, errors } };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });

  try {
    const supabase = getServiceClient();
    const auth = await verifyAuth(event, supabase);
    if (!auth.user) return json(401, authErrorBody(auth));
    const internal = await requireInternal(supabase, auth.user);
    if (!internal.ok) return internal.response;

    const body = parseBody(event);
    if (!body) return json(400, { error: 'Ungueltiger Request' });

    const { data: benutzer } = await supabase
      .from('benutzer')
      .select('id, email, vorname, nachname, name')
      .eq('id', internal.benutzer.id)
      .maybeSingle();

    const result = await sendCreatorAnfragen(
      {
        supabase,
        sendMail: sendResendMail,
        benutzer: benutzer || internal.benutzer,
        pageBase: pageBaseFromEvent(event),
      },
      body
    );
    return json(result.status, result.body);
  } catch (err) {
    console.error('[creator-anfrage-send]', err);
    return json(500, { error: 'Interner Fehler' });
  }
};

module.exports.sendCreatorAnfragen = sendCreatorAnfragen;
