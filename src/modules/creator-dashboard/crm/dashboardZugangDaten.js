// dashboardZugangDaten.js
// Lädt alles für den Tab „Dashboard-Zugang“ direkt über die Staff-Leserechte (RLS):
// Creator-Akte: eigener Zugang, Zugang des aktiven Managements, Kooperationen des Creators.
// Management-Akte: Zugang des Managements, Kooperationen aller Creator mit aktiver Zuordnung.
// Schreiben läuft über die Edge Function creator-dashboard (zugangAnlegen, neuerCode, widerrufen, freischalten, sperren).

import { kooperationZeilen, teilnehmerZeilen, zugangsZustand } from './dashboardZugangModell.js';

const ZUGANG_SPALTEN = 'id, token, art, creator_id, management_id, created_at, code_erstellt_am, revoked_at, last_access_at';
const BLOCK = 150;

function db() {
  return window.supabase;
}

async function inBloecken(ids, abfrage) {
  const ergebnis = [];
  for (let i = 0; i < ids.length; i += BLOCK) {
    const { data, error } = await abfrage(ids.slice(i, i + BLOCK));
    if (error) throw error;
    ergebnis.push(...(data || []));
  }
  return ergebnis;
}

/** Lesefehler nie als „kein Zugang“ zeigen, sonst legt jemand einen zweiten an. */
function daten({ data, error }) {
  if (error) throw error;
  return data;
}

function name(c) {
  return [c?.vorname, c?.nachname].filter(Boolean).join(' ').trim();
}

async function kooperationenUndFreigaben(creatorIds) {
  if (!creatorIds.length) return { kooperationen: [], freigaben: [], vertraege: [] };
  const kooperationen = await inBloecken(creatorIds, teil => db()
    .from('kooperationen')
    .select('id, name, creator_id, created_at, kampagne:kampagne_id(id, kampagnenname, eigener_name)')
    .in('creator_id', teil)
    .order('created_at', { ascending: false }));
  const koopIds = kooperationen.map(k => k.id);
  if (!koopIds.length) return { kooperationen, freigaben: [], vertraege: [] };
  const [freigaben, vertraege] = await Promise.all([
    inBloecken(koopIds, teil => db()
      .from('dashboard_kooperation')
      .select('kooperation_id, freigeschaltet_am, gesperrt_am')
      .in('kooperation_id', teil)),
    inBloecken(koopIds, teil => db()
      .from('vertrag_kooperation')
      .select('kooperation_id, vertrag:vertrag_id(status, is_draft, datei_url, dropbox_file_url, unterschriebener_vertrag_url, gesendet_am)')
      .in('kooperation_id', teil))
  ]);
  return { kooperationen, freigaben, vertraege };
}

async function teilnehmerVon(zugangId) {
  if (!zugangId) return [];
  return daten(await db()
    .from('dashboard_teilnehmer')
    .select('id, name, first_seen_at, last_seen_at')
    .eq('zugang_id', zugangId)) || [];
}

async function aktivesManagement(creatorId) {
  const zeilen = daten(await db()
    .from('creator_management')
    .select('management:management_id(id, firmenname, email)')
    .eq('creator_id', creatorId)
    .eq('ist_aktiv', true)
    .order('created_at', { ascending: false })
    .limit(1));
  return zeilen?.[0]?.management || null;
}

export async function ladeCreatorZugang(creatorId) {
  const [creator, eigene, management] = await Promise.all([
    db().from('creator').select('id, vorname, nachname, mail').eq('id', creatorId).maybeSingle().then(daten),
    db().from('dashboard_zugang').select(ZUGANG_SPALTEN).eq('creator_id', creatorId).order('created_at', { ascending: false }).then(daten),
    aktivesManagement(creatorId)
  ]);
  const managementZugang = management
    ? daten(await db().from('dashboard_zugang').select(ZUGANG_SPALTEN)
      .eq('management_id', management.id).is('revoked_at', null).maybeSingle())
    : null;
  const zustand = zugangsZustand({ eigene: eigene || [], managementZugang });
  const eigenerAktiv = zustand.art === 'aktiv' ? zustand.zugang : null;
  const [eigeneTeilnehmer, mgmtTeilnehmer, koop] = await Promise.all([
    teilnehmerVon(eigenerAktiv?.id || (zustand.art === 'widerrufen' ? zustand.zugang.id : null)),
    teilnehmerVon(managementZugang?.id),
    kooperationenUndFreigaben([creatorId])
  ]);
  return {
    art: 'creator',
    creatorId,
    creatorName: name(creator),
    creatorMail: creator?.mail || null,
    management,
    managementZugang,
    zustand,
    zeilen: kooperationZeilen(koop.kooperationen, koop.freigaben, koop.vertraege),
    teilnehmer: teilnehmerZeilen([
      { teilnehmer: eigeneTeilnehmer, rolle: 'Creator' },
      { teilnehmer: mgmtTeilnehmer, rolle: management ? `Management · ${management.firmenname}` : 'Management' }
    ])
  };
}

export async function ladeManagementZugang(managementId) {
  const [management, eigene, zuordnungen] = await Promise.all([
    db().from('management').select('id, firmenname, email').eq('id', managementId).maybeSingle().then(daten),
    db().from('dashboard_zugang').select(ZUGANG_SPALTEN).eq('management_id', managementId).order('created_at', { ascending: false }).then(daten),
    db().from('creator_management').select('creator:creator_id(id, vorname, nachname)').eq('management_id', managementId).eq('ist_aktiv', true).then(daten)
  ]);
  const creators = (zuordnungen || []).map(z => z.creator).filter(Boolean);
  const creatorNamen = new Map(creators.map(c => [c.id, name(c)]));
  const zustand = zugangsZustand({ eigene: eigene || [] });
  const [teilnehmer, koop] = await Promise.all([
    teilnehmerVon(zustand.zugang?.id),
    kooperationenUndFreigaben(creators.map(c => c.id))
  ]);
  return {
    art: 'management',
    managementId,
    management,
    creatorAnzahl: creators.length,
    zustand,
    zeilen: kooperationZeilen(koop.kooperationen, koop.freigaben, koop.vertraege, creatorNamen),
    teilnehmer: teilnehmerZeilen([{ teilnehmer, rolle: 'Management' }])
  };
}
