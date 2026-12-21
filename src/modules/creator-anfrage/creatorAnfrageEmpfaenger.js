// Empfänger der Creator-Anfrage: Daten laden, Zeilen bauen, Vorauswahl, Filter, Zählung.
// Die Regeln selbst liegen in supabase/functions/_shared/creator-anfrage/ (ADR 0086),
// der Server löst beim Senden noch einmal selbst auf.

import {
  buendeln,
  eintragName,
  nachfassenKandidat,
  prozessStatus,
  vorausgewaehlt,
  zielFuerEintrag,
} from '../../../supabase/functions/_shared/creator-anfrage/regeln.ts';
import {
  ITEM_SPALTEN,
  ladeAnfrageStand,
  ladeKontext,
  zielAusLetzterAnfrage,
} from '../../../supabase/functions/_shared/creator-anfrage/kontext.ts';

export const MODUS_ANFRAGE = 'anfrage';
export const MODUS_NACHFASSEN = 'nachfassen';

export async function ladeAnfrageDaten(db, listeId) {
  const { data: items, error } = await db
    .from('creator_auswahl_items')
    .select(ITEM_SPALTEN)
    .eq('creator_auswahl_id', listeId)
    .order('sortierung', { ascending: true });
  if (error) throw error;
  const [ctx, stand] = await Promise.all([
    ladeKontext(db, items || []),
    ladeAnfrageStand(db, listeId),
  ]);
  return { items: items || [], ctx, stand };
}

/**
 * Eine Zeile je Casting-Eintrag. Im Nachfassen nur Einträge mit Anfrage, Ziel ist
 * dann die Adresse der letzten Anfrage.
 */
export function baueZeilen({ items, ctx, stand, modus, wahl }) {
  const zeilen = [];
  for (const item of items) {
    const eintrag = stand[item.id] || null;
    if (modus === MODUS_NACHFASSEN && !eintrag) continue;
    const name = eintragName(item, ctx);
    const ziel = modus === MODUS_NACHFASSEN
      ? zielAusLetzterAnfrage(item, eintrag.letzte, ctx, name)
      : zielFuerEintrag(item, ctx, wahl);
    zeilen.push({
      id: item.id,
      item,
      name,
      ziel,
      stand: eintrag,
      status: prozessStatus(item),
      erreichbar: Boolean(ziel.typ && ziel.email),
    });
  }
  return zeilen;
}

/** Bereit = würde vorausgewählt: neue Anfrage für Offene, Nachfassen für Angefragte ohne Antwort. */
function istBereit(zeile, modus) {
  return modus === MODUS_NACHFASSEN
    ? zeile.erreichbar && nachfassenKandidat(zeile.item, true, Boolean(zeile.stand?.antwort))
    : vorausgewaehlt(zeile.item, zeile.ziel, Boolean(zeile.stand));
}

export function startAuswahl(zeilen, modus) {
  return new Set(zeilen.filter((z) => istBereit(z, modus)).map((z) => z.id));
}

export const FILTER_BEREIT = 'bereit';
export const FILTER_ALLE = 'alle';
export const FILTER_OHNE = 'ohne';

/** Reiter über der Liste mit Anzahl. „Ohne Mail“ nur, wenn es solche Einträge gibt. */
export function filterOptionen(zeilen, modus) {
  const erreichbar = zeilen.filter((z) => z.erreichbar).length;
  const nachfassen = modus === MODUS_NACHFASSEN;
  const optionen = [
    { id: FILTER_BEREIT, label: nachfassen ? 'Ohne Antwort' : 'Offen', anzahl: zeilen.filter((z) => istBereit(z, modus)).length },
    { id: FILTER_ALLE, label: nachfassen ? 'Alle angefragten' : 'Alle mit Mail', anzahl: erreichbar },
  ];
  if (zeilen.length > erreichbar) optionen.push({ id: FILTER_OHNE, label: 'Ohne Mail', anzahl: zeilen.length - erreichbar });
  return optionen;
}

/** Casting-Reihenfolge, Einträge desselben Managements direkt untereinander. */
export function ordne(zeilen) {
  const out = [];
  const managements = new Map();
  for (const zeile of zeilen) {
    const key = zeile.ziel.typ === 'management' ? zeile.ziel.managementId : null;
    if (!key) {
      out.push([zeile]);
    } else if (managements.has(key)) {
      managements.get(key).push(zeile);
    } else {
      const gruppe = [zeile];
      managements.set(key, gruppe);
      out.push(gruppe);
    }
  }
  return out.flat();
}

export function sichtbareZeilen(zeilen, { filter = FILTER_BEREIT, suche = '', modus = MODUS_ANFRAGE } = {}) {
  const q = suche.trim().toLowerCase();
  const passt = {
    [FILTER_BEREIT]: (z) => istBereit(z, modus),
    [FILTER_ALLE]: (z) => z.erreichbar,
    [FILTER_OHNE]: (z) => !z.erreichbar,
  }[filter] || (() => true);
  const trifft = (z) => !q || [z.name, z.ziel.email, z.ziel.managementName]
    .some((wert) => String(wert || '').toLowerCase().includes(q));
  return ordne(zeilen.filter((z) => passt(z) && trifft(z)));
}

/** Mails, die beim Senden rausgehen, plus Zähler für Reiter und Button. */
export function zaehle(zeilen, auswahl) {
  const gewaehlt = zeilen.filter((z) => z.erreichbar && auswahl.has(z.id));
  const mails = buendeln(gewaehlt.map((z) => ({ item: z.item, ziel: z.ziel, name: z.name })));
  return {
    mails,
    eintraege: gewaehlt.length,
    creator: mails.filter((m) => m.typ === 'creator').length,
    management: mails.filter((m) => m.typ === 'management').length,
  };
}

export function datumKurz(iso) {
  const date = new Date(iso || '');
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('de-DE');
}
