// Teilen von Skripten über das zentrale Teilen-Dropdown (Ressource skript_paket).
// Der Adapter legt beim Öffnen das Paket der Kampagne bzw. des Creators an (vorgewählt: alle nicht
// archivierten Skripte), die Zeile „Skripte“ im Dropdown öffnet die Auswahl im SkriptPaketDrawer.
// Knöpfe: renderSkripteTeilenKnopf / renderSkripteTeilenMenuEintrag mit { kampagneId, kampagneName, creatorId }.

import { registriereTeilenAdapter, renderTeilenKnopf, renderTeilenMenuEintrag } from '../../core/components/shareTeilenKnopf.js';
import { shareApi } from '../share/shareApi.js';
import {
  ensureSkriptPaket, loadKampagneAnsprechpartner, loadKampagneSkripteFuerPaket, loadSkriptPaket, setPaketSkripte,
} from './skriptPaketApi.js';
import { creatorAnzeigeName, paketAuswahl } from './skriptPaketModel.js';
import { skriptPaketDrawer } from './SkriptPaketDrawer.js';

/** Letzte Auswahl je Knopf: der Creator bleibt beim erneuten Öffnen erhalten. */
const creatorJeKnopf = new WeakMap();

export function renderSkripteTeilenKnopf({ kampagneId, kampagneName = '', creatorId = '', id = '' }) {
  return renderTeilenKnopf({
    entityType: 'skript_paket',
    entityName: kampagneName,
    id,
    title: 'Skripte teilen',
    attrs: { 'data-kampagne-id': kampagneId || '', 'data-creator-id': creatorId || '' },
  });
}

/** Im ⋯-Menü (Skript-Editor): das Dropdown hängt am Menü-Knopf `anker`. */
export function renderSkripteTeilenMenuEintrag({ kampagneId, kampagneName = '', creatorId = '', anker, id = '' }) {
  if (!kampagneId) return '';
  return renderTeilenMenuEintrag({
    entityType: 'skript_paket',
    entityName: kampagneName,
    anker,
    id,
    label: creatorId ? 'Skripte dieses Creators teilen' : 'Skripte teilen',
    data: { 'kampagne-id': kampagneId, 'creator-id': creatorId || '' },
  });
}

function creatorName(skripte, creatorId) {
  if (!creatorId) return '';
  for (const skript of skripte) {
    const creator = (skript.creators || [skript.creator]).find((c) => c?.id === creatorId);
    if (creator) return creatorAnzeigeName(creator);
  }
  return '';
}

/** Ansprechpartner der Kampagne als Vorschläge, ohne Kundenkonten (die blockt das Paket). */
async function vorschlaege(kampagneId) {
  try {
    const rows = await loadKampagneAnsprechpartner(kampagneId);
    if (!rows.length) return [];
    const plan = await shareApi.plan({ emails: rows.map((ap) => ap.email), entityType: 'skript_paket', entityId: 'paket' });
    const gast = new Set(plan?.guest || []);
    return rows
      .map((ap) => ({ ...ap, email: String(ap.email).trim().toLowerCase() }))
      .filter((ap) => gast.has(ap.email));
  } catch (err) {
    console.error('Ansprechpartner-Vorschläge laden fehlgeschlagen:', err);
    return [];
  }
}

/** Paket laden oder mit der Standardauswahl anlegen. null, wenn es nichts zu teilen gibt. */
async function paketMitAuswahl(kampagneId, creatorId, skripte) {
  const stand = await loadSkriptPaket(kampagneId, creatorId);
  if (stand.paket && stand.skriptIds.length) return { paket: stand.paket, ids: stand.skriptIds };
  const { checkedIds } = paketAuswahl({ skripte, creatorId, gespeichertIds: [], hatZugang: false });
  if (!checkedIds.length) return null;
  const paket = stand.paket || await ensureSkriptPaket(kampagneId, creatorId);
  await setPaketSkripte(paket.id, checkedIds);
  return { paket, ids: checkedIds };
}

async function vorbereiten(knopf) {
  const kampagneId = knopf.dataset.kampagneId || '';
  const kampagneName = knopf.dataset.entityName || '';
  if (!kampagneId) {
    window.toastSystem?.warning('Teilen gibt es nur für Skripte mit Kampagne.');
    return null;
  }
  const creatorId = creatorJeKnopf.has(knopf)
    ? creatorJeKnopf.get(knopf)
    : (knopf.dataset.creatorId || null);
  try {
    const [skripte, aps] = await Promise.all([loadKampagneSkripteFuerPaket(kampagneId), vorschlaege(kampagneId)]);
    const stand = await paketMitAuswahl(kampagneId, creatorId, skripte);
    if (!stand) {
      window.toastSystem?.warning('Es gibt noch keine Skripte zum Teilen.');
      return null;
    }
    const ids = new Set(stand.ids);
    const titel = skripte.filter((s) => ids.has(s.id)).map((s) => s.titel);
    const wer = creatorName(skripte, creatorId);
    return {
      entityId: stand.paket.id,
      entityName: wer ? `${wer} · ${kampagneName}` : kampagneName,
      startRechte: 'feedback',
      vorschlaege: aps,
      createExtra: { scriptTitles: titel },
      resendExtra: { scriptTitles: titel },
      skripte: { anzahl: ids.size, kampagneId, kampagneName, creatorId },
    };
  } catch (err) {
    window.toastSystem?.error(err.message || 'Skripte konnten nicht geladen werden.');
    return null;
  }
}

registriereTeilenAdapter('skript_paket', {
  vorbereiten,
  zusatz: {
    titel: 'Skripte',
    label: (ctx) => `${ctx.skripte?.anzahl || 0} ausgewählt · Ändern`,
    onKlick(anker, ctx, popover) {
      const { kampagneId, kampagneName, creatorId } = ctx.skripte || {};
      popover.close();
      skriptPaketDrawer.open({
        kampagneId,
        kampagneName,
        creatorId,
        onGespeichert: ({ creatorId: neu }) => {
          creatorJeKnopf.set(anker, neu || null);
          if (anker.isConnected) anker.click();
        },
      });
    },
  },
});
