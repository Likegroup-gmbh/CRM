// Empfängerliste im Drawer: Laden, Zeilen, Vorauswahl, Gruppen, Zählung.
import { describe, it, expect } from 'vitest';
import {
  FILTER_ALLE, FILTER_BEREIT, FILTER_OHNE, MODUS_ANFRAGE, MODUS_NACHFASSEN,
  baueZeilen, filterOptionen, ladeAnfrageDaten, ordne, sichtbareZeilen, startAuswahl, zaehle,
} from '../modules/creator-anfrage/creatorAnfrageEmpfaenger.js';
import { makeDb } from './CreatorAnfrageTestKit.js';

const item = (db, id) => db.tables.creator_auswahl_items.find((row) => row.id === id);

async function zeilenFuer(db, modus, wahl = {}) {
  const daten = await ladeAnfrageDaten(db, 'cast-1');
  return baueZeilen({ ...daten, modus, wahl });
}

function mitAnfrage(db, { itemId, typ = 'creator', email, antwort = null, managementId = null }) {
  const anfrageId = `a-${itemId}`;
  db.tables.creator_anfrage.push({ id: anfrageId, creator_auswahl_id: 'cast-1', empfaenger_typ: typ, email, management_id: managementId, created_at: '2026-11-20T10:00:00Z' });
  db.tables.creator_anfrage_eintrag.push({ id: `e-${itemId}`, anfrage_id: anfrageId, item_id: itemId, creator_auswahl_id: 'cast-1', antwort, created_at: '2026-11-20T10:00:00Z' });
}

describe('Neue Anfrage', () => {
  it('löst jeden Eintrag auf und wählt alle Erreichbaren vor', async () => {
    const zeilen = await zeilenFuer(makeDb(), MODUS_ANFRAGE);
    const byId = Object.fromEntries(zeilen.map((z) => [z.id, z]));
    expect(byId['i-anna'].ziel).toMatchObject({ typ: 'creator', email: 'anna@creator.test' });
    expect(byId['i-ben'].ziel).toMatchObject({ typ: 'management', managementId: 'm-1' });
    expect(byId['i-cem'].ziel).toMatchObject({ typ: 'management', managementId: 'm-1' });
    expect(byId['i-dora'].erreichbar).toBe(false);
    expect([...startAuswahl(zeilen, MODUS_ANFRAGE)].sort()).toEqual(['i-anna', 'i-ben', 'i-cem']);
  });

  it('lässt bereits Angefragte und Fortgeschrittene abgewählt', async () => {
    const db = makeDb();
    mitAnfrage(db, { itemId: 'i-anna', email: 'anna@creator.test' });
    db.tables.creator_auswahl_items.find((i) => i.id === 'i-ben').in_verhandlung = true;
    const zeilen = await zeilenFuer(db, MODUS_ANFRAGE);
    expect([...startAuswahl(zeilen, MODUS_ANFRAGE)]).toEqual(['i-cem']);
    expect(zeilen.find((z) => z.id === 'i-anna').stand.anzahl).toBe(1);
  });

  it('filtert nach Offen, Alle mit Mail und Ohne Mail und zählt gebündelte Mails', async () => {
    const db = makeDb();
    item(db, 'i-anna').gebucht = true;
    const zeilen = await zeilenFuer(db, MODUS_ANFRAGE);
    expect(filterOptionen(zeilen, MODUS_ANFRAGE)).toEqual([
      { id: FILTER_BEREIT, label: 'Offen', anzahl: 2 },
      { id: FILTER_ALLE, label: 'Alle mit Mail', anzahl: 3 },
      { id: FILTER_OHNE, label: 'Ohne Mail', anzahl: 1 },
    ]);
    const ids = (opts) => sichtbareZeilen(zeilen, { modus: MODUS_ANFRAGE, ...opts }).map((z) => z.id);
    expect(ids({ filter: FILTER_BEREIT })).toEqual(['i-ben', 'i-cem']);
    expect(ids({ filter: FILTER_ALLE })).toEqual(['i-anna', 'i-ben', 'i-cem']);
    expect(ids({ filter: FILTER_OHNE })).toEqual(['i-dora']);
    expect(ids({ filter: FILTER_ALLE, suche: 'studio' })).toEqual(['i-ben', 'i-cem']);
    expect(ids({ filter: FILTER_ALLE, suche: ' ANNA@ ' })).toEqual(['i-anna']);

    const summe = zaehle(zeilen, new Set(['i-anna', 'i-ben', 'i-cem', 'i-dora']));
    expect(summe).toMatchObject({ eintraege: 3, creator: 1, management: 1 });
    expect(summe.mails).toHaveLength(2);
  });

  it('stellt Einträge desselben Managements untereinander, sonst Casting-Reihenfolge', () => {
    const z = (id, managementId) => ({ id, ziel: managementId ? { typ: 'management', managementId } : { typ: 'creator' } });
    const order = ordne([z('a'), z('b', 'm1'), z('c'), z('d', 'm2'), z('e', 'm1'), z('f')]).map((row) => row.id);
    expect(order).toEqual(['a', 'b', 'e', 'c', 'd', 'f']);
  });

  it('folgt dem gemerkten und dem gewählten Ansprechpartner', async () => {
    const db = makeDb();
    db.tables.management[0].anfrage_ansprechpartner_id = 'ap-lea';
    let zeilen = await zeilenFuer(db, MODUS_ANFRAGE);
    expect(zeilen.find((z) => z.id === 'i-ben').ziel).toMatchObject({ email: 'lea@studio.test', vorname: 'Lea' });
    zeilen = await zeilenFuer(db, MODUS_ANFRAGE, { ansprechpartner: { 'm-1': '' } });
    expect(zeilen.find((z) => z.id === 'i-ben').ziel.email).toBe('hallo@studio.test');
  });
});

describe('Nachfassen', () => {
  it('zeigt nur Angefragte, an die Adresse der letzten Anfrage, und wählt nur die ohne Antwort', async () => {
    const db = makeDb();
    mitAnfrage(db, { itemId: 'i-anna', email: 'alt@anna.test' });
    mitAnfrage(db, { itemId: 'i-ben', typ: 'management', email: 'hallo@studio.test', managementId: 'm-1', antwort: 'interesse' });
    for (const id of ['i-anna', 'i-ben']) db.tables.creator_auswahl_items.find((i) => i.id === id).angefragt = true;

    const zeilen = await zeilenFuer(db, MODUS_NACHFASSEN);
    expect(zeilen.map((z) => z.id)).toEqual(['i-anna', 'i-ben']);
    expect(zeilen[0].ziel).toMatchObject({ typ: 'creator', email: 'alt@anna.test' });
    expect(zeilen[1].ziel).toMatchObject({ typ: 'management', managementName: 'Studio One' });
    expect([...startAuswahl(zeilen, MODUS_NACHFASSEN)]).toEqual(['i-anna']);
  });
});
